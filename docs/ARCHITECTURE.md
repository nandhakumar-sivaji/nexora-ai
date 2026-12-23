# Architecture

Nexora AI has two programs: a Next.js web app and a FastAPI backend. The backend is one application with clear modules, which is easier to run and test than separate services.

```mermaid
flowchart TB
    Browser --> Proxy["web: /api/backend proxy"]
    Browser --> Pages["web: pages"]
    Pages --> API
    Proxy --> API
    subgraph API["api"]
        direction TB
        R["api/v1: endpoints"] --> S["services: rules"] --> Q["repositories/scope: limited queries"]
    end
    Q --> DB[("PostgreSQL")]
    S --> Store[("Document storage")]
    S --> Mail["Email"]
    R --> Redis[("Redis")]
```

## A request

1. The browser calls `/api/backend/...` on the web app with its session cookie.
2. The web app decrypts the cookie, exchanges the refresh token for a 15-minute access token and calls the API.
3. The API checks the token, the session and the membership in the organization named by `X-Organization-Id`.
4. The database transaction is told the current organization and user. Row-level security uses these values.
5. The service checks the permission, runs the query and records the activity.

The browser never receives an API token.

## API layers

| Folder | Task |
| --- | --- |
| `api/v1` | Read the request, call a service, return a schema |
| `services` | Business rules, permissions, activity and notifications |
| `repositories/scope.py` | Base queries limited to the organization and to what the role may see |
| `models` | Tables and constraints |
| `core` | Settings, tokens, permissions, rate limits, errors, logging |

## Decisions

- **Commitments are the tasks of a project.** One list shows everything that was agreed, with or without a project.
- **"Late" follows the time zone of the organization**, not the server or the browser.
- **Reminders** are created by a loop inside the API every 15 minutes. A unique key prevents duplicates. A job queue is planned with document processing.
- **Storage and email are adapters.** Files are stored in a local folder today. Email is saved to a folder in development or sent by SMTP.
- **Lists are divided into pages** on the server, so long lists stay fast.

## Web app

Pages in `src/app` are thin and use code from `src/features`. TanStack Query loads data and shows placeholders while it waits. Page changes use the browser's view transitions to fade out and in. On the landing page, pictures load when they are needed and content fades in as it is scrolled into view.
