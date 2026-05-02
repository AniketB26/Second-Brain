import { Router } from 'express';
import {
  uploadDocuments,
  listDocuments,
  getDocument,
  deleteDocument,
} from '../controllers/documentController.js';
import { authenticate } from '../middleware/auth.js';
import upload from '../middleware/upload.js';

const router = Router();

// All document routes require authentication
router.use(authenticate);

// Upload documents (max 5 files)
router.post('/upload', upload.array('files', 5), uploadDocuments);

// List all documents
router.get('/', listDocuments);

// Get single document
router.get('/:id', getDocument);

// Delete document
router.delete('/:id', deleteDocument);

export default router;
