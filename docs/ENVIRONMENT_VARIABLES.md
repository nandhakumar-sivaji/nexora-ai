# Environment variables

`run.bat` creates both files with random secrets. Never commit them.

## API: `.env`

| Variable | Default | Meaning |
| --- | --- | --- |
| `APP_ENV` | `development` | `development`, `test` or `production` |
| `APP_NAME` | `Nexora AI` | Name in emails and the API documentation |
| `LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING` or `ERROR` |
| `WEB_URL` | `http://localhost:3000` | Address of the web app, used in email links |
| `DATABASE_URL` | required | Connection with the restricted role `nexora_app` |
| `MIGRATION_DATABASE_URL` | required for migrations | Connection with the role `nexora_owner` |
| `POSTGRES_ADMIN_USER` | `postgres` | Used only by `scripts/db.ps1` to create roles and databases |
| `POSTGRES_ADMIN_PASSWORD` | empty | Used only by `scripts/db.ps1`, which asks when it is empty |
| `TEST_DATABASE_URL` | empty | Test database with the restricted role |
| `TEST_MIGRATION_DATABASE_URL` | empty | Test database with the owner role |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` | Rate limits. Kept in memory when Redis is not reachable |
| `SECRET_KEY` | required | At least 32 characters. Signs access tokens |
| `ACCESS_TOKEN_MINUTES` | `15` | Lifetime of an access token |
| `SESSION_DAYS` | `14` | Lifetime of a login |
| `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID` | empty | Single sign-on. Set both or neither |
| `EMAIL_PROVIDER` | `file` | `file` saves to `.data/mail`, `smtp` sends |
| `EMAIL_FROM` | example address | Sender |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | port `587` | Mail server |
| `STORAGE_PROVIDER` | `local` | The only option so far |
| `STORAGE_LOCAL_PATH` | `.data/uploads` | Folder for documents |
| `MAX_UPLOAD_MB` | `25` | Largest upload |
| `DEADLINE_SCAN_MINUTES` | `15` | How often reminders are created |

## Web app: `web/.env.local`

| Variable | Default | Meaning |
| --- | --- | --- |
| `API_URL` | `http://127.0.0.1:8000` | Address of the API as seen from the web server |
| `AUTH_URL` | `http://localhost:3000` | Public address of the web app. Also used for search engines and link previews |
| `AUTH_SECRET` | required | At least 32 characters. Encrypts the session cookie |
| `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | empty | Single sign-on. The first two match the API |
