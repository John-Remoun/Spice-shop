import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { UserRole } from '../types/enums';
import { getSettings, updateSettings } from '../controllers/setting.controller';

const router = Router();

router.use(requireAuth);

router.get('/', getSettings);
router.put('/', requireRole(UserRole.SUPER_ADMIN), updateSettings);

export default router;
