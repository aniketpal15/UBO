from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator
from uuid import UUID

from neo4j import AsyncDriver, AsyncGraphDatabase

from app.core.config import settings

VALID_EDGE_TYPES = {
    "OWNS_EQUITY",
    "HOLDS_VOTING",
    "CONTROLS_BOARD",
    "TRUST_SETTLOR",
    "TRUST_TRUSTEE",
    "TRUST_BENEFICIARY",
    "NOMINEE_FOR",
    "MANAGES_SMO",
    "PARENT_OF",
    "LINKED_ADDRESS",
}


@asynccontextmanager
async def get_neo4j_driver() -> AsyncGenerator[AsyncDriver, None]:
    driver = AsyncGraphDatabase.driver(
        settings.NEO4J_URI,
        auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
    )
    try:
        yield driver
    finally:
        await driver.close()


async def upsert_tenant_edge(
    *,
    tenant_id: UUID,
    source_id: str,
    source_label: str,
    source_type: str,
    source_jurisdiction: str | None,
    target_id: str,
    target_label: str,
    target_type: str,
    target_jurisdiction: str | None,
    edge_type: str,
    weight_pct: float,
) -> dict[str, Any]:
    if edge_type not in VALID_EDGE_TYPES:
        raise ValueError(f"Invalid edge_type: {edge_type}")

    tid = str(tenant_id)
    cypher = f"""
    MERGE (s:UboNode {{tenant_id: $tid, node_id: $source_id}})
      SET s.label = $source_label,
          s.node_type = $source_type,
          s.jurisdiction_code = coalesce($source_jurisdiction, s.jurisdiction_code)
    MERGE (t:UboNode {{tenant_id: $tid, node_id: $target_id}})
      SET t.label = $target_label,
          t.node_type = $target_type,
          t.jurisdiction_code = coalesce($target_jurisdiction, t.jurisdiction_code)
    MERGE (s)-[r:{edge_type} {{tenant_id: $tid}}]->(t)
      SET r.weight_pct = $weight_pct
    RETURN s.node_id AS source_id, t.node_id AS target_id, type(r) AS edge_type, r.weight_pct AS weight_pct
    """
    async with get_neo4j_driver() as driver:
        async with driver.session() as session:
            res = await session.run(
                cypher,
                tid=tid,
                source_id=source_id,
                source_label=source_label,
                source_type=source_type,
                source_jurisdiction=source_jurisdiction,
                target_id=target_id,
                target_label=target_label,
                target_type=target_type,
                target_jurisdiction=target_jurisdiction,
                weight_pct=float(weight_pct),
            )
            rec = await res.single()
            return dict(rec) if rec else {}


async def fetch_tenant_subgraph(tenant_id: UUID, target_entity_id: str, max_hops: int = 8) -> tuple[list[dict], list[dict]]:
    """Fetch all upstream nodes and ownership/control edges reaching target_entity_id within tenant."""
    tid = str(tenant_id)
    cypher = f"""
    MATCH (t:UboNode {{tenant_id: $tid, node_id: $target_id}})
    OPTIONAL MATCH path = (s:UboNode {{tenant_id: $tid}})-[*1..{max_hops}]->(t)
    WITH collect(DISTINCT t) + collect(DISTINCT s) AS raw_nodes,
         [p IN collect(path) WHERE p IS NOT NULL | relationships(p)] AS rel_lists
    UNWIND raw_nodes AS n
    WITH collect(DISTINCT {{
        id: n.node_id,
        label: coalesce(n.label, n.node_id),
        node_type: coalesce(n.node_type, 'LEGAL_ENTITY'),
        jurisdiction_code: n.jurisdiction_code
    }}) AS nodes, rel_lists
    UNWIND (CASE WHEN size(rel_lists) = 0 THEN [NULL] ELSE rel_lists END) AS rlist
    UNWIND (CASE WHEN rlist IS NULL THEN [NULL] ELSE rlist END) AS r
    WITH nodes, collect(DISTINCT CASE WHEN r IS NULL THEN NULL ELSE {{
        source_id: startNode(r).node_id,
        target_id: endNode(r).node_id,
        edge_type: type(r),
        weight_pct: coalesce(r.weight_pct, 0.0)
    }} END) AS raw_edges
    RETURN nodes, [e IN raw_edges WHERE e IS NOT NULL] AS edges
    """
    async with get_neo4j_driver() as driver:
        async with driver.session() as session:
            res = await session.run(cypher, tid=tid, target_id=target_entity_id)
            rec = await res.single()
            if not rec:
                return [], []
            return list(rec["nodes"]), list(rec["edges"])
