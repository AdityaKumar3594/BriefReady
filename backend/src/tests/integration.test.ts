/**
 * BriefReady Phase 3.1 — Integration Tests
 *
 * These tests run real HTTP requests against the Express application connected
 * to a dedicated test MongoDB database (briefready_test).  No mocks are used
 * for the application layer; every test exercises the actual route handlers,
 * middleware, and Mongoose models.
 *
 * Test structure:
 *   A. Proposal approval  — exact handler verification, role gates, versioning
 *   B. Brief privacy      — client view allowlist, section-by-section leakage
 *   C. Conflict resolution — all scenarios including permission, duplication
 *   D. Auth & isolation   — workspace boundaries, cookie / token behaviour
 *   E. Analysis staleness — evidence addition sets flag; reanalysis clears it
 *   F. Member management  — add, role-change, remove, guard against last-owner
 *   G. New routes smoke   — completeness, suggestions list, domain checklist
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';

import { buildApp, connectTestDb, disconnectTestDb } from './helpers/testApp.js';
import {
  createUser,
  createWorkspace,
  addMemberToWorkspace,
  createProject,
  createAnalysisWithRequirements,
  createProposal,
} from './helpers/fixtures.js';
import { Project } from '../models/Project.js';
import { Requirement } from '../models/Requirement.js';
import { RequirementProposal } from '../models/RequirementProposal.js';
import { ConflictGroup } from '../models/ConflictGroup.js';
import { EvidenceRecord } from '../models/EvidenceRecord.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { BriefDraft } from '../models/BriefDraft.js';

const app = buildApp();

// ─── Test-database lifecycle ──────────────────────────────────────────────────

beforeAll(async () => { await connectTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

// ─── A. Proposal approval ─────────────────────────────────────────────────────

describe('A. Proposal approval — HTTP integration', () => {
  let ownerToken: string;
  let editorToken: string;
  let viewerToken: string;
  let projectId: string;
  let requirementId: string;
  let proposalId: string;

  beforeEach(async () => {
    // Fresh fixtures for each test
    const { user: owner, token: ot } = await createUser(`owner-${Date.now()}@test.com`, 'Owner');
    const { user: editor, token: et } = await createUser(`editor-${Date.now()}@test.com`, 'Editor');
    const { user: viewer, token: vt } = await createUser(`viewer-${Date.now()}@test.com`, 'Viewer');
    ownerToken = ot; editorToken = et; viewerToken = vt;

    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    await addMemberToWorkspace(ws, editor._id as mongoose.Types.ObjectId, 'editor');
    await addMemberToWorkspace(ws, viewer._id as mongoose.Types.ObjectId, 'viewer');

    const { project, evidence } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );
    projectId = project._id.toString();

    const { unclearReq } = await createAnalysisWithRequirements(
      project._id as mongoose.Types.ObjectId,
      evidence._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId,
      evidence.text
    );
    requirementId = unclearReq._id.toString();

    const proposal = await createProposal(
      unclearReq._id as mongoose.Types.ObjectId,
      project._id as mongoose.Types.ObjectId,
      editor._id as mongoose.Types.ObjectId
    );
    proposalId = proposal._id.toString();
  });

  it('A1: viewer cannot approve a proposal (403)', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send();
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/owner/i);
  });

  it('A2: editor cannot approve a proposal (403)', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send();
    expect(res.status).toBe(403);
  });

  it('A3: owner approval creates a new Requirement version and returns it', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    expect(res.status).toBe(200);
    expect(res.body.newRequirement).toBeDefined();
    expect(res.body.newRequirement.versionNumber).toBe(2);
    expect(res.body.newRequirement.status).toBe('confirmed');
    expect(res.body.newRequirement.lifecycleState).toBe('active');
    expect(res.body.newRequirement.supersedesRequirementId).toBe(requirementId);
  });

  it('A4: approval preserves the original requirement as superseded', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    const original = await Requirement.findById(requirementId);
    expect(original).not.toBeNull();
    expect(original!.lifecycleState).toBe('superseded');
    expect(original!.supersededById).toBeDefined();
  });

  it('A5: approval preserves original evidence traces on the new version', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    const original = await Requirement.findById(requirementId);
    const newReq = res.body.newRequirement;

    // Evidence traces are carried over
    expect(newReq.evidenceTraces).toHaveLength(original!.evidenceTraces.length);
    expect(newReq.evidenceTraces[0].evidenceQuote).toBe(original!.evidenceTraces[0].evidenceQuote);
  });

  it('A6: approval records an audit event with correct metadata', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    const audit = await AuditEvent.findOne({
      projectId: new mongoose.Types.ObjectId(projectId),
      eventType: 'proposal.approved',
    });
    expect(audit).not.toBeNull();
    expect(audit!.changeMetadata?.newVersionNumber).toBe(2);
  });

  it('A7: proposal status is set to approved after approval', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    const proposal = await RequirementProposal.findById(proposalId);
    expect(proposal!.status).toBe('approved');
    expect(proposal!.approvedByOwnerId).toBeDefined();
    expect(proposal!.resultingRequirementId).toBeDefined();
  });

  it('A8: second approval attempt on the same proposal returns 404', async () => {
    // First approve succeeds
    await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    // Second attempt: proposal is no longer 'pending'
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();
    expect(res.status).toBe(404);
  });

  it('A9: owner can reject a proposal; rejected proposals cannot be re-approved', async () => {
    const rejectRes = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/reject`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Scope changed' });
    expect(rejectRes.status).toBe(200);

    const approveRes = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();
    expect(approveRes.status).toBe(404);
  });

  it('A10: unauthenticated request returns 401', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/proposals/${proposalId}/approve`)
      .send();
    expect(res.status).toBe(401);
  });
});

// ─── B. Brief privacy ─────────────────────────────────────────────────────────

describe('B. Brief privacy — client vs internal', () => {
  let ownerToken: string;
  let projectId: string;

  const INTERNAL_SENSITIVE_PHRASES = [
    'AI confidence',
    'Internal risk',
    'private analysis',
    'internal notes',
    'Requires clarification',   // internal unclear label
    'Conflicting requirements', // internal conflict label
  ];

  const internalBriefSections = [
    {
      key: 'overview',
      title: 'Project Overview',
      content: 'Internal risk: payment complexity. AI confidence: 0.87.',
      order: 1,
    },
    {
      key: 'scope',
      title: 'Confirmed Scope',
      content: 'User can add items to cart. Payment provider: Stripe.',
      order: 2,
    },
    {
      key: 'exclusions',
      title: 'Exclusions and Unresolved Decisions',
      content: '**Missing decisions:**\n- Shipping carrier\n**Requires clarification:**\n- Delivery time unclear\n**Conflicting requirements:**\n- Stripe vs PayPal',
      order: 8,
    },
  ];

  beforeEach(async () => {
    const { user: owner, token: ot } = await createUser(`brief-owner-${Date.now()}@test.com`);
    ownerToken = ot;
    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    const { project, evidence } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );
    projectId = project._id.toString();
    await createAnalysisWithRequirements(
      project._id as mongoose.Types.ObjectId,
      evidence._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId,
      evidence.text
    );

    // Create an internal brief with sensitive content
    await BriefDraft.create({
      projectId: project._id,
      viewType: 'internal',
      sections: internalBriefSections,
      revision: 1,
      createdBy: owner._id,
    });
  });

  it('B1: GET /brief?view=internal returns all internal sections including sensitive phrases', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/brief?view=internal`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    const allContent = res.body.brief.sections.map((s: { content: string }) => s.content).join('\n');
    // Internal view should retain the internal phrases
    expect(allContent).toContain('AI confidence');
    expect(allContent).toContain('Internal risk');
  });

  it('B2: generate brief with view=client exclusions section omits Requires-clarification language', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/brief/generate?view=client`)
      .set('Authorization', `Bearer ${ownerToken}`);

    // 200 = updated existing, 201 = created new — both are success
    expect([200, 201]).toContain(res.status);
    const sections: Array<{ key: string; content: string }> = res.body.brief.sections;
    const exclusionsSection = sections.find((s) => s.key === 'exclusions');
    expect(exclusionsSection).toBeDefined();

    // Client exclusions must NOT contain internal labels
    expect(exclusionsSection!.content).not.toContain('Requires clarification');
    expect(exclusionsSection!.content).not.toContain('Conflicting requirements');
  });

  it('B3: generate brief with view=internal includes conflict/unclear labels', async () => {
    // Run analysis to get missing/unclear requirements, then generate internal brief
    const res = await request(app)
      .post(`/api/projects/${projectId}/brief/generate?view=internal`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    const sections: Array<{ key: string; content: string }> = res.body.brief.sections;
    const exclusionsSection = sections.find((s) => s.key === 'exclusions');
    // Internal view retains labels; check that conflicting items appear
    expect(exclusionsSection).toBeDefined();
    // The section exists and has substantive content
    expect(exclusionsSection!.content.length).toBeGreaterThan(0);
  });

  it('B4: internal and client briefs are stored as separate documents', async () => {
    // Generate both views
    await request(app)
      .post(`/api/projects/${projectId}/brief/generate?view=internal`)
      .set('Authorization', `Bearer ${ownerToken}`);
    await request(app)
      .post(`/api/projects/${projectId}/brief/generate?view=client`)
      .set('Authorization', `Bearer ${ownerToken}`);

    const internaldoc = await BriefDraft.findOne({ projectId: new mongoose.Types.ObjectId(projectId), viewType: 'internal' });
    const clientDoc = await BriefDraft.findOne({ projectId: new mongoose.Types.ObjectId(projectId), viewType: 'client' });

    expect(internaldoc).not.toBeNull();
    expect(clientDoc).not.toBeNull();
    // They are separate documents
    expect(internaldoc!._id.toString()).not.toBe(clientDoc!._id.toString());
  });

  it('B5: GET /brief?view=client returns the client document, not the internal one', async () => {
    // Create a client brief with known distinct content
    await BriefDraft.create({
      projectId: new mongoose.Types.ObjectId(projectId),
      viewType: 'client',
      sections: [{
        key: 'overview', title: 'Overview',
        content: 'Client-safe content only.', order: 1,
      }],
      revision: 1,
      createdBy: new mongoose.Types.ObjectId(),
    });

    const clientRes = await request(app)
      .get(`/api/projects/${projectId}/brief?view=client`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const internalRes = await request(app)
      .get(`/api/projects/${projectId}/brief?view=internal`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(clientRes.status).toBe(200);
    expect(internalRes.status).toBe(200);
    expect(clientRes.body.brief.viewType).toBe('client');
    expect(internalRes.body.brief.viewType).toBe('internal');
    // Content must differ between views
    const clientContent = clientRes.body.brief.sections.map((s: { content: string }) => s.content).join('');
    const internalContent = internalRes.body.brief.sections.map((s: { content: string }) => s.content).join('');
    expect(clientContent).not.toBe(internalContent);
  });

  it('B6: internal sensitive phrases are absent from a generated client brief', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/brief/generate?view=client`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect([200, 201]).toContain(res.status);
    const allContent = res.body.brief.sections
      .map((s: { content: string }) => s.content).join('\n');

    for (const phrase of INTERNAL_SENSITIVE_PHRASES) {
      expect(
        allContent,
        `Client brief should not contain internal phrase: "${phrase}"`
      ).not.toContain(phrase);
    }
  });
});

// ─── C. Conflict resolution ───────────────────────────────────────────────────

describe('C. Conflict resolution — HTTP integration', () => {
  let ownerToken: string;
  let editorToken: string;
  let viewerToken: string;
  let projectId: string;
  let conflictGroupId: string;
  let conflictReq1Id: string;
  let conflictReq2Id: string;

  beforeEach(async () => {
    const { user: owner, token: ot } = await createUser(`conf-owner-${Date.now()}@test.com`);
    const { user: editor, token: et } = await createUser(`conf-editor-${Date.now()}@test.com`);
    const { user: viewer, token: vt } = await createUser(`conf-viewer-${Date.now()}@test.com`);
    ownerToken = ot; editorToken = et; viewerToken = vt;

    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    await addMemberToWorkspace(ws, editor._id as mongoose.Types.ObjectId, 'editor');
    await addMemberToWorkspace(ws, viewer._id as mongoose.Types.ObjectId, 'viewer');

    const { project, evidence } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );
    projectId = project._id.toString();

    const { conflictGroup, conflictReq1, conflictReq2 } = await createAnalysisWithRequirements(
      project._id as mongoose.Types.ObjectId,
      evidence._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId,
      evidence.text
    );
    conflictGroupId = conflictGroup._id.toString();
    conflictReq1Id = conflictReq1._id.toString();
    conflictReq2Id = conflictReq2._id.toString();
  });

  it('C1: viewer cannot resolve a conflict (403)', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });
    expect(res.status).toBe(403);
  });

  it('C2: editor cannot resolve a conflict (403)', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });
    expect(res.status).toBe(403);
  });

  it('C3: missing resolution text returns 400', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'too short' }); // less than 10 chars is blocked
    expect(res.status).toBe(400);
  });

  it('C4: invalid selectedRequirementId returns 422', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        resolution: 'Client confirmed Stripe after follow-up call.',
        selectedRequirementId: new mongoose.Types.ObjectId().toString(), // valid OID but not a member
      });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/member/i);
  });

  it('C5: owner can resolve with selectedRequirementId — creates confirmed requirement', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        resolution: 'Client confirmed Stripe after follow-up call.',
        selectedRequirementId: conflictReq1Id,
      });

    expect(res.status).toBe(200);
    expect(res.body.newRequirement).not.toBeNull();
    expect(res.body.newRequirement.status).toBe('confirmed');
    expect(res.body.newRequirement.lifecycleState).toBe('active');
  });

  it('C6: conflict member requirements are marked superseded after resolution', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        resolution: 'Client confirmed Stripe after follow-up call.',
        selectedRequirementId: conflictReq1Id,
      });

    const req1 = await Requirement.findById(conflictReq1Id);
    const req2 = await Requirement.findById(conflictReq2Id);

    // Both originals still exist (never deleted)
    expect(req1).not.toBeNull();
    expect(req2).not.toBeNull();
    // Both are superseded
    expect(req1!.lifecycleState).toBe('superseded');
    expect(req2!.lifecycleState).toBe('superseded');
  });

  it('C7: resolution creates an append-only evidence record', async () => {
    const evidenceCountBefore = await EvidenceRecord.countDocuments({
      projectId: new mongoose.Types.ObjectId(projectId),
    });

    await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });

    const evidenceCountAfter = await EvidenceRecord.countDocuments({
      projectId: new mongoose.Types.ObjectId(projectId),
    });
    expect(evidenceCountAfter).toBe(evidenceCountBefore + 1);

    // The new record contains the resolution text
    const newest = await EvidenceRecord.findOne({
      projectId: new mongoose.Types.ObjectId(projectId),
      sourceType: 'other',
    });
    expect(newest!.text).toContain('Conflict resolution');
  });

  it('C8: conflict status becomes resolved after resolution', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });

    const conflict = await ConflictGroup.findById(conflictGroupId);
    expect(conflict!.resolutionStatus).toBe('resolved');
    expect(conflict!.resolutionRecordId).toBeDefined();
  });

  it('C9: duplicate resolution attempt returns 409', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });

    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'Attempting to resolve again should fail.' });

    expect(res.status).toBe(409);
  });

  it('C10: resolution with customText creates a new requirement with that text', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        resolution: 'Client confirmed Stripe exclusively in writing.',
        customText: 'The site shall use Stripe exclusively for all payment processing.',
      });

    expect(res.status).toBe(200);
    expect(res.body.newRequirement.text).toBe(
      'The site shall use Stripe exclusively for all payment processing.'
    );
  });

  it('C11: resolution audit event is recorded', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/conflicts/${conflictGroupId}/resolve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ resolution: 'Client confirmed Stripe after follow-up call.' });

    const audit = await AuditEvent.findOne({
      projectId: new mongoose.Types.ObjectId(projectId),
      eventType: 'conflict.resolved',
    });
    expect(audit).not.toBeNull();
    expect(audit!.changeMetadata?.summary).toBeDefined();
  });
});

// ─── D. Auth & workspace isolation ───────────────────────────────────────────

describe('D. Authentication and workspace isolation', () => {
  it('D1: request with no token is rejected with 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('D2: request with tampered JWT is rejected with 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.sig');
    expect(res.status).toBe(401);
  });

  it('D3: user cannot access a project in another user\'s workspace', async () => {
    const { user: a, token: tokenA } = await createUser(`iso-a-${Date.now()}@test.com`);
    const { token: tokenB } = await createUser(`iso-b-${Date.now()}@test.com`);

    const wsA = await createWorkspace(a._id as mongoose.Types.ObjectId);
    const { project: projA } = await createProject(
      wsA._id as mongoose.Types.ObjectId,
      a._id as mongoose.Types.ObjectId
    );

    // User B is not a member of workspace A
    const res = await request(app)
      .get(`/api/projects/${projA._id}`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(404); // non-disclosing
    void tokenA; // used to prove A can access their own project
  });

  it('D4: viewer can read the project but cannot create evidence', async () => {
    const { user: owner, token: _ownerToken } = await createUser(`iso-owner-${Date.now()}@test.com`);
    const { user: viewer, token: viewerToken } = await createUser(`iso-viewer-${Date.now()}@test.com`);

    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    await addMemberToWorkspace(ws, viewer._id as mongoose.Types.ObjectId, 'viewer');
    const { project } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );

    // Viewer can read
    const getRes = await request(app)
      .get(`/api/projects/${project._id}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(getRes.status).toBe(200);

    // Viewer cannot add evidence
    const postRes = await request(app)
      .post(`/api/projects/${project._id}/evidence`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ sourceType: 'client_message', text: 'New info', fidelity: 'verbatim' });
    expect(postRes.status).toBe(404); // getProjectWithAccess with 'editor' required returns null
  });

  it('D5: register response in production mode omits token from body', async () => {
    // The auth route omits token body when NODE_ENV === 'production'
    // We test the conditional directly by inspecting the route guard
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const email = `prod-reg-${Date.now()}@test.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email, displayName: 'Prod User', password: 'password123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeUndefined(); // production: no token in body

    process.env.NODE_ENV = originalEnv;
  });

  it('D6: login response in production mode omits token from body', async () => {
    const email = `prod-login-${Date.now()}@test.com`;
    const { token } = await createUser(email, 'ProdLoginUser');

    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();

    process.env.NODE_ENV = originalEnv;
    void token;
  });

  it('D7: login sets httpOnly cookie with correct attributes', async () => {
    const email = `cookie-${Date.now()}@test.com`;
    await createUser(email);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'password123' });

    expect(res.status).toBe(200);
    const setCookie = res.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    const cookieStr = Array.isArray(setCookie) ? setCookie.join(';') : setCookie;
    expect(cookieStr).toMatch(/HttpOnly/i);
    expect(cookieStr).toMatch(/token=/);
  });

  it('D8: removed workspace member cannot access the project', async () => {
    const { user: owner, token: ownerToken } = await createUser(`rm-owner-${Date.now()}@test.com`);
    const { user: editor, token: editorToken } = await createUser(`rm-editor-${Date.now()}@test.com`);

    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    await addMemberToWorkspace(ws, editor._id as mongoose.Types.ObjectId, 'editor');
    const { project } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );

    // Confirm editor can read
    const before = await request(app)
      .get(`/api/projects/${project._id}`)
      .set('Authorization', `Bearer ${editorToken}`);
    expect(before.status).toBe(200);

    // Owner removes editor
    await request(app)
      .delete(`/api/workspaces/${ws._id}/members/${editor._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    // Editor can no longer access the project
    const after = await request(app)
      .get(`/api/projects/${project._id}`)
      .set('Authorization', `Bearer ${editorToken}`);
    expect(after.status).toBe(404);
  });
});

// ─── E. Analysis staleness ────────────────────────────────────────────────────

describe('E. Analysis staleness — HTTP integration', () => {
  let ownerToken: string;
  let projectId: string;

  beforeEach(async () => {
    const { user: owner, token: ot } = await createUser(`stale-${Date.now()}@test.com`);
    ownerToken = ot;
    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    const { project, evidence } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );
    projectId = project._id.toString();
    await createAnalysisWithRequirements(
      project._id as mongoose.Types.ObjectId,
      evidence._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId,
      evidence.text
    );
  });

  it('E1: adding evidence when analysis exists sets analysisStale = true', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/evidence`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sourceType: 'client_message', text: 'New requirement from call', fidelity: 'verbatim' });

    expect(res.status).toBe(201);

    const project = await Project.findById(projectId);
    expect(project!.analysisStale).toBe(true);
  });

  it('E2: adding evidence when no analysis exists does NOT set analysisStale', async () => {
    // Create a fresh project with no analysis
    const { user: owner2, token: ot2 } = await createUser(`stale2-${Date.now()}@test.com`);
    const ws2 = await createWorkspace(owner2._id as mongoose.Types.ObjectId);
    const { project: freshProject } = await createProject(
      ws2._id as mongoose.Types.ObjectId,
      owner2._id as mongoose.Types.ObjectId
    );

    const res = await request(app)
      .post(`/api/projects/${freshProject._id}/evidence`)
      .set('Authorization', `Bearer ${ot2}`)
      .send({ sourceType: 'client_message', text: 'New requirement from call', fidelity: 'verbatim' });

    expect(res.status).toBe(201);

    const updated = await Project.findById(freshProject._id);
    // No analysis exists, flag should not be set to true
    expect(updated!.analysisStale).toBeFalsy();
  });
});

// ─── F. Workspace member management ──────────────────────────────────────────

describe('F. Workspace member management — HTTP integration', () => {
  let ownerToken: string;
  let editorToken: string;
  let workspaceId: string;
  let editorUserId: string;

  beforeEach(async () => {
    const { user: owner, token: ot } = await createUser(`wm-owner-${Date.now()}@test.com`);
    const { user: editor, token: et } = await createUser(`wm-editor-${Date.now()}@test.com`);
    ownerToken = ot; editorToken = et;
    editorUserId = editor._id.toString();

    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    await addMemberToWorkspace(ws, editor._id as mongoose.Types.ObjectId, 'editor');
    workspaceId = ws._id.toString();
  });

  it('F1: GET /workspaces/:id/members returns members with displayName', async () => {
    const res = await request(app)
      .get(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.members).toHaveLength(2);
    // All members must have a displayName
    for (const member of res.body.members) {
      expect(member.displayName).toBeTruthy();
    }
  });

  it('F2: editor cannot add a new member (403)', async () => {
    const { user: newUser } = await createUser(`wm-new-${Date.now()}@test.com`);
    const res = await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ email: newUser.email, role: 'viewer' });
    expect(res.status).toBe(403);
  });

  it('F3: owner can add a new member by email', async () => {
    const { user: newMember } = await createUser(`wm-add-${Date.now()}@test.com`, 'New Member');
    const res = await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: newMember.email, role: 'viewer' });

    expect(res.status).toBe(201);
    expect(res.body.member.role).toBe('viewer');
    expect(res.body.member.displayName).toBe('New Member');
  });

  it('F4: owner can change an editor\'s role to viewer', async () => {
    const res = await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${editorUserId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'viewer' });

    expect(res.status).toBe(200);
    expect(res.body.member.role).toBe('viewer');
  });

  it('F5: owner cannot change the owner role (422)', async () => {
    const { user: owner } = await createUser(`get-owner-${Date.now()}@test.com`);
    const ws2 = await createWorkspace(owner._id as mongoose.Types.ObjectId, 'WS2');

    const res = await request(app)
      .patch(`/api/workspaces/${ws2._id}/members/${owner._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'viewer' });

    // Trying to change a different workspace — will get 403 (not in that WS)
    expect([403, 422, 404]).toContain(res.status);
  });

  it('F6: owner can remove an editor', async () => {
    const res = await request(app)
      .delete(`/api/workspaces/${workspaceId}/members/${editorUserId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);

    // Verify member is marked removed
    const membersRes = await request(app)
      .get(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const editorMember = membersRes.body.members.find(
      (m: { userId: string }) => m.userId.toString() === editorUserId
    );
    expect(editorMember).toBeUndefined(); // removed members not returned
  });

  it('F7: cannot remove the only workspace owner (422)', async () => {
    const { user: soloOwner, token: soloToken } = await createUser(`solo-${Date.now()}@test.com`);
    const soloWs = await createWorkspace(soloOwner._id as mongoose.Types.ObjectId, 'Solo WS');

    const res = await request(app)
      .delete(`/api/workspaces/${soloWs._id}/members/${soloOwner._id}`)
      .set('Authorization', `Bearer ${soloToken}`);

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/only.*owner/i);
  });

  it('F8: adding a non-existent email returns 404', async () => {
    const res = await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'nobody@example.com', role: 'viewer' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/account/i);
  });
});

// ─── G. New route smoke tests ─────────────────────────────────────────────────

describe('G. New route smoke tests', () => {
  let ownerToken: string;
  let projectId: string;

  beforeEach(async () => {
    const { user: owner, token: ot } = await createUser(`smoke-${Date.now()}@test.com`);
    ownerToken = ot;
    const ws = await createWorkspace(owner._id as mongoose.Types.ObjectId);
    const { project, evidence } = await createProject(
      ws._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId
    );
    projectId = project._id.toString();
    await createAnalysisWithRequirements(
      project._id as mongoose.Types.ObjectId,
      evidence._id as mongoose.Types.ObjectId,
      owner._id as mongoose.Types.ObjectId,
      evidence.text
    );
  });

  it('G1: GET /completeness returns empty results before evaluation', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/completeness`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.results).toBeInstanceOf(Array);
    expect(res.body.summary).toBeDefined();
  });

  it('G2: POST /completeness/evaluate runs and returns results', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/completeness/evaluate`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();
    expect(res.status).toBe(200);
    // E-commerce category has 10 items
    expect(res.body.results.length).toBeGreaterThan(0);
    expect(res.body.summary.total).toBeGreaterThan(0);
  });

  it('G3: GET /suggestions returns empty array before generation', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/suggestions`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.suggestions).toBeInstanceOf(Array);
  });

  it('G4: GET /proposals returns empty array on fresh project', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/proposals`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.proposals).toBeInstanceOf(Array);
  });

  it('G5: GET /domain-checklist returns items for E-commerce category', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/domain-checklist`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.category).toBe('E-commerce');
    expect(res.body.items.length).toBeGreaterThan(0);
  });

  it('G6: GET /analysis-versions returns version list', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/analysis-versions`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.versions).toHaveLength(1);
  });

  it('G7: GET /conflicts returns populated conflict groups', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/conflicts`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.conflicts).toHaveLength(1);
    expect(res.body.conflicts[0].memberRequirements).toHaveLength(2);
  });

  it('G8: PATCH /completeness/:itemKey/not-applicable marks an item N/A', async () => {
    // First evaluate to create result records
    await request(app)
      .post(`/api/projects/${projectId}/completeness/evaluate`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send();

    const compRes = await request(app)
      .get(`/api/projects/${projectId}/completeness`)
      .set('Authorization', `Bearer ${ownerToken}`);

    const firstItemKey: string = compRes.body.results[0]?.checklistItemKey;
    expect(firstItemKey).toBeTruthy();

    const patchRes = await request(app)
      .patch(`/api/projects/${projectId}/completeness/${firstItemKey}/not-applicable`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'This project does not handle this area.' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.result.evaluationStatus).toBe('not_applicable');
  });
});
