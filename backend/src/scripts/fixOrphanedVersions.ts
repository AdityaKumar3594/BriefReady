/**
 * One-time cleanup: mark orphaned analysis versions (created by interrupted AI
 * analysis where requirements were never saved) as 'rejected' so INV-08 passes.
 *
 * Run with: npx tsx --env-file=.env src/scripts/fixOrphanedVersions.ts
 */
import { connectDatabase } from '../config/database.js';
import { AnalysisVersion } from '../models/AnalysisVersion.js';
import { Project } from '../models/Project.js';
import mongoose from 'mongoose';

async function run() {
  await connectDatabase();

  // Find valid versions with zero requirements that are NOT from the seed script
  const orphans = await AnalysisVersion.find({
    validationStatus: 'valid',
    providerId: { $ne: 'seed-script' },
    requirementIds: { $size: 0 },
  });

  console.log(`Found ${orphans.length} orphaned valid analysis version(s).`);

  for (const v of orphans) {
    console.log(`  Orphan: ${v._id} | provider: ${v.providerId} | project: ${v.projectId}`);

    // Mark as rejected (interrupted/incomplete)
    await AnalysisVersion.findByIdAndUpdate(v._id, { validationStatus: 'rejected' });

    // If this was set as the current version on the project, clear it
    await Project.updateOne(
      { _id: v.projectId, currentAnalysisVersionId: v._id },
      { $unset: { currentAnalysisVersionId: 1 } }
    );

    console.log(`  → Marked as rejected and cleared from project.`);
  }

  console.log('Done.');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
