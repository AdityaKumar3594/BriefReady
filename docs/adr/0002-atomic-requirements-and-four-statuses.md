# ADR-0002: Use Atomic Requirements and Four Evidence Statuses

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decision owners:** BriefReady product owner/team

## Context

A single client sentence can combine clear facts, ambiguous wording and absent details. A single status for the whole sentence would hide meaningful distinctions. Contradictory statements also need to remain visible rather than being silently resolved.

## Decision

Decompose requests into atomic, independently verifiable requirement records. Assign one primary status from:

- `Confirmed`
- `Unclear`
- `Conflict`
- `Missing`

`Needs Review` and AI confidence are auxiliary metadata, not additional statuses. Missing checklist entries represent unresolved decision areas and do not become agreed project scope.

## Consequences

**Positive**
- Each requirement can be independently evidenced, edited, prioritised and tested.
- Confirmed functionality can be separated from missing implementation details.
- Contradictions are represented explicitly.

**Trade-offs**
- Extraction and user review may create more records than sentence-level summarisation.
- Conflict grouping and requirement granularity require clear rules.
- Overly granular output could overwhelm users; the interface must group related records.

## Why this qualifies as an ADR

This status model shapes the core domain schema and every downstream workflow. Changing it later would require data migration and could undermine the product's central promise. It deliberately trades simplicity for semantic precision.
