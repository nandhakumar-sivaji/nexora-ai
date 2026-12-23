# Database schema

PostgreSQL, managed by Alembic. The first migration, `0001`, creates the 14 tables below.

```mermaid
erDiagram
    organizations ||--o{ organization_members : has
    users ||--o{ organization_members : joins
    organizations ||--o{ invitations : sends
    organizations ||--o{ customers : owns
    customers ||--o{ projects : has
    projects ||--o{ project_members : has
    organization_members ||--o{ project_members : "works on"
    customers ||--o{ commitments : "is promised"
    projects ||--o{ commitments : contains
    customers ||--o{ documents : has
    projects ||--o{ documents : has
    users ||--o{ user_sessions : opens
    users ||--o{ user_tokens : receives
    users ||--o{ notifications : receives
    organizations ||--o{ activity_logs : records
    organizations ||--o{ audit_logs : records
```

| Table | Content |
| --- | --- |
| `organizations` | Name, industry, website, time zone |
| `users` | Email, name, password hash, single sign-on id, confirmation date |
| `organization_members` | The role of a user in an organization |
| `invitations` | Email, role, token hash, expiry |
| `user_sessions` | One row for each logged-in device, with the hash of its refresh token |
| `user_tokens` | Hashes of email confirmation and password reset tokens |
| `customers` | Contact details, status, notes, responsible member |
| `projects` | Customer, status, start date, deadline |
| `project_members` | Who works on a project |
| `commitments` | Title, owner, priority, status, due date, customer, project |
| `documents` | File details, SHA-256 and storage key. The file itself is in document storage |
| `notifications` | Messages for one user, with a key that prevents duplicates |
| `activity_logs` | History shown to users |
| `audit_logs` | Security events, such as failed logins and role changes |

## Rules in the database

- **Two roles.** `nexora_owner` owns the tables and runs migrations. `nexora_app` is used by the API, owns nothing and cannot bypass policies.
- **Row-level security** on every table with organization data: customers, projects, project members, commitments, documents, notifications, members, activity and audit logs. Without a current organization, these tables look empty.
- **No row-level security** on `users`, `user_sessions`, `user_tokens`, `organizations` and `invitations`, because they are read before an organization is known. The code limits access to them.
- **Links stay inside one organization.** Foreign keys include `organization_id`, so a project cannot point to a customer of another organization.
- **History cannot be changed.** The API role may add and read activity and audit rows, but not update or delete them.
- **Checks** keep emails in lower case, deadlines after start dates, file sizes above zero, and a completion time on completed commitments only.

Customers, commitments and documents are marked as deleted rather than removed. Projects are archived.
