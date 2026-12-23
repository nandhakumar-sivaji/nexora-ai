# Testing

## Commands

Install the development packages once with `api\.venv\Scripts\python.exe -m pip install -r api\requirements\dev.txt`.

| Check | Folder | Command |
| --- | --- | --- |
| API tests | `api` | `.venv\Scripts\python.exe -m pytest` |
| API lint | `api` | `.venv\Scripts\python.exe -m ruff check .` |
| API format | `api` | `.venv\Scripts\python.exe -m ruff format --check .` |
| API types | `api` | `.venv\Scripts\python.exe -m mypy` |
| Models match migrations | `api` | `.venv\Scripts\python.exe -m alembic check` |
| Web lint | `web` | `npm run lint` |
| Web types | `web` | `npm run typecheck` |
| Web format | `web` | `npm run format:check` |
| Web unit tests | `web` | `npm test` |
| Browser tests | `web` | `npm run e2e` |

## What is tested

- **API tests** use the real `nexora_test` database with the same restricted role as production. They cover accounts, sessions, every role, business rules, upload checks and attempts to reach another organization, including direct queries that only the database policy can stop.
- **Unit tests** cover dates, labels and the API client of the web app.
- **Browser tests** build the web app and start their own copies on ports 3010 and 8010. They follow complete journeys, fail on browser console errors, and check every page with axe in both themes and at phone width.

Browser tests need Google Chrome. They use the `nexora_test` database and never your development data.

Results are in [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md).
