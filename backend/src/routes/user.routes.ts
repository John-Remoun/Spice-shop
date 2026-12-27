import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { UserRole } from '../types/enums';
import { listUsers, createUser, updateProfile, deleteUser } from '../controllers/user.controller';

const router = Router();

router.use(requireAuth);

const admin = requireRole(UserRole.SUPER_ADMIN);

router.get('/', admin, listUsers);
router.post('/', admin, createUser);
router.put('/profile', updateProfile);
router.delete('/:id', admin, deleteUser);

export default router;
