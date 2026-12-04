# BriefReady — Product Specification

**Status:** Discovery-complete draft; implementation details remain subject to build-window constraints.  
**Product type:** Web application.  
**Primary users:** Freelancers and small software/design teams.  
**Core constraint:** No external communication integrations are required.

## 1. Product summary

BriefReady converts one or more client project communications into an editable, evidence-backed project brief. It distinguishes facts explicitly established by the source from ambiguous language, contradictions and information not supplied. It generates prioritised questions and a deliverables checklist, and it preserves the lifecycle of requirements as clients clarify or change scope.

BriefReady is not an autonomous project manager and does not decide what the client intended. Its role is to make uncertainty visible and help a human resolve it.

### Product promise

> No invented requirements. No hidden assumptions. Every decision has a clear status and a traceable source.

### Three named improvements

1. **Evidence-linked requirement extraction.** Requirements are atomic and linked to exact source excerpts with verifiable offsets.
2. **Impact-based decision prioritisation.** Unresolved decisions are prioritised as Blocker, Important or Optional, with an explanation.
3. **No-assumption brief compiler.** The brief is generated from confirmed information; unresolved fields remain `To be confirmed` and AI suggestions remain separate proposals.

## 2. Users and jobs to be done

### Freelancer / project lead

Needs to turn an informal client request into a defensible scope, identify unanswered questions, prepare a client-facing brief and avoid accidental scope creep.

### Small-team workspace owner

Needs to manage shared projects, control who can edit and approve changes, and retain a traceable history of client instructions.

### Team editor

Needs to analyse requests, record client answers, edit project information and submit requirement proposals without having final approval authority.

### Team viewer

Needs to inspect the latest approved brief, evidence and history without changing project data.

## 3. Core user journey

1. User registers or signs in and opens a personal or team workspace.
2. User creates a project and pastes one original client request.
3. BriefReady stores the original request as immutable evidence.
4. AI suggests a project category and explains its reasoning/confidence.
5. User confirms or changes the category. If uncertain, the user can select `Needs Clarification`; general gap analysis can continue while category-specific checks wait.
6. The analysis pipeline extracts atomic requirements, candidate missing decisions, vague terms, constraints, dates, deliverables and responsibilities.
7. Each extracted item receives one of four statuses: Confirmed, Unclear, Conflict or Missing.
8. Confirmed and Unclear items include exact source evidence and offsets. Conflict groups preserve each conflicting source. Missing items have no invented quote.
9. The user reviews the results, AI interpretations and human-review flags.
10. BriefReady creates prioritised clarification questions and a checklist.
11. The system compiles an editable internal brief and a client-facing brief from the same project records.
12. User edits draft wording, copies content or exports the brief.
13. The user manually records client responses and provenance. No email, messaging or calendar integration is assumed.
14. The user triggers reanalysis. BriefReady shows a diff and proposed changes.
15. The workspace Owner approves or rejects scope-affecting changes. Accepted changes create new requirement versions and preserve old values/evidence.
16. Project history remains available until deleted under the retention policy.

## 4. Requirement status model

Every atomic requirement or checklist decision item must have exactly one primary status:

| Status | Definition | Evidence rule |
|---|---|---|
| Confirmed | Explicitly stated and sufficiently clear in an identified source | Exact quote and source offsets required |
| Unclear | Mentioned, but meaning, scope or value is ambiguous | Exact quote and source offsets required |
| Conflict | Two or more active statements cannot be reconciled | Preserve each side's exact evidence and link them through a conflict group |
| Missing | Not stated in the available evidence | No source quote; show the missing decision area and why it matters |

`Needs Review` is an auxiliary review flag, not a fifth status. An AI confidence estimate is metadata, not proof and not a status.

### Atomicity

Compound statements must be decomposed into independently verifiable items. For example, “Build a five-page modern shop with login and payment by 15 January” should produce separate records for page count, design direction, e-commerce purpose, login, payment and deadline.

A related missing decision can coexist with a confirmed requirement. “Payment is required” can be Confirmed while “which payment provider?” is Missing.

### Evidence trace validation

For each Confirmed or Unclear item, store:

- exact `evidenceQuote`;
- `sourceRecordId`;
- start and end offsets using one documented, consistent convention;
- extracted requirement text;
- classification reason.

The backend must verify that the quote equals the substring of the identified source record at the stored offsets. Conflict groups preserve evidence for all statements involved. A failed match must be rejected or flagged for review; it must not be accepted as a verified citation.

Missing items must never receive fabricated quotations. Their origin should identify the checklist or analysis rule that surfaced the gap, not pretend it came from the client.

## 5. Category and completeness analysis

### Category suggestion

The model suggests a category, short rationale and model-estimated confidence. The user confirms or changes it. If the category is uncertain, set category state to `Needs Clarification` and ask a targeted question.

General missing-information checks may still run while a category is unresolved. Domain-specific checks must wait for user confirmation.

### Domain checklists

A checklist is a library of potentially relevant decision areas, not a list of mandatory features. For example, an e-commerce checklist may ask about payment provider, shipping, product management and refunds. The product must not imply that every project needs every checklist item.

An item absent from the evidence is surfaced as Missing only as a decision gap. It must not be added to confirmed scope.

### Initial checklist candidates

The following are examples for an initial seed library, not a final approved taxonomy:

- E-commerce: catalogue, payment, shipping, returns/refunds, inventory, customer accounts.
- Portfolio website: pages, project content, contact route, assets, hosting/ownership.
- SaaS: user roles, authentication, subscriptions, security, data handling, integrations.
- Mobile app: target platforms, device permissions, offline expectations, store release ownership.
- API: endpoints, authentication, rate limits, data contracts, documentation, availability expectations.

The team must validate and refine these checklists with real users before treating them as complete.

## 6. Conflict, change and approval lifecycle

### Conflict groups

A conflict group has a unique ID, two or more linked requirement/evidence records, a shared explanation, clarification question(s) and a resolution state. Original records must remain unchanged.

### Same-stakeholder updates

When the same identified stakeholder later provides a different value for the same requirement, the later value becomes active. The previous value is preserved and marked Superseded. This applies even without explicit “replace” wording, reflecting the selected latest-instruction-wins rule.

### Different-stakeholder disagreement

If different stakeholders provide conflicting instructions, create a Stakeholder Conflict and request human resolution. Do not automatically select the latest source. If source attribution or whether the statements concern the same requirement is uncertain, ask for clarification rather than guessing.

### Proposals and approval

Users may propose changes separately from confirmed requirements. A proposal contains the suggested value, author, linked base requirement and supporting evidence (if any). An unsupported freelancer suggestion must remain Proposed / awaiting client confirmation; it must not become Confirmed.

The workspace Owner alone can approve or reject scope-affecting proposals and clarification-driven changes. Editors may record responses and submit proposals. Approval creates a new requirement version and audit event; it does not erase the previous value or evidence.

### Clarification response provenance

A manually recorded client response must contain:

- response text;
- source type (message, meeting, call or other);
- response date/time if known;
- stakeholder/source attribution;
- recorder identity;
- fidelity (`verbatim` or `paraphrased`);
- linked clarification question and affected requirement(s);
- approval state.

If paraphrased, it must be labelled as a summary. BriefReady records the user's account of the client's response; it does not independently verify that the client made the statement.

## 7. Clarification question generation

Questions must be short, client-ready and linked to one or more unresolved decisions.

Priority tiers:

- **Blocker:** prevents meaningful estimation, scope definition or implementation planning.
- **Important:** materially affects cost, schedule, functionality or delivery risk.
- **Optional:** can reasonably be decided later.

Each question should include a reason for its priority. The AI must not invent deadlines, prices, technology choices or project scope when forming a question.

Users can copy the entire list or individual questions. Answers are captured manually in the application; no communication integration is required.

## 8. Brief generation and editing

### Standard structure

1. Project overview and objectives.
2. Confirmed scope and deliverables.
3. Functional requirements.
4. Non-functional requirements.
5. Constraints and deadlines.
6. Stakeholder responsibilities.
7. Acceptance criteria.
8. Exclusions and unresolved decisions.

The generator may adapt section relevance to the confirmed category, but it must preserve the overall structure. Empty or unresolved fields display `To be confirmed`. Only confirmed facts may appear as agreed scope.

### Two-layer editing

- **Draft editing:** The user may edit brief text and presentation without changing requirement records or evidence.
- **Requirement editing:** The user explicitly edits a requirement by creating a proposal or a new version. The original evidence remains intact.

Autosave saves draft content but never constitutes approval.

### Internal and client-facing views

Both views are generated from the same project records.

- Internal view may include evidence traces, confidence estimates, review flags, internal notes, prioritisation and risk analysis.
- Client-facing view includes professional scope, confirmed deliverables, relevant open questions, responsibilities and acceptance criteria.

Internal notes, AI confidence and private team discussions are excluded from client-facing exports by default. The user should preview the selected view before exporting.

### Exports

Target product: copy, PDF, DOCX, Markdown, and copy of individual sections/questions/requirements.

MVP: copy and PDF. DOCX and Markdown are later enhancements unless implementation time permits without compromising core reliability.

## 9. Accounts, workspaces and permissions

BriefReady supports personal and team workspaces.

| Role | Allowed actions |
|---|---|
| Owner | Full workspace administration, member management, project deletion, AI consent, provider/workspace settings and exclusive approval/rejection of scope-affecting changes |
| Editor | Create/analyse projects, edit project drafts, add evidence, record clarification responses, submit proposals and trigger reanalysis |
| Viewer | Read projects, briefs, evidence and history; no modification |

Permissions must be enforced by the backend on every relevant endpoint. Hiding a control in the frontend is not access control.

The final invitation workflow and team-member limits remain open implementation choices.

## 10. AI processing and privacy

### Initial processing consent

A workspace Owner reviews and enables AI processing. Members are shown a clear notice before submitting project content for analysis. Revoking consent blocks future AI requests; previously saved project records remain accessible.

### Provider configuration

Administrators configure approved providers, models, credentials and fallback order. Users choose from approved models and select an approved primary provider. Credentials remain server-side.

### Provider fallback

The system detects a primary-provider failure and identifies an approved fallback. Before sending project data to that provider, the system must show its identity and ask for explicit permission. If permission is denied, do not transfer the data; preserve the input and offer retry or manual recovery.

MVP implementation should support a primary provider plus one consent-gated fallback. Advanced cascading/failover orchestration is deferred.

### AI output safeguards

- Require structured output matching a versioned schema.
- Validate source IDs, quote text and offsets.
- Reject invalid or incomplete output as a completed analysis.
- Treat confidence as model-estimated metadata only.
- Never convert AI interpretations into Confirmed requirements without client evidence and the required human approval.

### Retention

Projects remain stored until users delete them. Support project deletion and account deletion, subject to clearly disclosed legal retention exceptions. Active-storage deletion and backup expiry must be documented. The exact backup-expiry period is not yet selected. BriefReady must not use project data for its own model training.

External AI providers have their own data handling terms; the application must disclose the selected provider and its applicable processing information rather than imply that BriefReady controls the provider's retention or training practices.

## 11. Reliability and collaboration

### Autosave

Draft edits autosave and display a clear save state (saving, saved, failed). Failed saves retain the local unsaved draft for retry where technically possible. Autosave never approves scope changes.

### Optimistic concurrency

Persist a revision number or equivalent version token. A save must be conditional on the version the editor last read. Independent field changes may be merged when safe. Overlapping changes must produce a conflict-resolution state; never silently discard another editor's work.

### Reanalysis

New evidence marks the analysis as stale. The user explicitly starts reanalysis. The result is compared with the current analysis and shown as proposed additions, modifications, newly surfaced gaps, conflicts or supersessions. Owner approval is required for scope-affecting changes.

### AI failure

On provider outage, malformed output, invalid evidence or interruption:

- preserve the original request and evidence log;
- preserve the last successful analysis;
- never save an invalid partial result as completed;
- show a useful error and retry path;
- request fallback consent before transfer;
- permit manual recovery where possible.

## 12. Security and accessibility

### Security baseline

- HTTPS in deployment.
- Secure authentication and session handling.
- Encryption at rest for sensitive stored data, using the selected hosting/database capabilities.
- Server-side role and workspace checks.
- Strict tenant isolation in queries and mutations.
- Server-side API secrets only.
- Input validation, output schema validation and safe error handling.
- Audit events for approvals, permission changes, evidence additions and destructive actions.
- Rate limiting and abuse controls appropriate to public AI endpoints.

MFA and advanced enterprise security are not confirmed MVP requirements.

### Accessibility target

The selected MVP target is basic accessibility: responsive desktop/tablet/mobile layout, readable text, visible focus and keyboard-friendly controls. Do not claim WCAG 2.2 AA compliance without a dedicated audit.

## 13. MVP scope

### Must deliver

- Account registration/sign-in and personal/team workspaces.
- Owner, Editor and Viewer access control.
- Project request input and immutable original evidence.
- AI category suggestion with human confirmation and low-confidence clarification.
- Atomic extraction and four statuses.
- Exact quote and offset validation.
- Context-aware missing-information checks using a small set of seeded domain checklists.
- Conflict groups and same-stakeholder latest-wins / cross-stakeholder manual resolution.
- Priority-ranked clarification questions.
- Manual response capture with provenance.
- Separate proposals, owner approval and basic version history.
- Standard editable brief with internal and client-facing views.
- Copy and PDF export.
- Autosave and optimistic concurrency conflict detection.
- Workspace-level AI consent, one primary provider and one consent-gated fallback.
- Safe recovery and essential data deletion controls.

### Defer

- DOCX and Markdown export.
- Advanced multi-provider orchestration, automatic provider ranking and multi-hop cascades.
- Detailed audit analytics/visualisation beyond a basic chronological history.
- Real-time collaborative cursors or live co-editing.
- Fine-grained custom permission policies.
- Broad domain taxonomy beyond validated starter categories.
- Automated email, WhatsApp, CRM or project-management integrations.
- Enterprise MFA/SSO unless required by the event.

## 14. Acceptance criteria

### AC-01: Classification
Given a request containing clear, vague, contradictory and absent details, the system produces atomic records with the four agreed statuses and does not conflate Unclear with Missing.

### AC-02: Evidence integrity
Every Confirmed and Unclear record contains an exact source quote and offsets that reproduce that quote from the stored source. Conflict groups retain evidence for all sides. Missing records have no fabricated quote.

### AC-03: No-assumption brief
The generated brief uses only Confirmed active requirements as agreed scope. Unclear, Conflict and Missing information is shown as unresolved or `To be confirmed`; AI suggestions remain visibly proposed.

### AC-04: Category confirmation
The system suggests a category but does not apply a domain checklist until the user confirms it. When category confidence is insufficient, it asks for clarification while allowing general gap analysis.

### AC-05: Prioritised questions
Unresolved decisions generate linked Blocker, Important or Optional questions with an explanation.

### AC-06: Manual clarification
A user can record a client response with source type, date, stakeholder, recorder and verbatim/paraphrased status, and link it to its question.

### AC-07: Approval and history
Only the workspace Owner can approve/reject scope-affecting proposals. Approval creates a new version; previous values and evidence remain available.

### AC-08: Stakeholder conflict
Conflicting instructions from different stakeholders are presented for manual resolution. A newer different value from the same stakeholder becomes active under the latest-wins rule while preserving the prior value.

### AC-09: Editing
Editing draft prose does not silently modify requirement records. Requirement changes are represented as proposals or versioned changes.

### AC-10: Collaboration
A stale version save cannot silently overwrite newer data. The system detects overlapping changes and provides a recovery path.

### AC-11: AI fallback consent
When primary processing fails, no content is sent to another provider until the user explicitly approves that particular provider switch.

### AC-12: Safe failure
Malformed output, invalid evidence or interrupted analysis is never presented as a completed valid analysis. The original request and last successful analysis remain available.

### AC-13: Access isolation
A user cannot access another workspace's projects by changing an ID or calling an endpoint directly. Owner/Editor/Viewer permissions are enforced server-side.

### AC-14: Export views
Client-facing export excludes internal-only notes and AI confidence by default. At least copy and PDF are available in the MVP.

### AC-15: Retention controls
Users with appropriate permission can delete projects; account deletion follows a documented process and disclosed exceptions.

## 15. Demo scenarios

1. “Build a modern website quickly.” — demonstrate vague terms and missing decisions.
2. “Build a five-page shop with login and payment.” — demonstrate atomic extraction and the distinction between payment being confirmed and provider being missing.
3. Two contradictory launch dates in one source — demonstrate a Conflict Group with both quotes.
4. Same client later changes page count — demonstrate latest-wins with previous version preserved.
5. Client and marketing manager disagree — demonstrate manual stakeholder conflict resolution.
6. Client answers a payment-provider question — demonstrate provenance, proposal, owner approval and updated brief.
7. Primary provider fails — demonstrate a consent prompt before fallback.
8. Two editors save overlapping changes — demonstrate optimistic concurrency conflict handling.

## 16. Known risks and open questions

- Demo-based validation is weaker than a broad labelled test set and may reduce confidence in reliability claims.
- Basic accessibility does not establish WCAG conformance.
- Latest-wins requires accurate stakeholder attribution; incorrect attribution can supersede the wrong requirement.
- Human entry of client responses is not independent verification; the UI must label provenance honestly.
- Team collaboration and audit history expand MVP scope. Keep live co-editing and detailed analytics deferred.
- Domain checklists can create false positives if presented as mandatory; label them as decision prompts.
- Provider data handling varies. The chosen provider and exact data terms must be reviewed before deployment.
- Exact stack, vendors, deployment, authentication method, retention periods and seed category library remain to be decided.
