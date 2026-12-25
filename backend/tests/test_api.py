"""API integration tests for Cross-Bank Mule Network Detection."""

import os
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app, _run_detection_pipeline
from app.data_generator import generate_synthetic_data, persist_dataset


@pytest.fixture(scope="module")
def client():
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    fd, db_path = tempfile.mkstemp(prefix="mule_test_", suffix=".db")
    os.close(fd)
    test_url = f"sqlite:///{db_path}"
    test_engine = create_engine(test_url, connect_args={"check_same_thread": False})

    @event.listens_for(test_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    # Seed isolated test DB
    db = TestingSessionLocal()
    try:
        dataset = generate_synthetic_data(seed=42)
        persist_dataset(db, dataset, clear_existing=True)
        _run_detection_pipeline(db, mode="hub_aware", threshold=0.70, actor="system")
    finally:
        db.close()

    def _override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()
        if os.path.exists(db_path):
            os.remove(db_path)


def _login_headers(client: TestClient, username: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, f"Login failed for {username}: {resp.text}"
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_seeded_data(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["accounts_count"] == 699
    assert data["transactions_count"] >= 8473
    assert data["latest_run_id"] is not None


def test_auth_login_and_me(client: TestClient):
    headers = _login_headers(client, "analyst", "analyst123")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == "analyst"

    bad = client.post("/api/auth/login", json={"username": "analyst", "password": "wrong"})
    assert bad.status_code == 401


def test_accounts_risk_and_explain(client: TestClient):
    resp = client.get("/api/accounts/risk?flagged_only=true&limit=10")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) > 0
    first_id = items[0]["account_id"]

    detail = client.get(f"/api/accounts/{first_id}")
    assert detail.status_code == 200
    assert detail.json()["account"]["id"] == first_id

    explain = client.get(f"/api/accounts/{first_id}/explain")
    assert explain.status_code == 200
    assert explain.json()["account_id"] == first_id
    assert "narrative" in explain.json()
    assert explain.json()["account"]["account_id"] == first_id
    assert "inbound_summary" in explain.json()
    assert "outbound_summary" in explain.json()
    assert isinstance(explain.json()["timeline"], list)
    assert isinstance(explain.json()["connected_accounts"], list)


def test_graph_endpoints(client: TestClient):
    g = client.get("/api/graph?flagged_only=true")
    assert g.status_code == 200
    assert len(g.json()["nodes"]) > 0

    clusters = client.get("/api/graph/clusters")
    assert clusters.status_code == 200
    assert "clusters" in clusters.json()

    first_node = g.json()["nodes"][0]["id"]
    path = client.get(f"/api/graph/path/{first_node}?depth=2")
    assert path.status_code == 200
    assert path.json()["account_id"] == first_node


def test_dashboard_metrics_and_reports(client: TestClient):
    dash = client.get("/api/dashboard/summary")
    assert dash.status_code == 200
    assert dash.json()["total_accounts"] == 699

    metrics = client.get("/api/metrics")
    assert metrics.status_code == 200
    assert "model_comparison" in metrics.json()

    csv_resp = client.get("/api/reports/csv")
    assert csv_resp.status_code == 200
    assert "account_id,bank_id" in csv_resp.text

    summary_resp = client.get("/api/reports/summary")
    assert summary_resp.status_code == 200
    assert "simulation_disclaimer" in summary_resp.json()


def test_create_transaction_and_case_rbac(client: TestClient):
    accs = client.get("/api/accounts?limit=2").json()["items"]
    src, tgt = accs[0]["id"], accs[1]["id"]

    # Unauthenticated write -> 401
    assert (
        client.post(
            "/api/transactions",
            json={"source_account_id": src, "target_account_id": tgt, "amount": 250.50},
        ).status_code
        == 401
    )
    assert client.post("/api/cases", json={"account_id": src}).status_code == 401
    assert client.post("/api/detection/run", json={"mode": "hub_aware", "threshold": 0.70}).status_code == 401
    assert client.post("/api/dataset/generate", json={"seed": 42, "run_detection": False}).status_code == 401

    # Viewer cannot write -> 403
    viewer_headers = _login_headers(client, "viewer", "viewer123")
    assert (
        client.post(
            "/api/transactions",
            json={"source_account_id": src, "target_account_id": tgt, "amount": 250.50},
            headers=viewer_headers,
        ).status_code
        == 403
    )
    assert client.post("/api/cases", json={"account_id": src}, headers=viewer_headers).status_code == 403
    assert (
        client.post(
            "/api/detection/run",
            json={"mode": "hub_aware", "threshold": 0.70},
            headers=viewer_headers,
        ).status_code
        == 403
    )

    # Analyst can investigate, cannot admin -> 201/200 and 403
    analyst_headers = _login_headers(client, "analyst", "analyst123")
    tx_resp = client.post(
        "/api/transactions",
        json={"source_account_id": src, "target_account_id": tgt, "amount": 250.50},
        headers=analyst_headers,
    )
    assert tx_resp.status_code == 201
    assert tx_resp.json()["amount"] == 250.50

    case_resp = client.post(
        "/api/cases",
        json={"account_id": src, "status": "open", "priority": "high", "notes": "Test case"},
        headers=analyst_headers,
    )
    assert case_resp.status_code == 201
    case_id = case_resp.json()["id"]

    patch_resp = client.patch(
        f"/api/cases/{case_id}",
        json={"status": "in_review", "notes": "Updated note"},
        headers=analyst_headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "in_review"

    assert (
        client.post(
            "/api/detection/run",
            json={"mode": "hub_aware", "threshold": 0.70},
            headers=analyst_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/dataset/generate",
            json={"seed": 42, "run_detection": False},
            headers=analyst_headers,
        ).status_code
        == 403
    )

    # Admin can run detection and generate dataset -> 200
    admin_headers = _login_headers(client, "admin", "admin123")
    det_resp = client.post(
        "/api/detection/run",
        json={"mode": "hub_aware", "threshold": 0.70},
        headers=admin_headers,
    )
    assert det_resp.status_code == 200
    assert det_resp.json()["mode"] == "hub_aware"

    gen_resp = client.post(
        "/api/dataset/generate",
        json={"seed": 42, "run_detection": False},
        headers=admin_headers,
    )
    assert gen_resp.status_code == 200
    assert gen_resp.json()["accounts_count"] == 699
    assert gen_resp.json()["transactions_count"] == 8473
    assert gen_resp.json()["validation"]["valid"] is True
