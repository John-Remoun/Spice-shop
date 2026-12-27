import { Router } from 'express';
import { register, login, refresh, logout, me, forgotPassword, verifyOtpAndResetPassword } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { registerSchema, loginSchema } from '../validators/auth.validators';

const router = Router();

router.post('/register', validate(registerSchema), register);
const MIN15 = 15 * 60 * 1000;

router.post('/login', rateLimit(10, MIN15), validate(loginSchema), login);
router.post('/forgot-password', rateLimit(5, MIN15), forgotPassword);
// 5 guesses per 15 min per account: a 6-digit OTP can't be brute-forced inside its validity window.
router.post('/reset-password-otp', rateLimit(5, MIN15, (req) => String(req.body?.email ?? '').toLowerCase()), verifyOtpAndResetPassword);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

export default router;
