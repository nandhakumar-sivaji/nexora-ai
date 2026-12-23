# API

Base address: `/api/v1`. A running development API shows every field at `/docs`.

## Basics

- Send `Authorization: Bearer <access token>`. Login and refresh return the token.
- Requests about an organization also need `X-Organization-Id`.
- Lists accept `page` and `page_size` and return `items` and `total`.
- Every response has `X-Request-Id`, which is also in the logs.
- A record that you may not see returns `404`, the same as one that does not exist.

| Status | Meaning |
| --- | --- |
| `401` | Not logged in, or the session has ended |
| `403` | Your role does not allow this |
| `404` | Not found, or not visible to you |
| `409` | Conflicts with existing data, such as a used email address |
| `413` | File or request too large |
| `422` | Invalid input |
| `429` | Too many attempts |

## Endpoints

### Health

| Method | Path |
| --- | --- |
| `GET` | `/health` |
| `GET` | `/health/ready` |

### Accounts and sessions

| Method | Path |
| --- | --- |
| `POST` | `/auth/register` |
| `POST` | `/auth/login` |
| `POST` | `/auth/oidc` |
| `POST` | `/auth/refresh` |
| `POST` | `/auth/logout` |
| `POST` | `/auth/verify-email` |
| `POST` | `/auth/resend-verification` |
| `POST` | `/auth/forgot-password` |
| `POST` | `/auth/reset-password` |
| `GET` | `/auth/me` |
| `PUT` | `/auth/me` |
| `POST` | `/auth/change-password` |
| `GET` | `/auth/sessions` |
| `DELETE` | `/auth/sessions/{session_id}` |

### Organizations and team

| Method | Path |
| --- | --- |
| `POST` | `/organizations` |
| `GET` | `/organization` |
| `PUT` | `/organization` |
| `GET` | `/members` |
| `PUT` | `/members/{user_id}/role` |
| `DELETE` | `/members/{user_id}` |
| `GET` | `/invitations` |
| `POST` | `/invitations` |
| `DELETE` | `/invitations/{invitation_id}` |
| `POST` | `/invitations/preview` |
| `POST` | `/invitations/accept` |

### Customers

| Method | Path |
| --- | --- |
| `GET` | `/customers` |
| `POST` | `/customers` |
| `GET` | `/customers/{customer_id}` |
| `PATCH` | `/customers/{customer_id}` |
| `DELETE` | `/customers/{customer_id}` |
| `POST` | `/customers/{customer_id}/archive` |
| `POST` | `/customers/{customer_id}/restore` |

### Projects

| Method | Path |
| --- | --- |
| `GET` | `/projects` |
| `POST` | `/projects` |
| `GET` | `/projects/{project_id}` |
| `PATCH` | `/projects/{project_id}` |
| `POST` | `/projects/{project_id}/archive` |
| `POST` | `/projects/{project_id}/restore` |

### Commitments

| Method | Path |
| --- | --- |
| `GET` | `/commitments` |
| `POST` | `/commitments` |
| `GET` | `/commitments/{commitment_id}` |
| `PATCH` | `/commitments/{commitment_id}` |
| `DELETE` | `/commitments/{commitment_id}` |

### Documents

| Method | Path |
| --- | --- |
| `GET` | `/documents` |
| `POST` | `/documents` |
| `GET` | `/documents/{document_id}` |
| `PATCH` | `/documents/{document_id}` |
| `DELETE` | `/documents/{document_id}` |
| `GET` | `/documents/{document_id}/download` |

### Overview, search and history

| Method | Path |
| --- | --- |
| `GET` | `/dashboard` |
| `GET` | `/search` |
| `GET` | `/activity` |

### Notifications

| Method | Path |
| --- | --- |
| `GET` | `/notifications` |
| `GET` | `/notifications/unread-count` |
| `POST` | `/notifications/read-all` |
| `POST` | `/notifications/{notification_id}/read` |
| `POST` | `/notifications/{notification_id}/unread` |
