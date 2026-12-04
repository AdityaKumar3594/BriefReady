# ADR-0004: Use Backend AI Providers and Require Consent for Each Fallback Switch

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decision owners:** BriefReady product owner/team

## Context

External LLMs provide practical request analysis without self-hosting model infrastructure. Multiple providers improve availability, but switching providers sends client information to another external service. A workspace-level initial AI consent does not automatically authorise every later transfer to a different provider.

## Decision

Call external LLM providers only through the backend. Administrators configure approved providers, models, credentials and fallback order; users select from approved models. Workspace Owners enable initial AI processing. When a primary provider fails, the application must request explicit user permission before sending project information to a different provider. If permission is denied, stop the transfer and preserve the input and last successful analysis.

For the MVP, support one primary provider and one consent-gated fallback. Advanced multi-provider routing is deferred.

## Consequences

**Positive**
- Provider credentials remain server-side.
- Provider failure can be recovered without silently sharing data with a new service.
- Provider use and consent can be recorded.

**Trade-offs**
- A user prompt interrupts fully unattended failover.
- Provider-specific schemas and rate limits require adapter and validation work.
- The product must disclose external provider data practices accurately.

## Why this qualifies as an ADR

The external data flow and provider adapter influence privacy, backend architecture and operational reliability. The decision makes an explicit reliability-versus-consent trade-off that would be difficult to reverse after users rely on the product.
