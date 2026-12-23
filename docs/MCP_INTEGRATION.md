# MCP integration

> **Planned.** Nothing on this page is built yet.

The Model Context Protocol lets AI applications use tools of other programs. Nexora AI will offer its own tools through an MCP server.

| Planned tool | Changes data | Needs approval |
| --- | :-: | :-: |
| Search customers, projects, commitments and documents | | |
| Read one record | | |
| Create or update a commitment | ✓ | ✓ |
| Create a project | ✓ | ✓ |

## Rules

- A connection belongs to one user and one organization, and has no more rights than that user.
- Tools call the same services as the API, so permissions, checks and history stay the same.
- Results from outside tools are treated as untrusted information.
- Every call is written to the audit log.
