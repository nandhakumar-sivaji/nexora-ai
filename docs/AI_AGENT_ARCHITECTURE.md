# AI assistant

> **Planned.** Nothing on this page is built yet.

The assistant will be a LangGraph workflow in the API.

```mermaid
flowchart LR
    Question --> Router
    Router --> Knowledge["Search documents"]
    Router --> Records["Read customers, projects, commitments"]
    Router --> Action["Prepare a change"]
    Knowledge --> Answer
    Records --> Answer
    Action --> Approval{"User approves?"}
    Approval -->|yes| Run["Make the change"] --> Answer
    Approval -->|no| Answer
```

## Rules

- The assistant uses the existing services, so it has exactly the rights of the user who asks.
- It never changes, sends or deletes anything without approval of the exact action.
- Every step has limits for time, number of steps and cost.
- Each run is recorded, so its answer can be explained.
- Answer quality is measured with a fixed set of questions before a change is released.
