/**
 * Integration test bootstrap.
 *
 * Creates a real Express application (identical config to production) and
 * connects to a separate test database (briefready_test) so integration tests
 * never touch development data.
 *
 * Usage:
 *   const { app, db } = await createTestApp();
 *   // ... tests ...
 *   await db.dropDatabase();
 *   await db.close();
 */

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import authRoutes from '../../routes/auth.js';
import workspaceRoutes from '../../routes/workspaces.js';
import projectRoutes from '../../routes/projects.js';
import phase3Routes from '../../routes/phase3.js';

// Use a separate DB for tests
const TEST_DB = process.env.MONGODB_URI_TEST
  || (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/briefready_dev').replace(
      /\/[^/]+$/, '/briefready_test'
    );

export function buildApp() {
  const app = express();
  app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', workspaceRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/projects', phase3Routes);
  return app;
}

export async function connectTestDb(): Promise<mongoose.Connection> {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(TEST_DB);
  }
  return mongoose.connection;
}

export async function disconnectTestDb(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
