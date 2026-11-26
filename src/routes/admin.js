import { Router } from 'express';
import Joi from 'joi';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const roleSchema = Joi.object({ role: Joi.string().valid('USER', 'MODERATOR', 'ADMIN').required() });

export function createAdminRouter(prisma) {
  const router = Router();
  router.patch('/users/:id/role', authenticate, authorize('ADMIN'), validate(roleSchema), async (req, res, next) => { try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' });
    const user = await prisma.user.update({ where: { id }, data: { role: req.body.role } });
    const { password, ...publicUser } = user;
    res.json(publicUser);
  } catch (error) { if (error.code === 'P2025') return res.status(404).json({ error: 'Пользователь не найден' }); next(error); } });
  return router;
}
