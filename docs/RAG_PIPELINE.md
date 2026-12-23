# Answers from documents

> **Planned.** Nothing on this page is built yet. Today, documents can be uploaded, linked and downloaded.

```mermaid
flowchart LR
    Upload --> Extract["Extract text"] --> Split["Split into passages"] --> Embed["Create embeddings"] --> Store[("PostgreSQL with pgvector")]
    Question --> Search["Search by meaning and words"] --> Check["Remove what the user may not see"] --> Answer["Answer with sources"]
    Store --> Search
```

## Design

- Text is extracted by a background worker, because files can be large, damaged or hostile.
- Passages keep their document, page and organization, so every answer can show its source.
- Passages are stored in PostgreSQL under the same row-level security as documents.
- Search combines meaning and exact words, because names and numbers are often missed by meaning alone.
- When no good passage is found, the answer says so.
- Text in documents is information, not an instruction to the model.

## Open decisions

The AI provider, the embedding model and how pgvector is installed.
