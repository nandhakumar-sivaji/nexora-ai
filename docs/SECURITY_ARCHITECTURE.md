# Security architecture

## Login

- Passwords have at least 10 characters and are stored as Argon2id hashes.
- A login creates a session in the database. The refresh token is stored there only as a hash and is valid for 14 days.
- Access tokens are signed with HS256 and are valid for 15 minutes.
- In the browser there is only an encrypted cookie that scripts cannot read. The web server adds the token when it calls the API.
- Logging out, changing the password or removing a device ends the session.
- Password reset does not reveal whether an email address has an account.
- Links in emails carry their token after `#`, so it does not reach server logs. Confirming an email needs a click, so that mail scanners cannot do it.
- Login, registration, confirmation and password reset have rate limits.

## Roles

| | Owner | Admin | Manager | Member | Viewer |
| --- | :-: | :-: | :-: | :-: | :-: |
| See the whole organization | ✓ | ✓ | ✓ | | ✓ |
| See own customers, projects and commitments | ✓ | ✓ | ✓ | ✓ | ✓ |
| Add commitments and upload documents | ✓ | ✓ | ✓ | ✓ | |
| Manage all customers, projects, commitments and documents | ✓ | ✓ | ✓ | | |
| Delete customers | ✓ | ✓ | | | |
| Change the organization, invite people and set roles | ✓ | ✓ | | | |
| Give or remove the owner role | ✓ | | | | |

The API decides every permission. The web app only hides what is not allowed.

## Separation of organizations

1. The API checks the membership for each request.
2. Every query starts from a base query limited to the organization and role.
3. PostgreSQL row-level security repeats the check, with a role that cannot bypass it.
4. Foreign keys include the organization.

The tests try to break each of these.

## Uploads

PDF, DOCX, TXT and MD files are accepted, up to 25 MB. The content must match the type. Files get a random storage name outside the web folder and are only sent as downloads, after a permission check.

## Browser

The web app sends a content security policy that allows only its own files, forbids framing and limits referrer information. React escapes all user text.

## Known limits

- The content security policy allows inline scripts, because Next.js needs them without per-request nonces.
- Uploads are not scanned for viruses.
- There is no second login factor. Single sign-on can provide one.
- An issued access token could be used until it expires, at most 15 minutes, if someone reads it from the server.
- No outside security review has taken place.

## Planned AI features

Text from documents and tools will be treated as information, never as instructions. An assistant will have no more rights than the user who asks, and will need approval before it changes anything.
