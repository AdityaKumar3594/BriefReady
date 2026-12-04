# ADR-0005: Version Requirements and Use Optimistic Concurrency

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decision owners:** BriefReady product owner/team

## Context

Client scope evolves. Users can propose changes, clients can clarify requirements, multiple stakeholders can disagree, and team members may edit the same project. Mutating one current value in place would erase history or allow concurrent saves to overwrite each other.

## Decision

Keep evidence records append-only and represent requirement changes as versioned states. Proposals remain separate until approval. Only the workspace Owner can approve/reject scope-affecting changes. A newer value from the same identified stakeholder becomes active under the latest-instruction-wins rule; conflicting instructions from different stakeholders require manual resolution.

Use optimistic concurrency with revision checks. Merge independent edits only when safe; surface overlapping edits for human resolution. Autosave must not constitute approval.

## Consequences

**Positive**
- Historical scope and approval state remain inspectable.
- Same-source updates and cross-stakeholder disputes have different, explicit rules.
- Concurrent edits do not silently lose data.

**Trade-offs**
- More version and audit records must be maintained.
- The UI must explain proposals, active values, superseded values and conflicts.
- Conflict resolution adds friction compared with last-write-wins.

## Why this qualifies as an ADR

The versioning and concurrency model affects persistent data structures and collaboration semantics. Retrofitting it after storing mutable data would be expensive and could make historical evidence unreliable.
