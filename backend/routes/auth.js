import { Router } from 'express';
import passport from 'passport';
import {
  register,
  login,
  googleCallback,
  googleTokenLogin,
  getMe,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Local auth
router.post('/register', register);
router.post('/login', login);

// Google OAuth - redirect flow
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
  })
);

router.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${process.env.FRONTEND_URL}/login?error=auth_failed`,
  }),
  googleCallback
);

// Google OAuth - token flow (from frontend popup)
router.post('/google/token', googleTokenLogin);

// Protected routes
router.get('/me', authenticate, getMe);

export default router;
