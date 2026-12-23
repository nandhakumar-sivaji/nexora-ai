# Project plan

Nexora AI is built in four stages. A stage is finished when its features work from the database to the interface, its tests pass and its documentation is written.

| Stage | Scope | Status |
| --- | --- | --- |
| 1. Business application | Accounts, organizations and roles, overview, customers, projects, commitments, documents, notifications | Built |
| 2. Knowledge | Text extraction, search by meaning, chat with sources, document analysis, agent workflow | Planned |
| 3. Actions | MCP tools, approval before changes, answer quality measurements, tracing, AI usage figures | Planned |
| 4. Operation | Docker, continuous integration, AWS, security review, performance tests | Planned |

## Needed before stage 2

- **pgvector.** Search by meaning needs this PostgreSQL extension, or a hosted database that includes it.
- **An AI provider.** A provider and an API key have to be chosen by the owner.
- **Text extraction** must handle damaged and hostile files, so it will run apart from the web request.

Results of finished work are in [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md).
