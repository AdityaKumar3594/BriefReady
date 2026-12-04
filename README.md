# BriefReady — Product Blueprint

**Status:** Discovery completed; implementation blueprint drafted  
**Discovery decisions:** 41/41 recorded  
**Prepared:** 4 December 2026

BriefReady is an evidence-first project-scope tool. It turns an unstructured client request into atomic, traceable requirements; identifies ambiguous, conflicting and missing decisions; creates prioritised clarification questions; and generates an editable brief without turning assumptions into facts.

## Document map

- [`DECISIONS.md`](DECISIONS.md) — all 41 settled discovery decisions, including reconciliations where later decisions refine earlier ones.
- [`GLOSSARY.md`](GLOSSARY.md) — agreed domain vocabulary.
- [`SPEC.md`](SPEC.md) — product scope, user journeys, functional requirements and acceptance criteria.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — proposed system design, data model, APIs, security and AI processing.
- [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) — prioritised MVP plan, milestones, demo scenarios and known risks.
- [`docs/adr/`](docs/adr/) — architecture decision records for decisions with durable consequences and meaningful trade-offs.

## Important status distinctions

This is a **planning pack**, not an implementation or a connected local repository. It has not written files into a user's Git repository. Copy this directory into the BriefReady repository when the permitted build window allows it. The actual repository path was not provided in this conversation.

The architecture uses React, TypeScript, Node.js, Express and MongoDB as a **proposed baseline**, not as a formally approved technology decision. No specific LLM provider, authentication mechanism, hosting vendor, retention interval, domain taxonomy or team size has been selected yet.

## Core product promise

> No invented requirements. No hidden assumptions. Every decision has a clear status and a traceable source.

## Three named improvements for the event

1. **Evidence-linked requirement extraction** — atomic requirements cite exact source text and are checked against the original request or clarification record.
2. **Impact-based decision prioritisation** — unresolved decisions are ranked as Blocker, Important or Optional with an explanation.
3. **No-assumption brief compiler** — the editable brief uses confirmed facts, marks unresolved fields `To be confirmed`, and keeps suggestions separate from client-approved scope.

## Integrity note

Use this blueprint as planning material only. The event rules supplied by the participant permit pre-event research and planning but require meaningful implementation to occur during the official build window. Disclose reused templates, libraries, external services and AI assistance, and preserve truthful development history.
