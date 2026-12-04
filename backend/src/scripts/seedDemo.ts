/**
 * BriefReady — Idempotent development seed script
 *
 * Creates a demo user, workspace, and project (Botaniq Handmade Skincare Store)
 * with a realistic original request that exercises all four requirement statuses
 * and a deadline conflict.
 *
 * Run with:  npx tsx --env-file=.env src/scripts/seedDemo.ts
 *
 * Safety rules:
 *  - Does NOT overwrite real user accounts or existing projects with the same seed title.
 *  - Only runs in development mode.
 *  - Seed data is NOT injected into the AI analysis pipeline.
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { EvidenceRecord } from '../models/EvidenceRecord.js';
import { Requirement } from '../models/Requirement.js';
import { ConflictGroup } from '../models/ConflictGroup.js';
import { ClarificationQuestion } from '../models/ClarificationQuestion.js';
import { AnalysisVersion } from '../models/AnalysisVersion.js';
import { AuditEvent } from '../models/AuditEvent.js';

// ─── Seed data ─────────────────────────────────────────────────────────────

const SEED_TITLE = '[DEMO] Botaniq Handmade Skincare Store';

/*
 * The original request text is the immutable source. Every evidence quote below
 * must be an exact substring of this string at the stated UTF-16 offsets.
 * Offsets are verified by this script before seeding.
 */
const ORIGINAL_REQUEST = `We need an e-commerce website for BotanIQ, our handmade skincare brand. ` +
  `The site should have five pages: Home, Shop, About, Blog, and Contact. ` +
  `Products must be manageable from an admin dashboard, with categories for serums, creams, and oils. ` +
  `Customers should be able to create accounts, add items to a cart, and check out using Razorpay. ` +
  `We want the design to feel modern and natural. ` +
  `The website must launch by 15 January. ` +
  `Our marketing team has confirmed the launch date is 20 January. ` +
  `We have not decided on a shipping provider yet.`;

function assertSlice(source: string, start: number, end: number, expected: string): void {
  const actual = source.slice(start, end);
  if (actual !== expected) {
    throw new Error(
      `Evidence offset mismatch!\n` +
      `  expected: "${expected}"\n` +
      `  got:      "${actual}"\n` +
      `  offsets:  [${start}, ${end}]`
    );
  }
}


// ─── Main ───────────────────────────────────────────────────────────────────

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Seed script must not run in production.');
    process.exit(1);
  }

  await connectDatabase();
  console.log('Connected to database.');

  // Check for existing demo project — idempotent
  const existingProject = await Project.findOne({ title: SEED_TITLE });
  if (existingProject) {
    console.log(`Demo project "${SEED_TITLE}" already exists. Skipping seed.`);
    await mongoose.disconnect();
    return;
  }

  // ── 1. Create or reuse demo user ─────────────────────────────────────────
  const demoEmail = 'demo@briefready.dev';
  let user = await User.findOne({ email: demoEmail });
  if (!user) {
    const passwordHash = await bcrypt.hash('demo1234!', 12);
    user = await User.create({
      email: demoEmail,
      displayName: 'Demo User',
      passwordHash,
    });
    console.log(`Created demo user: ${demoEmail}`);
  } else {
    console.log(`Reusing existing demo user: ${demoEmail}`);
  }

  // ── 2. Create or reuse demo workspace ────────────────────────────────────
  let workspace = await Workspace.findOne({ 'members.userId': user._id, name: 'BotanIQ Demo' });
  if (!workspace) {
    workspace = await Workspace.create({
      name: 'BotanIQ Demo',
      type: 'personal',
      ownerUserId: user._id,
      members: [{ userId: user._id, role: 'owner', status: 'active', joinedAt: new Date() }],
      aiProcessingConsent: {
        enabled: true,
        consentVersion: 'v1.0',
        acceptedByUserId: user._id,
        acceptedAt: new Date(),
      },
    });
    console.log('Created demo workspace: BotanIQ Demo');
  } else {
    console.log('Reusing existing demo workspace.');
  }

  // ── 3. Create project ────────────────────────────────────────────────────
  const project = await Project.create({
    workspaceId: workspace._id,
    title: SEED_TITLE,
    createdBy: user._id,
    categorySuggestion: 'E-commerce',
    categoryConfidence: 0.94,
    categoryRationale: 'The request explicitly describes a product shop with cart, checkout, and an admin dashboard.',
    categoryStatus: 'confirmed',
    confirmedCategory: 'E-commerce',
    revision: 1,
  });
  console.log(`Created project: ${SEED_TITLE}`);

  // ── 4. Store original request as immutable evidence ──────────────────────
  const evidenceRecord = await EvidenceRecord.create({
    projectId: project._id,
    sourceType: 'original_request',
    text: ORIGINAL_REQUEST,
    fidelity: 'verbatim',
    recordedByUserId: user._id,
  });
  console.log('Created evidence record (immutable).');

  // ── 5. Build requirements with verified offsets ───────────────────────────

  const eid = evidenceRecord._id;

  // Helper to build a trace and verify it
  function trace(quote: string, occurrence: number = 0): { sourceRecordId: mongoose.Types.ObjectId; evidenceQuote: string; startOffset: number; endOffset: number } {
    let searchStart = 0;
    for (let i = 0; i <= occurrence; i++) {
      const idx = ORIGINAL_REQUEST.indexOf(quote, searchStart);
      if (idx === -1) throw new Error(`Quote not found (occurrence ${occurrence}): "${quote}"`);
      if (i === occurrence) {
        const start = idx;
        const end = idx + quote.length;
        assertSlice(ORIGINAL_REQUEST, start, end, quote);
        return { sourceRecordId: eid, evidenceQuote: quote, startOffset: start, endOffset: end };
      }
      searchStart = idx + 1;
    }
    throw new Error('Unreachable');
  }

  type ReqDef = {
    text: string;
    status: 'confirmed' | 'unclear' | 'conflict' | 'missing';
    evidenceTraces: ReturnType<typeof trace>[];
    classificationReason: string;
    requirementType: string;
    aiConfidenceEstimate: number;
    needsReview: boolean;
  };

  const requirementDefs: ReqDef[] = [
    // CONFIRMED
    {
      text: 'Website must have five pages: Home, Shop, About, Blog, and Contact.',
      status: 'confirmed',
      evidenceTraces: [trace('five pages: Home, Shop, About, Blog, and Contact')],
      classificationReason: 'Explicitly listed with page names.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.97,
      needsReview: false,
    },
    {
      text: 'Website must support e-commerce functionality.',
      status: 'confirmed',
      evidenceTraces: [trace('e-commerce website for BotanIQ')],
      classificationReason: 'Explicitly requested as an e-commerce website.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.99,
      needsReview: false,
    },
    {
      text: 'Products must be manageable from an admin dashboard.',
      status: 'confirmed',
      evidenceTraces: [trace('manageable from an admin dashboard')],
      classificationReason: 'Directly stated.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.96,
      needsReview: false,
    },
    {
      text: 'Products must support categories: serums, creams, and oils.',
      status: 'confirmed',
      evidenceTraces: [trace('categories for serums, creams, and oils')],
      classificationReason: 'Three named categories specified.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.95,
      needsReview: false,
    },
    {
      text: 'Customers must be able to create accounts.',
      status: 'confirmed',
      evidenceTraces: [trace('Customers should be able to create accounts')],
      classificationReason: 'Explicitly stated.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.98,
      needsReview: false,
    },
    {
      text: 'Website must support cart and checkout.',
      status: 'confirmed',
      evidenceTraces: [trace('add items to a cart, and check out')],
      classificationReason: 'Cart and checkout explicitly stated.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.97,
      needsReview: false,
    },
    {
      text: 'Payment must be processed through Razorpay.',
      status: 'confirmed',
      evidenceTraces: [trace('check out using Razorpay')],
      classificationReason: 'Payment provider Razorpay explicitly named.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.99,
      needsReview: false,
    },

    // UNCLEAR
    {
      text: 'Website design must feel modern and natural.',
      status: 'unclear',
      evidenceTraces: [trace('modern and natural')],
      classificationReason: '"Modern and natural" is subjective — no specific design direction, style guide, or reference examples provided.',
      requirementType: 'non-functional',
      aiConfidenceEstimate: 0.88,
      needsReview: true,
    },

    // CONFLICT — two deadlines
    {
      text: 'Website must launch by 15 January.',
      status: 'conflict',
      evidenceTraces: [trace('launch by 15 January')],
      classificationReason: 'This deadline conflicts with a separate statement specifying 20 January as the launch date.',
      requirementType: 'constraint',
      aiConfidenceEstimate: 0.95,
      needsReview: true,
    },
    {
      text: 'Website must launch by 20 January.',
      status: 'conflict',
      evidenceTraces: [trace('launch date is 20 January')],
      classificationReason: 'This deadline conflicts with a separate statement specifying 15 January as the launch date.',
      requirementType: 'constraint',
      aiConfidenceEstimate: 0.95,
      needsReview: true,
    },

    // MISSING — no fabricated quotes
    {
      text: 'Shipping provider is not specified.',
      status: 'missing',
      evidenceTraces: [],
      classificationReason: 'Request explicitly notes that the shipping provider has not been decided. This is a required e-commerce decision.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.9,
      needsReview: true,
    },
    {
      text: 'Returns and refund policy is not specified.',
      status: 'missing',
      evidenceTraces: [],
      classificationReason: 'No refund or returns policy is mentioned. This is a standard e-commerce decision area.',
      requirementType: 'functional',
      aiConfidenceEstimate: 0.85,
      needsReview: false,
    },
    {
      text: 'Hosting provider is not specified.',
      status: 'missing',
      evidenceTraces: [],
      classificationReason: 'No hosting or deployment target is mentioned.',
      requirementType: 'constraint',
      aiConfidenceEstimate: 0.8,
      needsReview: false,
    },
  ];

  // ── 6. Create analysis version ────────────────────────────────────────────
  const analysisVersion = await AnalysisVersion.create({
    projectId: project._id,
    versionNumber: 1,
    evidenceRecordIds: [evidenceRecord._id],
    categoryUsed: 'E-commerce',
    categoryConfirmedBy: user._id,
    requirementIds: [],
    conflictGroupIds: [],
    clarificationQuestionIds: [],
    providerId: 'seed-script',
    modelId: 'seed-v1',
    schemaVersion: 'v1.0',
    validationStatus: 'valid',
    createdBy: user._id,
  });

  // ── 7. Save requirements ──────────────────────────────────────────────────
  const savedRequirements = await Promise.all(
    requirementDefs.map((def) =>
      Requirement.create({
        projectId: project._id,
        analysisVersionId: analysisVersion._id,
        logicalRequirementId: new mongoose.Types.ObjectId().toString(),
        versionNumber: 1,
        text: def.text,
        requirementType: def.requirementType,
        status: def.status,
        evidenceTraces: def.evidenceTraces,
        classificationReason: def.classificationReason,
        aiConfidenceEstimate: def.aiConfidenceEstimate,
        needsReview: def.needsReview,
        lifecycleState: 'active',
        createdFrom: 'request',
        createdBy: user._id,
      })
    )
  );
  console.log(`Created ${savedRequirements.length} requirements.`);

  // ── 8. Create conflict group for the two deadlines ────────────────────────
  const conflictReq1 = savedRequirements.find((r) => r.text.includes('15 January'));
  const conflictReq2 = savedRequirements.find((r) => r.text.includes('20 January'));

  if (!conflictReq1 || !conflictReq2) throw new Error('Could not find conflict requirements');

  const conflictGroup = await ConflictGroup.create({
    projectId: project._id,
    analysisVersionId: analysisVersion._id,
    memberRequirementIds: [conflictReq1._id, conflictReq2._id],
    explanation:
      'Two different launch dates have been stated: 15 January (from the main request) and 20 January (from the marketing team confirmation). These cannot both be correct. Human resolution required.',
    clarificationQuestionIds: [],
    resolutionStatus: 'unresolved',
  });
  console.log('Created conflict group: launch date contradiction.');

  // ── 9. Clarification questions ────────────────────────────────────────────
  const shippingReq = savedRequirements.find((r) => r.text.includes('Shipping provider'));
  const designReq = savedRequirements.find((r) => r.text.includes('modern and natural'));

  const questions = await ClarificationQuestion.insertMany([
    {
      projectId: project._id,
      questionText: 'Which launch date is correct — 15 January or 20 January?',
      linkedRequirementIds: [conflictReq1._id, conflictReq2._id],
      conflictGroupId: conflictGroup._id,
      priority: 'blocker',
      priorityReason: 'The conflicting dates prevent meaningful timeline planning or any estimation of delivery scope.',
      status: 'open',
    },
    {
      projectId: project._id,
      questionText: 'Which shipping provider(s) will be used? (e.g. Delhivery, Shiprocket, Bluedart)',
      linkedRequirementIds: shippingReq ? [shippingReq._id] : [],
      priority: 'important',
      priorityReason: 'Shipping provider determines integration complexity and must be decided before checkout development begins.',
      status: 'open',
    },
    {
      projectId: project._id,
      questionText: 'Can you provide visual references or a mood board for the "modern and natural" design direction?',
      linkedRequirementIds: designReq ? [designReq._id] : [],
      priority: 'important',
      priorityReason: 'Without concrete design references, the design direction is too vague to execute consistently.',
      status: 'open',
    },
    {
      projectId: project._id,
      questionText: 'What is the returns and refund policy?',
      linkedRequirementIds: [],
      priority: 'important',
      priorityReason: 'Refund policy affects checkout flow, customer account features, and legal compliance.',
      status: 'open',
    },
    {
      projectId: project._id,
      questionText: 'Who will own the domain and manage hosting? Which hosting platform is preferred?',
      linkedRequirementIds: [],
      priority: 'optional',
      priorityReason: 'Hosting decisions affect deployment pipeline but can be decided after core development.',
      status: 'open',
    },
  ]);
  console.log(`Created ${questions.length} clarification questions.`);

  // ── 10. Update analysis version with final IDs ────────────────────────────
  await AnalysisVersion.findByIdAndUpdate(analysisVersion._id, {
    requirementIds: savedRequirements.map((r) => r._id),
    conflictGroupIds: [conflictGroup._id],
    clarificationQuestionIds: questions.map((q) => q._id),
  });

  // ── 11. Update project with current analysis version ─────────────────────
  await Project.findByIdAndUpdate(project._id, {
    currentAnalysisVersionId: analysisVersion._id,
    revision: 1,
  });

  await AuditEvent.create({
    workspaceId: workspace._id,
    projectId: project._id,
    actorUserId: user._id,
    eventType: 'analysis.completed',
    targetType: 'analysis_version',
    targetId: analysisVersion._id,
    changeMetadata: {
      versionNumber: 1,
      requirementCount: savedRequirements.length,
      conflictCount: 1,
      questionCount: questions.length,
      providerId: 'seed-script',
      seeded: true,
    },
  });

  console.log('\n✓ Seed complete!');
  console.log(`  Demo user:      ${demoEmail} / demo1234!`);
  console.log(`  Workspace:      ${workspace.name}`);
  console.log(`  Project:        ${SEED_TITLE}`);
  console.log(`  Requirements:   ${savedRequirements.length}`);
  console.log(`  Conflicts:      1 (launch date contradiction)`);
  console.log(`  Questions:      ${questions.length}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
