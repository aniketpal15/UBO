import asyncio
import json

from app.services.real_data_ingestor import ingest_real_datasets


async def main() -> None:
    summary = await ingest_real_datasets(replace_existing=True)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
