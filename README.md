<p align="center">
  <img src="web/public/icon-192.png" width="88" alt="Nexora AI logo">
</p>

<h1 align="center">Nexora AI</h1>

<p align="center"><strong>Know what you promised every customer.</strong><br>
Customers, projects, commitments and documents in one shared workspace.</p>

![The Nexora AI landing page](docs/images/landing.png)

## Contents

[Introduction](#introduction) · [Features](#features) · [Screenshots](#screenshots) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [Project structure](#project-structure) · [Quick start](#quick-start) · [Configuration](#configuration) · [Testing](#testing) · [Security](#security) · [Roadmap](#roadmap) · [Contributing](#contributing) · [License](#license)

## Introduction

Nexora AI is a web application for small and medium teams that work for customers. It records who the customers are, which projects are running, what was agreed and when it is due.

**The problem it solves.** Agreements end up in email threads, chats and personal notes. When someone asks "did we send that price list?", nobody is sure. Nexora AI gives every agreement an owner and a due date, links it to the customer and project, and tells the right person before it is late.

> **Project status.** The business application described below works and is tested. The AI features the name refers to (answers from your documents, an assistant and MCP tools) are **planned, not built yet**. See the [roadmap](#roadmap).

## Features

| Area | What you can do |
| --- | --- |
| **Overview** | See late and upcoming work, active projects and key figures on one page |
| **Customers** | Keep contact details, status, notes and a responsible colleague, with projects, commitments, documents and history on the same page |
| **Projects** | Choose a team and a deadline. Progress is counted from finished commitments |
| **Commitments** | Record what was agreed, with an owner, priority and due date. Filter, search and tick off |
| **Documents** | Upload PDF, DOCX, TXT and Markdown files up to 25 MB and link them to a customer or project |
| **Notifications** | Get told when work is assigned to you, is due soon or is late |
| **Search** | Press <kbd>Ctrl</kbd> <kbd>K</kbd> anywhere to find a record |
| **Team** | Invite colleagues by email or link, with five roles: owner, admin, manager, member and viewer |
| **Organizations** | Belong to several organizations and switch between them. Their data never mixes |
| **Account** | Email confirmation, password reset, a list of logged-in devices, optional OpenID Connect single sign-on |
| **Interface** | Black and red theme with a light option, phone layout, keyboard use, placeholders while loading, and motion that respects the reduced motion setting |

## Screenshots

All pictures show the real application with invented demo data.

| Overview | Commitments |
| --- | --- |
| ![Overview with key figures, due work and active projects](docs/images/overview.png) | ![List of commitments with due dates and owners](docs/images/commitments.png) |
| **Project** | **Customers** |
| ![A project with its team, progress and commitments](docs/images/project.png) | ![List of customers](docs/images/customers.png) |
| **Team** | **Log in** |
| ![Team members and their roles](docs/images/team.png) | ![Login page](docs/images/login.png) |

<details>
<summary>Light theme</summary>

![Overview in the light theme](docs/images/overview-light.png)

</details>

There is no public demo at the moment.

## Tech stack

| Layer | Technology |
| --- | --- |
| Web app | Next.js 16, React 19, TypeScript 6, Tailwind CSS 4, Radix UI, TanStack Query, React Hook Form, Zod, Auth.js |
| API | Python 3.13, FastAPI, Pydantic 2, SQLAlchemy 2.1 (async), Alembic, structlog |
| Data | PostgreSQL with row-level security, Redis for rate limits |
| Security | Argon2 password hashes, short-lived signed access tokens, sessions stored in the database |
| Quality | Pytest, Vitest, Playwright, axe, Ruff, mypy, ESLint, Prettier |

The reasons for these choices are in [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Architecture

```mermaid
flowchart LR
    Browser -->|encrypted cookie| Web["Web app<br>Next.js, port 3000"]
    Web -->|short-lived access token| API["API<br>FastAPI, port 8000"]
    API --> PG[("PostgreSQL<br>row-level security")]
    API --> Redis[("Redis<br>rate limits")]
    API --> Files[("Document storage")]
    API --> Mail["Email"]
```

The browser only talks to the web app. API tokens stay on the server, inside an encrypted cookie that scripts cannot read. Every API request is checked twice: the code limits each query to the current organization, and PostgreSQL refuses rows of any other organization.

**A typical workflow**

1. Create a workspace and invite colleagues.
2. Add a customer and choose who looks after them.
3. Create a project with a team and a deadline.
4. Write down each commitment with an owner and a due date.
5. The API reminds the owner before the date, and the project progress updates as work is finished.

Read more in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```text
nexora-ai/
├── run.bat               Starts everything on Windows
├── scripts/              Setup and database scripts that run.bat uses
├── api/                  FastAPI backend
│   ├── app/
│   │   ├── api/v1/       Endpoints
│   │   ├── services/     Business rules
│   │   ├── repositories/ Queries limited to one organization and role
│   │   ├── models/       Database tables
│   │   ├── schemas/      Request and response formats
│   │   └── core/         Settings, security, permissions, rate limits
│   ├── migrations/       Database migrations
│   ├── scripts/          Demo data
│   └── tests/
├── web/                  Next.js frontend
│   ├── src/app/          Pages
│   ├── src/features/     Code for each area, such as customers
│   ├── src/components/   Shared interface parts
│   └── tests/            Unit and browser tests
└── docs/
```

## Quick start

### Prerequisites

| Tool | Version used for development |
| --- | --- |
| [Node.js](https://nodejs.org) | 22 |
| [Python](https://www.python.org) | 3.13 |
| [PostgreSQL](https://www.postgresql.org/download/) | 19 |
| [Redis](https://redis.io) | 5 or later. Optional: without it, rate limits are kept in memory |

### Windows

```powershell
git clone https://github.com/nandhakumar-sivaji/nexora-ai.git
cd nexora-ai
.\run.bat
```

The first run takes a few minutes. It creates `.env` with random secrets, asks once for your PostgreSQL administrator password, creates the databases, installs the packages and applies the migrations. Then a terminal opens with the web app on the left and the API on the right.

| Address | What |
| --- | --- |
| http://localhost:3000 | Web app |
| http://127.0.0.1:8000/docs | Interactive API documentation |

### macOS and Linux

`run.bat` is for Windows only. The manual steps are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#manual-setup). They have not been tested on macOS or Linux yet.

### Demo data

With the app running, this creates an invented organization and prints its login:

```powershell
api\.venv\Scripts\python.exe api\scripts\seed_demo.py
```

During development, emails are not sent. They are saved in `.data/mail`.

### Docker

Docker files are planned and do not exist yet.

## Configuration

Settings live in `.env` (API) and `web/.env.local` (web app). Git ignores both files. Every variable is explained in [docs/ENVIRONMENT_VARIABLES.md](docs/ENVIRONMENT_VARIABLES.md).

## Testing

```powershell
cd api
.venv\Scripts\python.exe -m pip install -r requirements\dev.txt
.venv\Scripts\python.exe -m pytest

cd ..\web
npm test
npm run e2e
```

API tests run against a real PostgreSQL database. Browser tests use the installed Chrome and check every page for accessibility problems. Details and the latest results are in [docs/TESTING.md](docs/TESTING.md) and [docs/IMPLEMENTATION_PROGRESS.md](docs/IMPLEMENTATION_PROGRESS.md).

## API

The API has versioned REST endpoints under `/api/v1`. See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) for the list, or open `/docs` on a running API to try them.

## AI and MCP

Not built yet. The designs are in [docs/AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md), [docs/RAG_PIPELINE.md](docs/RAG_PIPELINE.md) and [docs/MCP_INTEGRATION.md](docs/MCP_INTEGRATION.md).

## Deployment

There is no ready-made deployment yet. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) lists what a production installation needs.

## Security

- Organizations are separated in the code and again by PostgreSQL row-level security.
- Passwords are stored as Argon2id hashes. Session, reset and invitation tokens are stored only as hashes.
- Login, registration and password reset have rate limits.
- Uploads are checked by content, not by the name or type the browser sends.

Please report a vulnerability privately, as described in [SECURITY.md](SECURITY.md). The full description is in [docs/SECURITY_ARCHITECTURE.md](docs/SECURITY_ARCHITECTURE.md).

## Roadmap

| Stage | Scope | Status |
| --- | --- | --- |
| 1 | Accounts, organizations, customers, projects, commitments, documents, overview | Built |
| 2 | Answers from your documents with sources, AI chat, document analysis | Planned |
| 3 | Assistant that asks for approval before it acts, MCP tools, quality measurements | Planned |
| 4 | Docker, continuous integration, cloud deployment, performance tests | Planned |

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## License

No license has been chosen yet. Until a `LICENSE` file is added, the code can be read but not reused, and all rights stay with the author.
