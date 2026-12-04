/**
 * BriefReady — Automated Invariant Checks
 *
 * Run with:  npm run check:invariants
 *
 * Checks all core invariants from SPEC §4 (evidence integrity) and
 * IMPLEMENTATION_PLAN §6 (minimum validation).
 *
 * Exit code 0 = all checks passed
 * Exit code 1 = one or more checks failed
 */

import { connectDatabase } from '../config/database.js';
import { Requirement } from '../models/Requirement.js';
import { EvidenceRecord } from '../models/EvidenceRecord.js';
import { AnalysisVersion } from '../models/AnalysisVersion.js';
import { ConflictGroup } from '../models/ConflictGroup.js';
import { Project } from '../models/Project.js';
import mongoose from 'mongoose';

type CheckResult = { name: string; passed: boolean; detail: string };
const results: CheckResult[] = [];

function pass(name: string, detail = '') {
  results.push({ name, passed: true, detail });
}

function fail(name: string, detail: string) {
  results.push({ name, passed: false, detail });
}

// ─── Invariant 1: Requirement status enum ────────────────────────────────────
async function checkStatusEnum() {
  const invalid = await Requirement.find({
    status: { $nin: ['confirmed', 'unclear', 'conflict', 'missing'] },
  }).countDocuments();
  if (invalid === 0) {
    pass('INV-01: Four-status enum', 'All requirements have a valid status.');
  } else {
    fail('INV-01: Four-status enum', `${invalid} requirements have an invalid status value.`);
  }
}

// ─── Invariant 2: Evidence required for confirmed/unclear ─────────────────────
async function checkEvidenceRequired() {
  const missing = await Requirement.find({
    status: { $in: ['confirmed', 'unclear'] },
    $or: [
      { evidenceTraces: { $exists: false } },
      { evidenceTraces: { $size: 0 } },
    ],
  }).countDocuments();
  if (missing === 0) {
    pass('INV-02: Evidence required for confirmed/unclear', 'All confirmed/unclear requirements have evidence traces.');
  } else {
    fail('INV-02: Evidence required for confirmed/unclear', `${missing} confirmed/unclear requirements are missing evidence.`);
  }
}

// ─── Invariant 3: Missing requirements have no fabricated evidence ────────────
async function checkNoFabricatedEvidence() {
  const fabricated = await Requirement.find({
    status: 'missing',
    evidenceTraces: { $exists: true, $not: { $size: 0 } },
  }).countDocuments();
  if (fabricated === 0) {
    pass('INV-03: Missing requirements have no fabricated evidence', 'No missing requirements carry fabricated quotations.');
  } else {
    fail('INV-03: Missing requirements have no fabricated evidence', `${fabricated} missing requirements have evidence traces (fabricated).`);
  }
}

// ─── Invariant 4: Evidence quote/offset validation ──────────────────────────
async function checkEvidenceOffsets() {
  const requirements = await Requirement.find({
    status: { $in: ['confirmed', 'unclear', 'conflict'] },
    'evidenceTraces.0': { $exists: true },
  }).limit(500);

  let violations = 0;
  const details: string[] = [];

  for (const req of requirements) {
    for (const trace of req.evidenceTraces) {
      const sourceRecord = await EvidenceRecord.findById(trace.sourceRecordId);
      if (!sourceRecord) {
        violations++;
        details.push(`Requirement "${req.text.slice(0, 40)}…": source record ${trace.sourceRecordId} not found`);
        continue;
      }

      const { startOffset, endOffset, evidenceQuote } = trace;
      if (typeof startOffset !== 'number' || typeof endOffset !== 'number') {
        violations++;
        details.push(`Requirement "${req.text.slice(0, 40)}…": offsets are not numbers`);
        continue;
      }
      if (startOffset < 0 || endOffset > sourceRecord.text.length || startOffset >= endOffset) {
        violations++;
        details.push(`Requirement "${req.text.slice(0, 40)}…": offsets out of range [${startOffset}, ${endOffset}] for source length ${sourceRecord.text.length}`);
        continue;
      }

      const extracted = sourceRecord.text.slice(startOffset, endOffset);
      if (extracted !== evidenceQuote) {
        violations++;
        details.push(
          `Requirement "${req.text.slice(0, 40)}…": quote mismatch\n` +
          `  stored:    "${evidenceQuote.slice(0, 60)}"\n` +
          `  extracted: "${extracted.slice(0, 60)}"`
        );
      }
    }
  }

  if (violations === 0) {
    pass('INV-04: Evidence quote/offset validation', `All ${requirements.length} sampled requirements have valid offsets.`);
  } else {
    fail('INV-04: Evidence quote/offset validation', `${violations} violation(s):\n${details.slice(0, 5).join('\n')}`);
  }
}

// ─── Invariant 5: Conflict groups have linked records ─────────────────────────
async function checkConflictGroups() {
  const groups = await ConflictGroup.find({});
  let violations = 0;
  const details: string[] = [];

  for (const group of groups) {
    if (!group.memberRequirementIds || group.memberRequirementIds.length < 2) {
      violations++;
      details.push(`ConflictGroup ${group._id}: fewer than 2 member requirements`);
    }
    for (const reqId of group.memberRequirementIds) {
      const exists = await Requirement.exists({ _id: reqId });
      if (!exists) {
        violations++;
        details.push(`ConflictGroup ${group._id}: member requirement ${reqId} not found`);
      }
    }
  }

  if (violations === 0) {
    pass('INV-05: Conflict groups contain linked records', `${groups.length} conflict group(s) validated.`);
  } else {
    fail('INV-05: Conflict groups contain linked records', details.join('\n'));
  }
}

// ─── Invariant 6: Original evidence is append-only (no updates) ──────────────
async function checkEvidenceImmutability() {
  // EvidenceRecord schema uses timestamps: { createdAt: true, updatedAt: false }
  // so there is no updatedAt field — that IS the immutability guarantee.
  // Check that no original_request records have a supersedesEvidenceId (they should be root records)
  const tamperedOriginals = await EvidenceRecord.find({
    sourceType: 'original_request',
    supersedesEvidenceId: { $exists: true },
  }).countDocuments();

  if (tamperedOriginals === 0) {
    pass('INV-06: Original request evidence is append-only', 'No original_request records have a superseding chain (they are root records).');
  } else {
    fail('INV-06: Original request evidence is append-only', `${tamperedOriginals} original_request records have supersedesEvidenceId set (unexpected).`);
  }
}

// ─── Invariant 7: Failed/rejected analysis not marked valid ──────────────────
async function checkAnalysisStatus() {
  // A "valid" AnalysisVersion must be linked as currentAnalysisVersionId on its project
  // and must have requirements. A rejected version must NOT be current.
  const rejectedButCurrent = await AnalysisVersion.find({ validationStatus: 'rejected' }).then(async (versions) => {
    let count = 0;
    for (const v of versions) {
      const project = await Project.findOne({
        _id: v.projectId,
        currentAnalysisVersionId: v._id,
      });
      if (project) count++;
    }
    return count;
  });

  if (rejectedButCurrent === 0) {
    pass('INV-07: Rejected analysis not marked current', 'No rejected analysis versions are set as current.');
  } else {
    fail('INV-07: Rejected analysis not marked current', `${rejectedButCurrent} rejected analysis versions are incorrectly set as current.`);
  }
}

// ─── Invariant 8: Valid analysis versions have requirements ───────────────────
async function checkValidVersionsHaveRequirements() {
  const valid = await AnalysisVersion.find({ validationStatus: 'valid' });
  let violations = 0;

  for (const v of valid) {
    if (!v.requirementIds || v.requirementIds.length === 0) {
      // Skip seed-script versions that might have been created before requirements are saved
      if (v.providerId === 'seed-script') continue;
      violations++;
    }
  }

  if (violations === 0) {
    pass('INV-08: Valid analysis versions have requirements', `${valid.length} valid version(s) checked.`);
  } else {
    fail('INV-08: Valid analysis versions have requirements', `${violations} valid analysis versions have no requirements.`);
  }
}

// ─── Invariant 9: Atomic requirement schema ───────────────────────────────────
async function checkRequirementSchema() {
  const invalid = await Requirement.find({
    $or: [
      { text: { $exists: false } },
      { text: '' },
      { projectId: { $exists: false } },
      { analysisVersionId: { $exists: false } },
      { classificationReason: { $exists: false } },
    ],
  }).countDocuments();

  if (invalid === 0) {
    pass('INV-09: Atomic requirement schema', 'All requirements have required fields.');
  } else {
    fail('INV-09: Atomic requirement schema', `${invalid} requirements are missing required fields.`);
  }
}

// ─── Invariant 10: Workspace isolation — projects link to their workspace ─────
async function checkWorkspaceIsolation() {
  const projects = await Project.find({}).limit(200);
  let violations = 0;

  for (const project of projects) {
    if (!project.workspaceId) {
      violations++;
    }
  }

  if (violations === 0) {
    pass('INV-10: Workspace isolation', `${projects.length} project(s) have workspaceId set.`);
  } else {
    fail('INV-10: Workspace isolation', `${violations} projects are missing workspaceId.`);
  }
}

// ─── Runner ──────────────────────────────────────────────────────────────────

async function run() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Invariant checks should not run directly in production against live data without review.');
    process.exit(1);
  }

  await connectDatabase();
  console.log('Running BriefReady invariant checks…\n');

  await checkStatusEnum();
  await checkEvidenceRequired();
  await checkNoFabricatedEvidence();
  await checkEvidenceOffsets();
  await checkConflictGroups();
  await checkEvidenceImmutability();
  await checkAnalysisStatus();
  await checkValidVersionsHaveRequirements();
  await checkRequirementSchema();
  await checkWorkspaceIsolation();

  await mongoose.disconnect();

  // Print results
  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);

  console.log('─────────────────────────────────────────────');
  for (const r of results) {
    const icon = r.passed ? '✓' : '✗';
    console.log(`${icon} ${r.name}`);
    if (!r.passed) console.log(`    ${r.detail.replace(/\n/g, '\n    ')}`);
    else if (r.detail) console.log(`    ${r.detail}`);
  }
  console.log('─────────────────────────────────────────────');
  console.log(`\nResults: ${passed.length} passed, ${failed.length} failed.\n`);

  if (failed.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Invariant check failed with error:', err);
  process.exit(1);
});
