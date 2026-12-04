# BriefReady — Domain Glossary

This file contains domain vocabulary only. It intentionally excludes implementation instructions, API details and feature specifications.

## Requirements and evidence

**Atomic Requirement**  
A single independently verifiable requirement extracted from a project request or later project evidence.

**Evidence Status**  
The classification assigned to an atomic requirement based on what the available source records establish.

**Confirmed**  
A requirement explicitly stated with sufficiently clear meaning in an identified source.

**Unclear**  
A requirement or decision mentioned in a source whose meaning, scope or intended value is ambiguous.

**Conflict**  
A condition in which two or more active requirement statements cannot be satisfied or interpreted consistently without a decision.

**Missing**  
A decision area that is not stated in the available source material. A missing checklist item is not automatically a required feature.

**Evidence Trace**  
An exact excerpt from a source record, together with its source location, that supports a requirement classification.

**Evidence Provenance**  
Information describing where evidence originated, when it was received, who recorded it and whether the wording is verbatim or paraphrased.

**Evidence Log**  
The chronological, append-only record of original requests, client communications, clarification responses and supporting evidence.

**Conflict Group**  
A collection of contradictory requirement records linked by a shared identifier and preserved until the conflict is resolved.

**Stakeholder Conflict**  
A disagreement between instructions or requirements attributed to different project stakeholders that requires explicit human resolution.

**Superseded Requirement**  
A previously active requirement value that has been replaced by a later instruction while remaining available in project history.

## Project decisions and changes

**Project Category**  
The user-confirmed classification of a project that determines which domain-specific completeness checklist is relevant.

**Needs Clarification**  
A category state indicating that available evidence is insufficient to confidently identify the project's domain.

**Domain Checklist**  
A project-category-specific collection of decision areas used to identify potentially missing information.

**Decision Priority**  
An impact-based classification indicating how urgently an unresolved project decision needs clarification.

**Blocker**  
An unresolved decision that prevents meaningful estimation, implementation planning or scope definition.

**Important**  
An unresolved decision that materially affects scope, cost, schedule or functionality but does not necessarily prevent all progress.

**Optional**  
An unresolved decision that can reasonably be finalised later without materially blocking the current work.

**Clarification Question**  
A question created to obtain information needed to resolve an unclear, conflicting or missing decision.

**Clarification Response**  
Information manually recorded from a client's answer to a clarification question.

**Requirement Proposal**  
A suggested modification to an existing requirement that remains separate from the active confirmed value until it is approved.

**Requirement Version**  
A preserved historical state of a requirement, including its value, status, evidence and approval history.

**Analysis Version**  
A preserved snapshot of the requirement analysis based on a particular set of evidence records.

**Project Brief**  
A structured, editable document describing project objectives, scope, deliverables, constraints, responsibilities and unresolved decisions.

**Brief View**  
A presentation mode determining which project information is visible in an internal or client-facing brief.

**Brief Export**  
A portable representation of a project brief in a selected output format.

## AI and human oversight

**AI Interpretation**  
A model-generated explanation or suggested meaning of ambiguous language that requires human review before it becomes a project proposal.

**Needs Review**  
A review flag indicating that a human should inspect an extraction or interpretation. It is not a fifth Evidence Status.

**AI Analysis Provider**  
An external language-model service that analyses project requests and returns structured information.

**Fallback Provider**  
An alternative AI service used when the primary provider cannot complete an analysis, subject to user consent for each provider switch.

**Provider Configuration**  
The administrative settings governing approved AI providers, models, credentials and fallback order.

**AI Processing Consent**  
Explicit workspace authorisation for project information to be processed by an external AI provider.

**Fallback Consent**  
Explicit user authorisation to send project information to an alternative AI provider after a primary-provider failure.

## Workspace and governance

**Stakeholder**  
An individual involved in a project who can provide, clarify, review or approve project information.

**Workspace**  
A personal or team container that owns projects and defines which users can access them.

**Workspace Owner**  
The user with full administrative control over a workspace and exclusive authority to approve or reject scope-affecting changes.

**Workspace Editor**  
A user authorised to analyse and modify project information, record clarifications and submit proposals for approval.

**Workspace Viewer**  
A user with read-only access to workspace projects, briefs, evidence and history.

**Project Persistence**  
The storage and retrieval of project data across sessions and devices through authenticated cloud storage.

**Data Retention Policy**  
The rules governing how long project information is stored and how users can access, export and delete it.

**Optimistic Concurrency**  
A collaboration approach in which edits are saved against a known version and overlapping changes are detected rather than silently overwritten.
