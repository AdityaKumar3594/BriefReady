# BriefReady — Discovery Decision Register

**Discovery status:** Complete — 41 decisions recorded  
**Date:** 4 December 2026

This register records the participant's choices. Recommendations are not treated as decisions unless selected. Later answers refine earlier ones where noted.

| # | Topic | Selected decision | Product consequence |
|---:|---|---|---|
| 1 | Classification semantics | Strict evidence-based distinction | `Unclear` means stated but ambiguous; `Missing` means not stated. The later fourth status, `Conflict`, is also used. |
| 2 | Requirement granularity | Atomic extraction | Split compound sentences into independently verifiable requirement records before classification. |
| 3 | Evidence traceability | Mandatory for Confirmed and Unclear | Preserve exact quote, source offsets, extracted statement and classification reason. Conflict records preserve evidence for each side. Missing items have no fabricated quote. |
| 4 | Contradictions | Add a fourth status: Conflict | Final status set is Confirmed, Unclear, Conflict and Missing. |
| 5 | Conflict representation | Linked conflict group | Group conflicting requirements by ID and preserve each source record, evidence trace and resolution state. |
| 6 | Missing information | Context-aware completeness analysis | Use project-category checklists to surface candidate gaps; checklist entries are not assumed to be required features. |
| 7 | Project category | AI suggestion plus human confirmation | Suggest category and confidence/reasoning; user confirms or changes it before domain-specific checks. |
| 8 | Low category confidence | Needs Clarification | Ask the user to clarify category; run general gap analysis while deferring domain-specific checklist use. |
| 9 | Question priority | Impact-based tiers | Prioritise as Blocker, Important or Optional and explain why. |
| 10 | Client answers | Manual capture | Users enter answers themselves; link each answer to its question and update the analysis after review. No email/chat integration is required. |
| 11 | Editing | Two-layer editing | Free-form brief edits do not rewrite requirement records. Requirement edits are explicit and separately tracked. |
| 12 | Proposed changes | Separate proposal state | Preserve confirmed value; store a proposal separately until client confirmation and owner approval. |
| 13 | Approval history | Explicit approval with versions | Record response and approval; update active requirement while retaining earlier values and evidence. |
| 14 | Response provenance | Structured provenance | Store response text/fidelity, source type, date, recorder and approval state. Label it user-recorded, not independently verified. |
| 15 | Request updates | Append-only evidence log | Keep the original request immutable; add later client communications as separate evidence records. |
| 16 | Explicit replacement | Preserve superseded values | The initial preference was explicit supersession. Decision 17 refines the trigger for same-stakeholder updates; this decision remains relevant to preserving old values and marking replaced versions. |
| 17 | Latest instruction | Latest value wins for the same stakeholder | A newer statement from the same identified stakeholder that supplies a different value for the same requirement becomes active, even without explicit “replace” wording. Preserve the previous value. |
| 18 | Stakeholder disagreement | Manual resolution | Conflicting instructions from different stakeholders are not resolved by latest-wins; present both and require a human decision. |
| 19 | Stakeholder records | Lightweight registry | Record stakeholder name/identifier and role; organisation and authority are optional. Attribute communications to a source. |
| 20 | Brief structure | Standardised template | Eight sections: overview/objectives; confirmed scope/deliverables; functional requirements; non-functional requirements; constraints/deadlines; stakeholder responsibilities; acceptance criteria; exclusions/unresolved decisions. |
| 21 | Persistence | Accounts and cloud storage | Authenticated users save projects in persistent cloud storage and reopen them across devices. |
| 22 | Workspaces | Personal and team workspaces | Support both individual projects and shared team projects. |
| 23 | Workspace roles | Owner, Editor, Viewer | Owner has full workspace control; Editor can modify project information; Viewer is read-only. |
| 24 | AI processing | External LLM via backend | Keep keys server-side; validate structured output and evidence before saving results. |
| 25 | Retention | User-controlled | Keep projects until deleted; support project/account deletion and disclose legal retention exceptions and backup expiry. BriefReady does not use project data for its own model training. |
| 26 | AI uncertainty | Suggestions plus human review | AI may propose interpretations and confidence estimates, but suggestions remain proposals and never become Confirmed automatically. |
| 27 | Provider failure | Multi-provider fallback | Detect primary-provider failure and offer an alternative provider; fallback is subject to Decision 29 consent. |
| 28 | Provider configuration | Hybrid | Administrators configure approved providers, credentials, models and fallback order; users select from approved models and choose an approved primary. |
| 29 | Fallback privacy | Permission for every provider switch | Before sending project data to another provider, disclose the provider and request explicit user permission. No consent means no transfer. |
| 30 | Initial AI consent | Workspace-level | Workspace owner enables AI processing after reviewing disclosure; members are informed before submitting content. Revocation blocks future AI processing. |
| 31 | Export | Multiple formats | Target formats: copy, PDF, DOCX, Markdown and individual copy actions. MVP phasing is defined in the scope section. |
| 32 | Presentation | Internal and client-facing views | Both views use the same records. Internal notes, AI confidence and private analysis are excluded from client exports by default. |
| 33 | Reanalysis | User-triggered with preview | New evidence marks analysis stale; user starts reanalysis, reviews differences and approves changes. Keep previous analysis versions. |
| 34 | Concurrent edits | Optimistic concurrency | Use record versions, merge independent changes where safe and surface overlapping edits for resolution. |
| 35 | Saving | Autosave | Save drafts automatically and show save state. Autosave must never count as approval. |
| 36 | Approval permission | Owner-only | Only workspace Owner can approve/reject scope-affecting proposals and clarification-driven changes. Editors may record evidence and submit proposals. |
| 37 | Total AI failure | Safe recovery | Preserve input and last successful analysis; do not mark partial/invalid output complete; offer retry and manual recovery. |
| 38 | Security baseline | Security by default | HTTPS, encryption at rest for sensitive data, secure authentication, backend RBAC, tenant isolation, server-side secrets, input validation and audit logs. |
| 39 | Accessibility | Basic accessibility | Responsive layouts, readable text and keyboard-friendly controls. Do not claim WCAG 2.2 AA conformance. |
| 40 | Testing | Demo-based validation | Validate a small representative set of scenarios. Essential schema/evidence/data-integrity checks remain mandatory invariants; comprehensive coverage is not an MVP commitment. |
| 41 | MVP scope | Prioritised MVP | Deliver the core workflow, four statuses, evidence validation, domain gap checks, editable brief, questions, accounts, cloud persistence and essential collaboration. Defer advanced orchestration, detailed audit visualisations and secondary export enhancements. |

## Reconciliation rules

### Same stakeholder versus different stakeholders

- **Same identified stakeholder, same requirement, newer different value:** latest instruction becomes active, even if the message does not explicitly say “replace”. Retain the previous version and mark it Superseded.
- **Different stakeholders disagree:** create a Stakeholder Conflict and require manual resolution. Do not apply latest-wins across stakeholders.
- **Unclear whether two statements concern the same requirement:** do not guess; mark Unclear or Conflict as appropriate and request clarification.

### AI provider fallback and consent

The system may detect a primary-provider failure automatically. It must pause and request permission before sending the project data to a different provider. After consent, it can route the retry to the approved fallback. “Automatic fallback” never overrides the per-switch consent requirement.

### MVP phasing for export and providers

The target product supports Copy, PDF, DOCX and Markdown. The MVP should deliver Copy and PDF first; DOCX and Markdown are secondary export enhancements. The MVP should implement a provider adapter with one primary and one consent-gated fallback; advanced multi-provider routing, cascading policies and sophisticated orchestration are deferred.

### Test strategy

Demo-based validation is the selected test approach. Regardless, the product must not violate hard invariants: malformed structured output is rejected, evidence quotes/offsets are verified, workspace access is enforced server-side, and partial analyses are not presented as complete. These are safety rails, not a claim of comprehensive test coverage.

## Decisions intentionally not yet made

- Final frontend/backend/database/hosting stack.
- Specific LLM vendors and model names.
- Authentication method and MFA scope.
- Exact initial domain taxonomy/checklist content.
- Exact backup-expiry interval and legal retention schedule.
- Final export templates and visual design system.
- Team invitation mechanism and email delivery provider.
- Measured accuracy targets and test-set size.
