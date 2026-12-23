# Contributing

Thank you for helping to improve Nexora AI.

## Before you start

- For a bug, open an issue with the steps to repeat it, what you expected and what happened.
- For a larger change, open an issue first so we can agree on the approach.
- Report security problems privately. See [SECURITY.md](SECURITY.md).

## Set up

Follow the [quick start](README.md#quick-start), then [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Make a change

1. Create a branch from `main`.
2. Keep the change small and about one thing.
3. Add or update tests. A bug fix needs a test that fails without the fix.
4. Run all checks listed in [docs/TESTING.md](docs/TESTING.md).
5. Update the documentation when behavior, settings or endpoints change.
6. Open a pull request that says what changed and why. Add screenshots for interface changes.

## Rules for the code

- Every query for organization data starts from `api/app/repositories/scope.py`.
- A new table with organization data needs a row-level security policy and a tenancy test.
- Permissions are decided in the API. Hiding a button in the web app is not protection.
- Text in the interface is short, plain and free of technical terms.
- Never commit `.env` files, real customer data or credentials.
