# Deployment

Nexora AI has not been deployed yet. Docker files, continuous integration and AWS setup are planned for stage 4. This page lists what a production installation needs.

## Checklist

- [ ] Set `APP_ENV=production`. The API then refuses unsafe settings, writes logs as JSON and hides `/docs`.
- [ ] Use HTTPS for the web app, and set `WEB_URL` and `AUTH_URL` to its address.
- [ ] Create new values for `SECRET_KEY` and `AUTH_SECRET`, and keep them in a secret manager.
- [ ] Connect the API with a database role that does not own the tables and cannot bypass row-level security.
- [ ] Run `alembic upgrade head` with the owner role before the new version starts.
- [ ] Set `EMAIL_PROVIDER=smtp` and test a password reset.
- [ ] Do not expose the API, PostgreSQL or Redis to the internet. Only the web app needs to be public.
- [ ] Set the proxy so that the client address it passes on cannot be forged. Rate limits depend on it.
- [ ] Back up the database and the upload folder, and practice restoring them.
- [ ] Watch `/api/v1/health/ready`, which checks the database and Redis.

## Known limits

- Documents are stored in a local folder, so only one API server can be used until object storage is added.
- Uploaded files are not scanned for viruses.
