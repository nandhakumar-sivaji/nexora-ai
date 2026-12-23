# Technology choices

| Technology | Why |
| --- | --- |
| **Next.js and React** | Server-side pages, and a server part that can keep API tokens away from the browser |
| **TypeScript** | Errors are found before the code runs |
| **Tailwind CSS and Radix UI** | One set of design values. Menus and dialogs that work with keyboard and screen readers |
| **TanStack Query** | Loading, caching and refreshing of data in one place |
| **React Hook Form and Zod** | Forms with typed validation |
| **Auth.js** | Encrypted session cookie and OpenID Connect. Version 5 is still a beta release and is pinned to an exact version |
| **FastAPI and Pydantic** | Checked requests, typed responses and generated API documentation |
| **SQLAlchemy and Alembic** | Async database access and versioned schema changes |
| **PostgreSQL** | Row-level security as a second barrier between organizations, and pgvector for the planned search |
| **Redis** | Rate limits shared by all API processes |
| **Argon2** | A password hash that is slow to attack |

## Planned

pgvector, LangGraph, an MCP server, Celery, Ragas, Langfuse, Docker, GitHub Actions and AWS. None of these are in the code yet.
