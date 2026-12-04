# ADR-0003: Support Personal and Team Workspaces with Backend-Enforced Roles

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decision owners:** BriefReady product owner/team

## Context

BriefReady must serve individual freelancers and small teams. Team projects contain confidential client requests and scope decisions. The product needs collaboration but must prevent unauthorised access and ensure that only the Owner can approve scope-affecting changes.

## Decision

Use personal and team workspaces. Each workspace has Owner, Editor and Viewer roles. Enforce all permissions in the backend. The Owner alone can approve/reject scope-affecting proposals and clarification-driven changes. Editors can create and modify project information, record evidence and submit proposals. Viewers are read-only.

## Consequences

**Positive**
- One product model serves solo users and small teams.
- Role responsibilities are understandable.
- Server-side checks provide a security boundary independent of UI state.

**Trade-offs**
- Multi-tenant data isolation, invitations and membership lifecycle add implementation complexity.
- Every project query and mutation must be workspace-scoped.
- Concurrent editing and owner availability require careful handling.

## Why this qualifies as an ADR

Workspace ownership and tenant boundaries are difficult to retrofit safely. The choice is more complex than a single-user MVP, but supports the stated collaboration requirement and protects client data.
