"""Deterministic synthetic data generator for cross-bank mule networks."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import random
from typing import Any

from sqlalchemy.orm import Session

from .models import Account, Bank, DetectionRun, InvestigationCase, RiskScore, Transaction

DEFAULT_BANKS = [
    ("BANK_01", "Apex National Bank", "APEXUS33"),
    ("BANK_02", "Meridian Trust", "MRDNUS33"),
    ("BANK_03", "Crestline Financial", "CRSTUS33"),
    ("BANK_04", "Harborview Bank", "HRBVUS33"),
    ("BANK_05", "Summit Commerce", "SMMTUS33"),
    ("BANK_06", "Vanguard Savings", "VNGDUS33"),
]


@dataclass
class GeneratedDataset:
    """Container for generated banks, accounts, and transactions."""

    banks: list[dict[str, Any]]
    accounts: list[dict[str, Any]]
    transactions: list[dict[str, Any]]
    validation: dict[str, Any]


def generate_synthetic_data(
    seed: int = 42,
    n_retail: int = 600,
    n_victims: int = 40,
    n_merchants: int = 15,
    n_hubs: int = 4,
    n_mules: int = 39,
    n_chains: int = 8,
    target_transactions: int = 8473,
) -> GeneratedDataset:
    """Generate deterministic cross-bank dataset with planted mule chains and remittance hubs."""
    rng = random.Random(seed)
    base_time = datetime(2026, 1, 1, 8, 0, 0, tzinfo=timezone.utc)

    banks = [
        {"id": bid, "name": name, "code": code, "country": "US"}
        for bid, name, code in DEFAULT_BANKS
    ]
    bank_ids = [b["id"] for b in banks]

    accounts: list[dict[str, Any]] = []

    def add_account(
        acc_id: str,
        bank_id: str,
        acc_type: str,
        age_days: int,
        is_mule: bool = False,
        chain_id: str | None = None,
        hop_index: int | None = None,
    ) -> None:
        accounts.append(
            {
                "id": acc_id,
                "bank_id": bank_id,
                "account_type": acc_type,
                "age_days": age_days,
                "is_mule": is_mule,
                "chain_id": chain_id,
                "hop_index": hop_index,
            }
        )

    # 1. Retail accounts
    retail_ids: list[str] = []
    for i in range(n_retail):
        aid = f"RET_{i:04d}"
        retail_ids.append(aid)
        add_account(aid, rng.choice(bank_ids), "retail", rng.randint(60, 1500))

    # 2. Victim accounts
    victim_ids: list[str] = []
    for i in range(n_victims):
        aid = f"VIC_{i:04d}"
        victim_ids.append(aid)
        add_account(aid, rng.choice(bank_ids), "victim", rng.randint(90, 1200))

    # 3. Merchant accounts
    merchant_ids: list[str] = []
    for i in range(n_merchants):
        aid = f"MER_{i:04d}"
        merchant_ids.append(aid)
        add_account(aid, rng.choice(bank_ids), "merchant", rng.randint(180, 2000))

    # 4. Legitimate remittance hubs (hard negatives)
    hub_ids: list[str] = []
    for i in range(n_hubs):
        aid = f"HUB_{i:04d}"
        hub_ids.append(aid)
        add_account(aid, bank_ids[i % len(bank_ids)], "remittance_hub", rng.randint(400, 1800))

    # 5. Planted mule accounts distributed across n_chains
    mule_chains: list[list[str]] = [[] for _ in range(n_chains)]
    for i in range(n_mules):
        c_idx = i % n_chains
        hop = len(mule_chains[c_idx])
        aid = f"MULE_{i:04d}"
        chain_id = f"CHAIN_{c_idx:02d}"
        # Ensure consecutive hops are at different banks
        prev_bank = None
        if hop > 0:
            prev_id = mule_chains[c_idx][-1]
            prev_bank = next(a["bank_id"] for a in accounts if a["id"] == prev_id)
        avail_banks = [b for b in bank_ids if b != prev_bank]
        add_account(
            aid,
            rng.choice(avail_banks),
            "mule",
            rng.randint(2, 25),
            is_mule=True,
            chain_id=chain_id,
            hop_index=hop,
        )
        mule_chains[c_idx].append(aid)

    # 6. External cashout account to reach exact 699 default accounts
    cashout_id = "CASHOUT_0000"
    add_account(cashout_id, bank_ids[-1], "cashout", 1000)

    acc_bank = {a["id"]: a["bank_id"] for a in accounts}
    transactions: list[dict[str, Any]] = []
    tx_counter = 0

    def add_tx(
        src: str,
        dst: str,
        amount: float,
        ts: datetime,
        tx_type: str = "transfer",
        is_suspicious: bool = False,
        chain_id: str | None = None,
    ) -> None:
        nonlocal tx_counter
        tx_counter += 1
        transactions.append(
            {
                "id": f"TX_{seed}_{tx_counter:06d}",
                "source_account_id": src,
                "target_account_id": dst,
                "amount": round(amount, 2),
                "timestamp": ts,
                "tx_type": tx_type,
                "is_suspicious": is_suspicious,
                "chain_id": chain_id,
            }
        )

    # Planted mule chains: 3 victims -> chain head, each hop forwards 94-98% within 0.5-2.5h
    for c_idx, chain in enumerate(mule_chains):
        if not chain:
            continue
        chain_id = f"CHAIN_{c_idx:02d}"
        head = chain[0]
        head_bank = acc_bank[head]
        chain_start = base_time + timedelta(hours=rng.uniform(1, 72))

        # Pick 3 victims (preferring different banks from head)
        diff_bank_victims = [v for v in victim_ids if acc_bank[v] != head_bank]
        chosen_victims = rng.sample(
            diff_bank_victims if len(diff_bank_victims) >= 3 else victim_ids, 3
        )
        total_in = 0.0
        latest_in_ts = chain_start
        for v in chosen_victims:
            amt = rng.uniform(1800.0, 4500.0)
            v_ts = chain_start + timedelta(minutes=rng.uniform(0, 30))
            if v_ts > latest_in_ts:
                latest_in_ts = v_ts
            add_tx(v, head, amt, v_ts, "transfer", True, chain_id)
            total_in += amt

        current_amt = total_in
        current_ts = latest_in_ts
        for hop_i in range(len(chain)):
            src = chain[hop_i]
            delay_hours = rng.uniform(0.5, 2.5)
            current_ts = current_ts + timedelta(hours=delay_hours)
            fwd_ratio = rng.uniform(0.94, 0.98)
            current_amt = current_amt * fwd_ratio
            if hop_i + 1 < len(chain):
                dst = chain[hop_i + 1]
                add_tx(src, dst, current_amt, current_ts, "transfer", True, chain_id)
            else:
                add_tx(src, cashout_id, current_amt, current_ts, "cashout", True, chain_id)

    # Legitimate remittance hubs: >= 30 peers, forward ~97% within 0.5-2h
    for h_idx, hub in enumerate(hub_ids):
        # 32 distinct inbound/outbound retail peers across banks
        senders = rng.sample(retail_ids, 20)
        receivers = rng.sample([r for r in retail_ids if r not in senders], 15)
        for s_i, sender in enumerate(senders):
            ts_in = base_time + timedelta(hours=rng.uniform(5, 120))
            amt_in = rng.uniform(500.0, 3000.0)
            add_tx(sender, hub, amt_in, ts_in, "remittance", False, None)
            ts_out = ts_in + timedelta(hours=rng.uniform(0.5, 2.0))
            amt_out = amt_in * rng.uniform(0.96, 0.98)
            receiver = receivers[s_i % len(receivers)]
            add_tx(hub, receiver, amt_out, ts_out, "remittance", False, None)

    # Background retail & merchant transactions up to target_transactions
    remaining = max(0, target_transactions - len(transactions))
    non_mule_pool = retail_ids + merchant_ids
    for _ in range(remaining):
        src = rng.choice(retail_ids)
        dst = rng.choice(non_mule_pool)
        if dst == src:
            dst = rng.choice(merchant_ids)
        ts = base_time + timedelta(hours=rng.uniform(0, 240))
        amt = rng.uniform(15.0, 850.0)
        tx_type = "payment" if dst.startswith("MER_") else "transfer"
        add_tx(src, dst, amt, ts, tx_type, False, None)

    validation = validate_dataset(banks, accounts, transactions)
    return GeneratedDataset(
        banks=banks,
        accounts=accounts,
        transactions=transactions,
        validation=validation,
    )


def validate_dataset(
    banks: list[dict[str, Any]],
    accounts: list[dict[str, Any]],
    transactions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Validate missing values, duplicates, referential integrity, and ground truth."""
    errors: list[str] = []

    bank_ids = {b["id"] for b in banks if b.get("id")}
    if len(bank_ids) != len(banks):
        errors.append("Duplicate or missing bank IDs")

    acc_ids: set[str] = set()
    for a in accounts:
        aid = a.get("id")
        if not aid or a.get("bank_id") is None or a.get("age_days") is None:
            errors.append(f"Missing required fields in account: {a}")
            continue
        if aid in acc_ids:
            errors.append(f"Duplicate account ID: {aid}")
        acc_ids.add(aid)
        if a["bank_id"] not in bank_ids:
            errors.append(f"Account {aid} references unknown bank {a['bank_id']}")

    tx_ids: set[str] = set()
    peer_map: dict[str, set[str]] = {aid: set() for aid in acc_ids}
    for tx in transactions:
        tid = tx.get("id")
        src = tx.get("source_account_id")
        dst = tx.get("target_account_id")
        amt = tx.get("amount")
        ts = tx.get("timestamp")
        if not tid or not src or not dst or amt is None or ts is None:
            errors.append(f"Missing required fields in transaction: {tid}")
            continue
        if tid in tx_ids:
            errors.append(f"Duplicate transaction ID: {tid}")
        tx_ids.add(tid)
        if src not in acc_ids or dst not in acc_ids:
            errors.append(f"Transaction {tid} has invalid account reference")
        else:
            peer_map[src].add(dst)
            peer_map[dst].add(src)

    # Ground truth checks
    mules = [a for a in accounts if a["is_mule"]]
    hubs = [a for a in accounts if a["account_type"] == "remittance_hub"]
    for h in hubs:
        if h["is_mule"]:
            errors.append(f"Hub {h['id']} marked as mule")
        if h["age_days"] < 365:
            errors.append(f"Hub {h['id']} age_days < 365")
        if len(peer_map.get(h["id"], set())) < 30:
            errors.append(f"Hub {h['id']} has fewer than 30 peers")

    return {
        "valid": len(errors) == 0,
        "error_count": len(errors),
        "errors": errors[:20],
        "counts": {
            "banks": len(banks),
            "accounts": len(accounts),
            "transactions": len(transactions),
            "mules": len(mules),
            "hubs": len(hubs),
        },
    }


def persist_dataset(db: Session, dataset: GeneratedDataset, clear_existing: bool = True) -> dict[str, Any]:
    """Persist a GeneratedDataset into SQLite via SQLAlchemy atomically with FKs enabled."""
    try:
        if clear_existing:
            db.query(RiskScore).delete(synchronize_session=False)
            db.query(InvestigationCase).delete(synchronize_session=False)
            db.query(DetectionRun).delete(synchronize_session=False)
            db.query(Transaction).delete(synchronize_session=False)
            db.query(Account).delete(synchronize_session=False)
            db.query(Bank).delete(synchronize_session=False)

        db.bulk_insert_mappings(Bank, dataset.banks)
        db.bulk_insert_mappings(Account, dataset.accounts)
        db.bulk_insert_mappings(Transaction, dataset.transactions)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return dataset.validation
