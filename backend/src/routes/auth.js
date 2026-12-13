/**
 * Auth routes
 *
 * POST /register → authController.register
 * POST /login    → authController.login
 *
 * Requirements: 1.1–1.5, 2.1–2.4
 */

import { Router } from 'express';
import * as authController from '../controllers/authController.js';

const router = Router();

router.post('/register', authController.register);
router.post('/login', authController.login);

export default router;
