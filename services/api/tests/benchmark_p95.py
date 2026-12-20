"""Phase 8 latency & concurrency benchmark against the live FastAPI ASGI app.

Validates the PRD SLA target (<800ms p95 for graph traversal & Leontief UBO solver).
Run:
    cd services/api
    .\\.venv\\Scripts\\python.exe tests/benchmark_p95.py
"""

import asyncio
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app


def percentile(values: list[float], pct: float) -> float:
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return ordered[idx]


async def main() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/v1/auth/login",
            json={"email": "admin@alpha.local", "password": settings.SEED_DEFAULT_PASSWORD},
        )
        login.raise_for_status()
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        entities = (await client.get("/v1/entities?limit=5", headers=headers)).json()
        if not entities:
            raise RuntimeError("No seeded entities found to benchmark.")
        target_id = entities[0]["id"]

        async def timed_call(method: str, path: str) -> float:
            t0 = time.perf_counter()
            r = await client.request(method, path, headers=headers)
            r.raise_for_status()
            return (time.perf_counter() - t0) * 1000.0

        # Warmup connection pools (PostgreSQL + Neo4j)
        await timed_call("GET", f"/v1/graph/entities/{target_id}")

        # 20 concurrent graph reads + 20 concurrent Leontief UBO solves
        graph_times = await asyncio.gather(
            *[timed_call("GET", f"/v1/graph/entities/{target_id}") for _ in range(20)]
        )
        ubo_times = await asyncio.gather(
            *[timed_call("POST", f"/v1/ubo/calculate/{target_id}") for _ in range(20)]
        )

        graph_p95 = percentile(graph_times, 95)
        ubo_p95 = percentile(ubo_times, 95)

        print(
            f"Graph Traversal (n=20): mean={statistics.mean(graph_times):.1f}ms, "
            f"p95={graph_p95:.1f}ms"
        )
        print(
            f"Leontief UBO Solver (n=20): mean={statistics.mean(ubo_times):.1f}ms, "
            f"p95={ubo_p95:.1f}ms"
        )
        assert graph_p95 < 800.0, f"Graph p95 exceeded 800ms SLA: {graph_p95:.1f}ms"
        assert ubo_p95 < 800.0, f"UBO solver p95 exceeded 800ms SLA: {ubo_p95:.1f}ms"
        print("SLA PASS: Both endpoints < 800ms p95.")


if __name__ == "__main__":
    asyncio.run(main())
