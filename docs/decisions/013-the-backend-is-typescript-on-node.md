# ADR-013: The backend is TypeScript on Node, running the client's own core

- **Status:** Accepted (2026-12-16; amended 2026-12-16: the server is the reader)
- **Related:** [ADR-019](019-trips-are-read-from-trek.md), [estate ADR-004](https://github.com/khelias/khe-architecture/blob/main/decisions/004-app-backend-and-identity.md), [estate ADR-008](https://github.com/khelias/khe-architecture/blob/main/decisions/008-container-images.md), [estate ADR-054](https://github.com/khelias/khe-architecture/blob/main/decisions/054-trek-holds-the-familys-trips-and-trips-reads-them.md) point 9, [estate ADR-009](https://github.com/khelias/khe-architecture/blob/main/decisions/009-backend-language-per-app.md) (this replaced its khe-trips point), [estate ADR-046](https://github.com/khelias/khe-architecture/blob/main/decisions/046-the-trips-backend-is-typescript-on-node.md) (where this was first recorded)

## Context

Estate ADR-009 gave this backend Java with Spring Boot, for an online editor
over a relational core. The atlas has no editor of its own now: its trips are
edited in TREK ([ADR-019](019-trips-are-read-from-trek.md)), and what runs on
a server is a reader that maps TREK's answers into the trip document.

Everything that reader needs already exists in the client, in TypeScript and
free of any framework: the trip schema, the share filter and its leak checks,
all tested. In another language each would be a second implementation that has
to agree with the first to the field, and where they disagree a private field
could reach a share.

## Decision

1. **The server is TypeScript on Node**, with no database.
2. **One core, run unchanged on both sides.** The schema, the mapping from
   TREK and the share filter live in modules the web client and the server
   import.
3. **It has no identity.** It reads nothing from the edge and writes nothing.
4. **It ships as one bundled file** on a stock Node runtime image with no
   dependencies, deployed with the sites, an exception to estate ADR-008
   (point 17).

## Alternatives considered

- **Java with Spring, the core ported.** Two implementations of the schema and
  the share filter, kept in step by tests on both sides, and a drift between
  them leaks data.
- **Java generated from the TypeScript schema.** Covers types, not the mapping
  or the share filter, which are the parts that must agree.

## Consequences

- Both planned servers in the estate are TypeScript, so it runs no JVM and
  keeps one dependency stream for them.
- The repo no longer shows the Spring stack used in professional work. That is
  accepted: shared code between client and server is the thing to show.
- Revisit if the core stops being shared.
