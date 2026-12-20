"""NetworkX-based directed transaction graph analysis engine."""

from __future__ import annotations

from datetime import datetime
from typing import Any

import networkx as nx


def _parse_ts(ts: Any) -> datetime | None:
    if ts is None:
        return None
    if isinstance(ts, datetime):
        return ts
    try:
        return datetime.fromisoformat(str(ts))
    except ValueError:
        return None


def build_transaction_graph(
    accounts: list[dict[str, Any]],
    transactions: list[dict[str, Any]],
) -> nx.DiGraph:
    """Build a directed transaction graph with account and aggregated edge attributes."""
    G = nx.DiGraph()
    for acc in accounts:
        G.add_node(
            acc["id"],
            bank_id=acc["bank_id"],
            account_type=acc["account_type"],
            age_days=acc["age_days"],
            is_mule=bool(acc.get("is_mule", False)),
            chain_id=acc.get("chain_id"),
        )

    for tx in transactions:
        src = tx["source_account_id"]
        dst = tx["target_account_id"]
        amt = float(tx["amount"])
        ts = _parse_ts(tx.get("timestamp"))
        if G.has_edge(src, dst):
            edge = G[src][dst]
            edge["total_amount"] += amt
            edge["tx_count"] += 1
            if ts is not None:
                if edge["first_ts"] is None or ts < edge["first_ts"]:
                    edge["first_ts"] = ts
                if edge["last_ts"] is None or ts > edge["last_ts"]:
                    edge["last_ts"] = ts
                edge["timestamps"].append(ts)
        else:
            src_bank = G.nodes[src].get("bank_id") if src in G else None
            dst_bank = G.nodes[dst].get("bank_id") if dst in G else None
            G.add_edge(
                src,
                dst,
                total_amount=amt,
                tx_count=1,
                is_cross_bank=(src_bank != dst_bank),
                first_ts=ts,
                last_ts=ts,
                timestamps=[ts] if ts is not None else [],
            )
    for _, _, data in G.edges(data=True):
        if data.get("timestamps"):
            data["timestamps"].sort()
    return G


def get_connected_components(G: nx.DiGraph) -> list[list[str]]:
    """Return weakly connected components sorted by descending size."""
    comps = [sorted(c) for c in nx.weakly_connected_components(G)]
    comps.sort(key=len, reverse=True)
    return comps


def find_suspicious_clusters(
    G: nx.DiGraph,
    scores_by_account: dict[str, float],
    min_score: float = 0.50,
    min_size: int = 2,
) -> list[dict[str, Any]]:
    """Identify connected subgraphs of accounts with risk score >= min_score."""
    high_risk_nodes = [n for n in G.nodes if scores_by_account.get(n, 0.0) >= min_score]
    sub = G.subgraph(high_risk_nodes)
    clusters: list[dict[str, Any]] = []
    for idx, comp in enumerate(nx.weakly_connected_components(sub)):
        if len(comp) < min_size:
            continue
        nodes = sorted(comp)
        banks = sorted({G.nodes[n].get("bank_id", "") for n in nodes})
        avg_score = round(sum(scores_by_account.get(n, 0.0) for n in nodes) / len(nodes), 4)
        total_flow = round(
            sum(sub[u][v]["total_amount"] for u, v in sub.subgraph(nodes).edges), 2
        )
        clusters.append(
            {
                "cluster_id": f"CLUSTER_{idx + 1:02d}",
                "accounts": nodes,
                "size": len(nodes),
                "banks_involved": banks,
                "cross_bank_count": len(banks),
                "avg_score": avg_score,
                "total_flow": total_flow,
            }
        )
    clusters.sort(key=lambda c: (c["avg_score"], c["size"]), reverse=True)
    return clusters


def find_cross_bank_chains(
    G: nx.DiGraph,
    scores_by_account: dict[str, float] | None = None,
    min_score: float = 0.50,
    min_length: int = 2,
    max_depth: int = 8,
    max_expansions: int = 2000,
) -> list[dict[str, Any]]:
    """Find directed, chronological cross-bank chains among high-risk accounts."""
    if scores_by_account is not None:
        nodes = [n for n in G.nodes if scores_by_account.get(n, 0.0) >= min_score]
        sub = G.subgraph(nodes)
    else:
        sub = G

    chains: list[dict[str, Any]] = []
    for comp in sorted((sorted(c) for c in nx.weakly_connected_components(sub)), key=len, reverse=True):
        if len(comp) < min_length:
            continue
        c_sub = sub.subgraph(comp)
        starts = sorted(n for n in c_sub.nodes if c_sub.in_degree(n) == 0) or comp[:1]
        best_path: list[str] = []
        expansions = 0

        for s in starts:
            # Stack items: (node, path, current_ts)
            stack: list[tuple[str, list[str], datetime | None]] = [(s, [s], None)]
            while stack and expansions < max_expansions:
                curr, path, curr_ts = stack.pop()
                expansions += 1
                if len(path) > len(best_path):
                    best_path = path
                if len(path) - 1 >= max_depth:
                    continue
                for nxt in sorted(c_sub.successors(curr), reverse=True):
                    if nxt in path:
                        continue
                    edge = c_sub[curr][nxt]
                    next_ts = _earliest_ts_after(edge, curr_ts)
                    if curr_ts is not None and edge.get("timestamps") and next_ts is None:
                        continue
                    stack.append((nxt, path + [nxt], next_ts))

        if len(best_path) >= min_length:
            banks = [G.nodes[n].get("bank_id") for n in best_path]
            if len(set(banks)) >= 2:
                chains.append(
                    {
                        "path": best_path,
                        "length": len(best_path),
                        "banks": banks,
                        "distinct_banks": len(set(banks)),
                    }
                )
    chains.sort(key=lambda c: c["length"], reverse=True)
    return chains


def _earliest_ts_after(edge_data: dict[str, Any], min_ts: datetime | None) -> datetime | None:
    """Return the earliest timestamp on edge_data that is >= min_ts (or None if unavailable)."""
    timestamps: list[datetime] = edge_data.get("timestamps") or []
    if not timestamps:
        return min_ts
    if min_ts is None:
        return timestamps[0]
    for ts in timestamps:
        if ts >= min_ts:
            return ts
    return None


def trace_paths(
    G: nx.DiGraph,
    source_id: str,
    target_id: str | None = None,
    max_depth: int = 5,
    max_paths: int = 25,
    max_expansions: int = 1000,
) -> list[list[str]]:
    """Trace bounded, deterministic, directed, chronological simple paths from source_id."""
    if source_id not in G:
        return []
    if target_id is not None and target_id not in G:
        return []

    paths: list[list[str]] = []
    # Deterministic DFS stack: (node, path, current_ts)
    stack: list[tuple[str, list[str], datetime | None]] = [(source_id, [source_id], None)]
    expansions = 0

    while stack and len(paths) < max_paths and expansions < max_expansions:
        curr, path, curr_ts = stack.pop()
        expansions += 1

        if target_id is not None:
            if curr == target_id and len(path) > 1:
                paths.append(path)
                continue
        else:
            if len(path) > 1 and G.out_degree(curr) == 0:
                paths.append(path)
                continue

        if len(path) - 1 >= max_depth:
            continue

        # Push in reverse sorted order so lowest lexicographical neighbor is explored first
        for nxt in sorted(G.successors(curr), reverse=True):
            if nxt in path:
                continue
            edge = G[curr][nxt]
            next_ts = _earliest_ts_after(edge, curr_ts)
            if curr_ts is not None and edge.get("timestamps") and next_ts is None:
                continue
            stack.append((nxt, path + [nxt], next_ts))

    return paths


def get_account_flow_summary(G: nx.DiGraph, account_id: str) -> dict[str, Any]:
    """Return inbound and outbound transaction summary for an account."""
    if account_id not in G:
        return {
            "account_id": account_id,
            "inbound_count": 0,
            "outbound_count": 0,
            "inbound_amount": 0.0,
            "outbound_amount": 0.0,
            "inbound_peers": [],
            "outbound_peers": [],
        }

    in_edges = list(G.in_edges(account_id, data=True))
    out_edges = list(G.out_edges(account_id, data=True))
    return {
        "account_id": account_id,
        "inbound_count": sum(d["tx_count"] for _, _, d in in_edges),
        "outbound_count": sum(d["tx_count"] for _, _, d in out_edges),
        "inbound_amount": round(sum(d["total_amount"] for _, _, d in in_edges), 2),
        "outbound_amount": round(sum(d["total_amount"] for _, _, d in out_edges), 2),
        "inbound_peers": [u for u, _, _ in in_edges],
        "outbound_peers": [v for _, v, _ in out_edges],
    }
