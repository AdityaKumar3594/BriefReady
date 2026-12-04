# ADR-0001: Preserve an Append-Only Evidence Log with Exact Source Traces

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decision owners:** BriefReady product owner/team

## Context

BriefReady must explain why a requirement is Confirmed or Unclear. Later client messages can change scope, and the application must preserve the original request and the history of clarifications. If the source text is edited in place, stored quotation offsets and the basis for earlier decisions can become unreliable.

## Decision

Store the original request and later communications as append-only evidence records. Confirmed and Unclear requirements must carry an exact quotation and source offsets. Conflict groups retain evidence for each side. Corrections or new instructions create new evidence records and relationships rather than mutating the original source.

## Consequences

**Positive**
- Requirement claims remain traceable to their source.
- Later changes do not erase earlier client instructions.
- Evidence can be revalidated deterministically.
- Audit and dispute review have a stable source history.

**Trade-offs**
- Storage and data modelling are more complex than storing one mutable request field.
- Offset conventions and source normalisation must be fixed and consistently applied.
- The product must manage deletion and backup expiry without pretending the log is permanent when users have deletion rights.

## Why this qualifies as an ADR

This is a foundational data-model choice that is costly to reverse, may be non-obvious in a simple “paste text, get brief” application, and trades implementation simplicity for traceability and trust.
