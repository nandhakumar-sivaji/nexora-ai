# Development

## Windows

Run `run.bat`. It checks the tools, creates the settings and databases, installs packages, applies migrations and starts both programs with automatic reload. It is safe to run again.

Stop a program with <kbd>Ctrl</kbd> <kbd>C</kbd> in its pane.

## Manual setup

These are the steps `run.bat` performs. The commands are for a Unix shell and have not been tested on macOS or Linux yet.

1. Copy the settings. Fill in `SECRET_KEY` and the two database passwords in `.env`, and `AUTH_SECRET` in `web/.env.local`. `openssl rand -hex 32` creates a good value.

   ```bash
   cp .env.example .env
   cp web/.env.example web/.env.local
   ```

2. Create the roles and the database as a PostgreSQL administrator, with the same passwords as in `.env`.

   ```sql
   CREATE ROLE nexora_owner LOGIN PASSWORD '...';
   CREATE ROLE nexora_app LOGIN PASSWORD '...';
   CREATE DATABASE nexora OWNER nexora_owner;
   ```

3. Start the API.

   ```bash
   cd api
   python3.13 -m venv .venv
   .venv/bin/pip install -r requirements/dev.txt
   .venv/bin/alembic upgrade head
   .venv/bin/uvicorn app.main:app --reload --port 8000
   ```

4. Start the web app in a second terminal.

   ```bash
   cd web
   npm ci
   npm run dev
   ```

## Change the database

```powershell
cd api
.venv\Scripts\python.exe -m alembic revision --autogenerate -m "describe the change"
.venv\Scripts\python.exe -m alembic upgrade head
```

Read the generated file before you use it. A new table with organization data also needs grants and a row-level security policy, which Alembic does not write for you.

## Emails

With `EMAIL_PROVIDER=file`, each email is saved in `.data/mail`. Open the newest file to find a confirmation, invitation or reset link.

## Common problems

| Message | Solution |
| --- | --- |
| Port 3000 or 8000 is already in use | Close the other window that runs Nexora AI, or the program that uses the port |
| PostgreSQL was not found | Install PostgreSQL, then run `run.bat` again |
| Installing packages failed | Check the internet connection and run `run.bat` again |
