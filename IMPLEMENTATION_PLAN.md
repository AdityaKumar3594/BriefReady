# BriefReady — Prioritised Implementation Plan

**Planning assumption:** All meaningful product implementation occurs inside the event's official build window. This document is a plan, not evidence that implementation has occurred.

## 1. MVP objective

Demonstrate the complete trust-centred workflow:

**Paste request → confirm category → extract atomic requirements → validate evidence → identify gaps/conflicts → prioritise questions → capture client clarification → approve changes → compile/edit/export brief.**

The MVP must include accounts, personal/team workspaces, essential Owner/Editor/Viewer collaboration, cloud persistence, safe AI processing and the four agreed statuses.

## 2. Three improvements to name in the submission

### Improvement 1 — Evidence-linked extraction

Every Confirmed/Unclear requirement is linked to exact source evidence and verified offsets. Conflict groups preserve both sides. This directly addresses hallucinated or unsupported requirements.

### Improvement 2 — Impact-based decision prioritisation

Missing and unclear decisions are grouped into Blocker, Important and Optional, with a reason. This reduces client-question overload and helps teams unblock scope work.

### Improvement 3 — No-assumption brief compiler

Only active Confirmed requirements appear as agreed scope. Unresolved values stay `To be confirmed`; AI suggestions remain proposals; client-facing output excludes internal analysis.

## 3. Suggested build phases

### Phase 0 — Repository and foundations

- Create repository structure and disclose templates/boilerplate.
- Configure frontend/backend projects, environment handling and lint/type checks.
- Define database entities and shared validation schemas.
- Add a minimal deployment pipeline.

**Exit condition:** App starts locally; backend health route works; environment secrets are not committed.

### Phase 1 — Accounts and workspaces

- Register/sign in/out.
- Create personal workspace and team workspace.
- Add Owner/Editor/Viewer membership model.
- Enforce access at backend routes and database queries.
- Add workspace-level AI consent record.

**Exit condition:** Viewer cannot mutate; Editor cannot approve; users cannot access another workspace's project.

### Phase 2 — Evidence and requirement analysis

- Create project and immutable original request record.
- Add category suggestion and explicit confirmation.
- Implement four-status requirement schema and atomic extraction prompt.
- Add runtime schema validation.
- Verify source quotes and offsets against stored evidence.
- Add seeded domain checklist and general gap analysis.
- Add conflict grouping and priority tiers.

**Exit condition:** Demo requests produce atomic records and invalid evidence is rejected.

### Phase 3 — Clarification lifecycle

- Generate linked client questions.
- Add manual response capture and provenance fields.
- Add stakeholder registry.
- Add proposal records and owner-only approval.
- Implement same-stakeholder latest-wins and cross-stakeholder manual conflict handling.
- Preserve requirement versions and evidence log.

**Exit condition:** A client answer can move a proposal through review/approval without overwriting old evidence.

### Phase 4 — Brief editor and exports

- Generate standard eight-section brief.
- Separate internal and client-facing views.
- Add draft editing with autosave.
- Keep requirement editing separate from prose editing.
- Add copy and PDF export.
- Ensure client export omits internal-only content.

**Exit condition:** User can edit, copy and download a brief that does not treat unresolved values as facts.

### Phase 5 — Reliability and team collaboration

- Add optimistic concurrency/revision checks.
- Add recoverable draft state and autosave indicators.
- Add safe AI failure handling.
- Implement primary provider plus one consent-gated fallback.
- Add essential audit events and deletion controls.

**Exit condition:** Provider failure and overlapping edits do not lose the original request or last valid analysis.

### Phase 6 — Demo preparation and evidence

- Run the representative scenarios below.
- Capture truthful screenshots/video and deployed link.
- Prepare architecture diagram and provider/library disclosure.
- Record team member contributions.
- Document known limitations and the future roadmap.

**Exit condition:** A judge can reproduce the core workflow and inspect the repository and documentation.

## 4. MVP versus later work

| Capability | MVP | Later |
|---|---|---|
| Four statuses and atomic extraction | Yes | Improve extraction quality |
| Exact quote/offset validation | Yes | Broader regression set |
| Category confirmation | Yes | More categories/checklists |
| Missing-gap analysis | Yes, small seeded library | Larger curated taxonomy |
| Priority tiers | Yes | Calibrated ranking from user feedback |
| Clarification capture | Yes, manual | Optional communication integrations only if a future product decision supports them |
| Evidence log and version history | Basic | Advanced timeline and audit visualisations |
| Personal/team accounts and roles | Yes | Fine-grained custom roles |
| Concurrency | Basic optimistic locking | Real-time collaboration |
| AI providers | One primary + one consent-gated fallback | Multiple providers, routing and cascading policies |
| Exports | Copy + PDF | DOCX + Markdown |
| Accessibility | Basic responsive/keyboard-friendly | Formal WCAG audit and remediation |
| Testing | Demo-based plus invariant checks | Broad labelled benchmark and automated regression suite |

## 5. Required demo cases

1. **Vague request:** “Build a modern website quickly.” Confirm Unclear vs Missing.
2. **Compound request:** E-commerce request with pages, login, payment and deadline. Show atomic records.
3. **Payment gap:** Payment functionality Confirmed, provider Missing.
4. **Contradictory dates:** Two different dates produce a Conflict Group and retain both quotes.
5. **Same-stakeholder change:** Later client message changes five pages to ten; ten becomes active and five is Superseded.
6. **Different stakeholder disagreement:** Client vs marketing manager; system asks for manual resolution.
7. **Clarification approval:** Record “Use Razorpay” with provenance, submit proposal and owner approval.
8. **No-assumption brief:** Unresolved fields display `To be confirmed`.
9. **Provider fallback:** Primary fails; second provider receives no content until the user consents.
10. **Concurrency:** Two editors change the same field; show conflict resolution without data loss.

## 6. Minimum validation despite demo-based testing choice

The selected strategy is demonstration-based, not comprehensive testing. Nevertheless, these invariants must be checked before showing the product:

- Runtime schema rejects invalid status values and malformed AI responses.
- Evidence quote/offset check passes for a valid example and rejects a mismatched quote.
- Missing records cannot claim a source quotation.
- Viewer mutation is denied by the backend.
- Cross-workspace project access is denied.
- Owner-only approval is enforced.
- Failed provider calls do not replace the last successful analysis.
- Fallback does not transmit data before consent.
- Stale writes produce a recoverable concurrency conflict.
- Client export does not include internal notes or confidence estimates.

These are core correctness checks, not a claim of broad test coverage.

## 7. Suggested demo metrics

Do not publish performance/accuracy claims before measuring them. For the demo set, report:

- number of manually reviewed sample requests;
- number of extracted requirements reviewed;
- exact evidence quote-match count;
- number of incorrect statuses found and corrected;
- unsupported scope items found in client brief;
- number of successful end-to-end runs;
- number of concurrency/fallback failure cases successfully recovered.

The selected validation depth is small-sample demo testing, so disclose the sample size and avoid generalising to all project requests.

## 8. Risks to manage

| Risk | Mitigation |
|---|---|
| Scope too broad for event window | Keep real-time editing, broad taxonomy, DOCX/Markdown and advanced routing deferred |
| AI fabricates evidence | Exact source verification and reject-on-mismatch |
| Missing checklist seems like a requirement | Label as decision gap, never add to agreed scope |
| Wrong category creates irrelevant gaps | Human confirmation; general analysis while category unresolved |
| Latest-wins supersedes wrong source | Stakeholder attribution; manual resolution across stakeholders |
| Manual response is not independently verified | Label as user-recorded statement and capture provenance |
| Provider fallback leaks client data | Per-switch consent and approved-provider list |
| Concurrent edits overwrite | Revision checks and overlap conflict handling |
| Weak validation undermines reliability score | Disclose demo sample limits; run the minimum invariant checks |
| Accessibility scope is basic | Do not claim WCAG compliance; test keyboard and responsive basics |

## 9. Contribution and submission records

Record actual work as it happens. For each team member, maintain:

- name and event-required identifier (in the organiser's submission form, not unnecessarily in this public document);
- role;
- concrete features/files/tests delivered;
- relevant commits or PRs;
- demo responsibility;
- AI tools and generated components used.

Do not fabricate interviews, test results, benchmarks, commit dates, team contributions or user feedback.
