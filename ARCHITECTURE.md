# BriefReady — Proposed Technical Architecture

**Status:** Proposed baseline, not a formally approved technology selection.

## 1. Architectural principles

1. Store evidence separately from generated analysis.
2. Keep source records immutable; represent changes as new records or versions.
3. Make requirement status and provenance first-class structured fields.
4. Treat LLM output as untrusted input until schema and evidence validation pass.
5. Enforce workspace permissions in the backend.
6. Require explicit consent before every external provider switch.
7. Separate editable document drafts from approved requirement state.
8. Prefer a modular monolith for the MVP; do not introduce microservices without a measured need.

## 2. Proposed stack

| Layer | Proposed option | Status |
|---|---|---|
| Frontend | React + TypeScript | Suggested, not approved |
| Styling | Tailwind CSS or a consistent component system | Suggested, not approved |
| Backend | Node.js + Express + TypeScript | Suggested, not approved |
| Database | MongoDB | Suggested, consistent with the cloud-persistence decision, not approved |
| Validation | Zod or equivalent runtime schema validator | Suggested |
| AI | Provider adapter interface around an external LLM API | Required architectural shape; vendor/model not selected |
| Authentication | Secure server-managed session or access/refresh-token design | To be decided |
| Deployment | Any HTTPS-capable hosting with managed database and secret storage | Vendor not selected |

For the MVP, use a modular monolith: one frontend, one API/backend and one database. Keep AI provider adapters modular without creating a separate microservice.

## 3. Logical components

```text
React Web Client
  ├─ Authentication and workspace UI
  ├─ Request/evidence editor
  ├─ Analysis review and conflict UI
  ├─ Clarification and proposal workflow
  ├─ Brief editor (internal/client-facing)
  └─ Export and history UI
          │ HTTPS / REST
          ▼
Express API (modular monolith)
  ├─ Auth and Workspace Access
  ├─ Project and Evidence Log
  ├─ Analysis Orchestrator
  │    ├─ Category Suggestion
  │    ├─ Atomic Requirement Extraction
  │    ├─ Domain Gap Analysis
  │    ├─ Question Prioritisation
  │    └─ Brief Compilation
  ├─ Evidence/Schema Validator
  ├─ Proposal and Approval Service
  ├─ Version/Concurrency Service
  ├─ Export Service
  └─ Audit Event Service
          │
          ├──────── MongoDB (or selected persistent database)
          │
          └──────── AI Provider Adapter
                       ├─ Primary provider
                       └─ Approved fallback (consent-gated)
```

## 4. Analysis pipeline

1. **Persist source:** Save the request as an immutable EvidenceRecord before calling the model.
2. **Category suggestion:** Ask the model for a category, rationale and estimated confidence. Require user confirmation.
3. **Prepare context:** Include the original source and confirmed category/checklist context. Do not silently merge unverified assumptions.
4. **Extract atomic records:** Require one independently verifiable statement per item.
5. **Classify:** Assign Confirmed, Unclear, Conflict or Missing. Conflict grouping may require comparing multiple extracted statements and source records.
6. **Attach evidence:** Require quote and offsets for Confirmed/Unclear; each conflict side has its own trace; Missing has no client quote.
7. **Validate schema:** Reject missing fields, invalid enums, broken references or malformed JSON.
8. **Validate evidence:** Reconstruct the source substring using the selected offset convention and compare exactly with the quote.
9. **Run domain checklist:** Only after the user confirms the category. Checklist gaps are decision prompts, not scope facts.
10. **Generate questions and brief:** Compile only confirmed active requirements into agreed scope; mark all unresolved fields `To be confirmed`.
11. **Persist analysis version:** Save only after all hard validations pass. Preserve previous successful versions.

### Offset convention

Choose and document one offset convention across frontend/backend/database before implementation. Use zero-based, end-exclusive offsets. If the backend is JavaScript/TypeScript, UTF-16 code-unit offsets align with JavaScript string slicing; ensure the UI uses the same convention. Do not mix byte offsets, Unicode code-point offsets and UTF-16 offsets.

## 5. Suggested data model

The following is a logical model, not a final database schema.

### User

- `id`
- `email`
- `displayName`
- `authCredentialReference` or provider identity
- `createdAt`, `updatedAt`, `deletedAt`

### Workspace

- `id`
- `name`
- `type`: `personal | team`
- `ownerUserId`
- `aiProcessingConsent`: enabled/disabled, consent version, accepted by, timestamp
- `createdAt`, `updatedAt`, `revision`

### WorkspaceMember

- `workspaceId`
- `userId`
- `role`: `owner | editor | viewer`
- `joinedAt`, `status`

Enforce one owner as the authoritative owner for the MVP unless ownership transfer is later specified.

### Stakeholder

- `id`, `workspaceId`, `projectId`
- `nameOrIdentifier`
- `role`
- `organisation` (optional)
- `authorityLevel` (optional)
- `createdAt`, `createdBy`

A stakeholder is a project-source identity, not necessarily a BriefReady user account.

### Project

- `id`, `workspaceId`, `title`, `createdBy`
- `categorySuggestion`, `categoryStatus`, `confirmedCategory`
- `currentAnalysisVersionId`
- `revision`
- `createdAt`, `updatedAt`, `deletedAt`

### EvidenceRecord (append-only)

- `id`, `projectId`
- `sourceType`: `original_request | client_message | meeting | call | other`
- `text`
- `fidelity`: `verbatim | paraphrased`
- `stakeholderId` (optional, required where attribution is known)
- `capturedAt` / `receivedAt` (when known)
- `recordedByUserId`
- `createdAt`
- `supersedesEvidenceId` (optional relationship; does not mutate prior evidence)

Do not update the original request text after creation. Corrections should be separate records with an explicit relationship.

### AnalysisVersion

- `id`, `projectId`, `versionNumber`
- `evidenceRecordIds` (snapshot of source set)
- `categoryUsed`, `categoryConfirmedBy`
- `requirements[]` or references to versioned requirement records
- `conflictGroupIds`, `clarificationQuestionIds`
- `providerId`, `modelId`, `schemaVersion`
- `createdAt`, `createdBy`
- `validationStatus`: `valid | rejected`

Only `valid` versions become the current successful analysis.

### Requirement / RequirementVersion

- `id`, `projectId`, `logicalRequirementId`
- `versionNumber`
- `text`, `requirementType` or domain tag
- `status`: `confirmed | unclear | conflict | missing`
- `evidenceTraces[]`: source ID, quote, start/end offsets
- `classificationReason`
- `aiConfidenceEstimate` (optional metadata)
- `needsReview` (boolean)
- `lifecycleState`: active, proposed, superseded, rejected, archived
- `createdFrom`: request, clarification, proposal, user edit, checklist
- `createdBy`, `createdAt`
- `supersedesRequirementVersionId` / `supersededById`

For Missing checklist entries, store the checklist item/rationale without fabricating an evidence trace.

### ConflictGroup

- `id`, `projectId`
- `memberRequirementVersionIds[]`
- `explanation`
- `clarificationQuestionIds[]`
- `resolutionStatus`: `unresolved | resolved`
- `resolutionRecordId` (optional)

### ClarificationQuestion

- `id`, `projectId`
- `questionText`
- `linkedRequirementIds[]` / `conflictGroupId`
- `priority`: `blocker | important | optional`
- `priorityReason`
- `status`: open, answered, resolved, dismissed

### ClarificationResponse

- `id`, `questionId`, `evidenceRecordId`
- `responseFidelity`: verbatim/paraphrased
- `sourceType`, `stakeholderId`, `recordedByUserId`, `receivedAt`
- `approvalStatus`: pending, approved, rejected

### RequirementProposal

- `id`, `baseRequirementVersionId`
- `proposedValue`, `reason`, `createdBy`
- `supportingEvidenceRecordIds[]`
- `status`: pending, approved, rejected, withdrawn
- `approvedByOwnerId`, `approvedAt`
- `resultingRequirementVersionId`

### BriefDraft / BriefVersion

- `id`, `projectId`, `analysisVersionId`
- `viewType`: internal/client
- `content` or structured section blocks
- `revision`, `createdBy`, `updatedAt`
- Keep draft prose separate from underlying requirement records.

### AuditEvent

- `id`, `workspaceId`, `projectId`
- `actorUserId`, `eventType`, `targetType`, `targetId`
- `beforeVersion`, `afterVersion` or concise change metadata
- `createdAt`

Do not put secrets or unnecessary full client text into audit events.

## 6. Permission matrix

| Action | Owner | Editor | Viewer |
|---|:---:|:---:|:---:|
| View projects/evidence/brief/history | Yes | Yes | Yes |
| Create project | Yes | Yes | No |
| Add evidence / record client answer | Yes | Yes | No |
| Run/re-run analysis (with consent) | Yes | Yes | No |
| Edit draft brief | Yes | Yes | No |
| Submit requirement proposal | Yes | Yes | No |
| Approve/reject scope proposal | Yes | No | No |
| Manage workspace members/settings | Yes | No | No |
| Set/revoke workspace AI consent | Yes | No | No |
| Delete project/workspace | Yes | No | No |

The exact ability to delete one project versus an entire workspace should be enforced consistently with ownership and disclosed deletion rules.

## 7. API surface (proposed)

All routes below are illustrative REST contracts. Exact names and payloads can change during implementation.

### Authentication

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/refresh` (if refresh-token sessions are selected)
- `GET /api/auth/me`

### Workspaces

- `GET /api/workspaces`
- `POST /api/workspaces`
- `GET /api/workspaces/:workspaceId`
- `PATCH /api/workspaces/:workspaceId`
- `POST /api/workspaces/:workspaceId/members` (invitation method TBD)
- `PATCH /api/workspaces/:workspaceId/members/:memberId`
- `DELETE /api/workspaces/:workspaceId/members/:memberId`
- `PATCH /api/workspaces/:workspaceId/ai-consent`

### Projects and evidence

- `POST /api/workspaces/:workspaceId/projects`
- `GET /api/workspaces/:workspaceId/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId` (requires revision token)
- `DELETE /api/projects/:projectId`
- `POST /api/projects/:projectId/evidence`
- `GET /api/projects/:projectId/evidence`

### Analysis and questions

- `POST /api/projects/:projectId/category-suggestion`
- `PATCH /api/projects/:projectId/category-confirmation`
- `POST /api/projects/:projectId/analyse`
- `POST /api/projects/:projectId/reanalyse`
- `GET /api/projects/:projectId/analysis-versions`
- `GET /api/projects/:projectId/clarification-questions`
- `POST /api/projects/:projectId/clarification-questions/:questionId/responses`

### Requirements and proposals

- `GET /api/projects/:projectId/requirements`
- `POST /api/projects/:projectId/requirements/:requirementId/proposals`
- `POST /api/projects/:projectId/proposals/:proposalId/approve`
- `POST /api/projects/:projectId/proposals/:proposalId/reject`
- `GET /api/projects/:projectId/conflicts`
- `POST /api/projects/:projectId/conflicts/:conflictId/resolve`

### Briefs and exports

- `GET /api/projects/:projectId/brief?view=internal|client`
- `PATCH /api/projects/:projectId/brief` (autosave with revision)
- `POST /api/projects/:projectId/exports` (copy/PDF in MVP)

### Error semantics

- `400`: invalid input/schema.
- `401`: unauthenticated.
- `403`: insufficient role or no workspace access.
- `404`: project/resource not found within accessible workspace.
- `409`: optimistic concurrency conflict or unresolved state transition.
- `422`: evidence or business-rule validation failed.
- `429`: rate limit.
- `502/503`: provider unavailable or invalid upstream response.

Never reveal whether an inaccessible project exists in another workspace; return a non-disclosing not-found/forbidden response according to the security design.

## 8. AI provider adapter and fallback

Use a common interface such as:

```ts
interface AnalysisProvider {
  id: string;
  modelId: string;
  analyse(input: AnalysisInput): Promise<unknown>;
}
```

Provider adapters return raw/untrusted output. A common validation layer parses the schema and checks evidence, regardless of provider.

Fallback flow:

1. Primary provider fails under a defined retry policy.
2. Backend identifies the next administrator-approved fallback.
3. UI shows provider identity and what information will be sent.
4. User explicitly approves this switch.
5. Backend records consent and dispatches the retry.
6. If denied, do not send data; preserve request and last successful analysis.
7. Log provider used and consent event without logging secrets.

MVP limit: one primary and one fallback provider. No cascading fallback chain.

## 9. Optimistic concurrency

Every editable aggregate carries a revision. A client submits the revision it last read. Backend performs a conditional update.

- If revision matches: apply and increment.
- If revision differs but changes touch independent fields: merge only if a safe deterministic merge exists.
- If changes overlap: return `409 Conflict` with current version and a recoverable draft; ask the user to resolve.

Never implement unqualified last-write-wins. Autosave should debounce changes but must not weaken version checks.

## 10. Security and operations

- Use HTTPS and secure cookie/session settings or a carefully implemented token lifecycle.
- Hash passwords with a modern password hashing algorithm if password authentication is selected.
- Apply workspace filters to every database operation; do not trust client-supplied workspace IDs.
- Store provider credentials in environment/secret management, never in source control or browser code.
- Encrypt sensitive stored data at rest using platform/database capabilities.
- Validate uploads and text length; limit request size and rate.
- Avoid logging full client requests, secret-bearing content or provider credentials by default.
- Record approvals, permission changes, deletions and evidence changes in an audit trail.
- Document data deletion and backup expiry.
- Review each external AI provider's data processing and retention terms before enabling it.

## 11. Open implementation choices

1. Exact React/Express/MongoDB selection.
2. Authentication design (sessions, token model, password reset and email verification).
3. Hosting, database hosting, object storage and secret manager.
4. Specific LLM provider(s), models, rate limits and retry policy.
5. Exact offset convention and text normalization policy.
6. Starter domain taxonomy and checklist ownership.
7. PDF generation library and template.
8. Team invitation delivery mechanism.
9. Backup expiry interval and deletion SLA.
