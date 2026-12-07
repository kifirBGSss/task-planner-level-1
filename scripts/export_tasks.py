import argparse
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

import psycopg
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
EXPORT_QUERY = """
    COPY (
        SELECT id, title, description, status, created_at
        FROM tasks
        ORDER BY id
    ) TO STDOUT WITH (FORMAT CSV, HEADER TRUE, ENCODING 'UTF8')
"""


def export_tasks(destination: Path) -> None:
    temporary_path = None
    try:
        with psycopg.connect(connect_timeout=5) as connection, connection.cursor() as cursor:
            with cursor.copy(EXPORT_QUERY) as rows, NamedTemporaryFile(
                mode="wb", prefix=".tasks-", suffix=".tmp",
                dir=destination.parent, delete=False,
            ) as output:
                temporary_path = Path(output.name)
                for block in rows:
                    output.write(block)

        temporary_path.replace(destination)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Export all PostgreSQL tasks to a UTF-8 CSV file.")
    parser.add_argument("--output", type=Path, default=PROJECT_ROOT / "tasks.csv")
    args = parser.parse_args()

    load_dotenv(PROJECT_ROOT / "backend" / ".env", encoding="utf-8-sig", interpolate=False)
    destination = args.output.expanduser()
    try:
        export_tasks(destination)
    except (psycopg.Error, OSError) as error:
        print(f"Export failed: {error}", file=sys.stderr)
        return 1

    print(f"Tasks exported to {destination}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
