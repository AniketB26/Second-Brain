import { Router } from 'express';
import {
  processQuery,
  listConversations,
  getConversation,
  deleteConversation,
} from '../controllers/queryController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// All query routes require authentication
router.use(authenticate);

// Process a query
router.post('/', processQuery);

// Conversation management
router.get('/conversations', listConversations);
router.get('/conversations/:id', getConversation);
router.delete('/conversations/:id', deleteConversation);

export default router;
