import { Router } from 'express';
import { requireAuth, requireRole, validate } from '@/shared/middleware';
import { singleProofUpload }    from '@/shared/upload';
import {
  editCredentialSchema,
  verifyCredentialSchema,
} from './credential.schema';
import * as ctrl from './credential.controller';

export const credentialsRouter = Router();

// ── IMPORTANT: specific paths BEFORE /:id to avoid route collision ─────────────

const ALL_ROLES = ['student', 'faculty', 'dept_head', 'admin'] as const;

// GET /api/v1/credentials/me — own credentials (newest first)
credentialsRouter.get(
  '/me',
  requireAuth,
  requireRole([...ALL_ROLES]),
  ctrl.getMyCredentials,
);

// GET /api/v1/credentials/pending — faculty dept queue (oldest first)
credentialsRouter.get(
  '/pending',
  requireAuth,
  requireRole(['faculty', 'dept_head', 'admin']),
  ctrl.getPendingQueue,
);

// GET /api/v1/credentials/approvals — certificates approved by this faculty
credentialsRouter.get(
  '/approvals',
  requireAuth,
  requireRole(['faculty', 'dept_head', 'admin']),
  ctrl.getMyApprovals,
);

// POST /api/v1/credentials/extract — AI + QR auto-fill from certificate file
credentialsRouter.post(
  '/extract',
  requireAuth,
  requireRole([...ALL_ROLES]),
  singleProofUpload,
  ctrl.extractCredential,
);

// POST /api/v1/credentials — upload credential (multipart/form-data)
// multer runs BEFORE validate so req.file is populated before Zod sees req.body
credentialsRouter.post(
  '/',
  requireAuth,
  requireRole([...ALL_ROLES]),
  singleProofUpload,    // multer parses multipart; writes file to disk
  ctrl.createCredential,
);

// PATCH /api/v1/credentials/:id — edit pending (owner)
credentialsRouter.patch(
  '/:id',
  requireAuth,
  requireRole([...ALL_ROLES]),
  singleProofUpload,
  validate(editCredentialSchema),
  ctrl.editCredential,
);

// PATCH /api/v1/credentials/:id/verify — approve / reject (faculty+)
credentialsRouter.patch(
  '/:id/verify',
  requireAuth,
  requireRole(['faculty', 'dept_head', 'admin']),
  validate(verifyCredentialSchema),
  ctrl.verifyCredential,
);
