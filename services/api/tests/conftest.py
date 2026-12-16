import pytest_asyncio
from app.db.session import engine


@pytest_asyncio.fixture(autouse=True)
async def _dispose_engine_between_tests():
    yield
    await engine.dispose()
