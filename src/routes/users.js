import { Router } from 'express';
import Joi from 'joi';
import bcrypt from 'bcrypt';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize } from '../middleware/auth.js';

const publicUser = ({ password, ...user }) => user;

export function createUsersRouter(prisma) {
  const router = Router();
  const createSchema = Joi.object({ email: Joi.string().email().required(), name: Joi.string().min(2).required(), password: Joi.string().min(6).required(), role: Joi.string().valid('USER', 'MODERATOR', 'ADMIN').default('USER') });
  const updateSchema = Joi.object({ email: Joi.string().email(), name: Joi.string().min(2), password: Joi.string().min(6), role: Joi.string().valid('USER', 'MODERATOR', 'ADMIN') }).min(1);
  router.get('/', authenticate, authorize('MODERATOR', 'ADMIN'), async (req, res, next) => { try {
    const page = Number(req.query.page || 1), limit = Number(req.query.limit || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ error: 'Некорректная пагинация' });
    const [data, total] = await prisma.$transaction([prisma.user.findMany({ skip: (page - 1) * limit, take: limit, orderBy: { id: 'asc' } }), prisma.user.count()]);
    res.json({ data: data.map(publicUser), meta: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (e) { next(e); } });
  router.get('/:id', authenticate, authorize('MODERATOR', 'ADMIN'), async (req, res, next) => { try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' });
    const user = await prisma.user.findUnique({ where: { id }, include: { posts: { orderBy: { createdAt: 'desc' } } } });
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' }); res.json(publicUser(user));
  } catch (e) { next(e); } });
  router.post('/', authenticate, authorize('ADMIN'), validate(createSchema), async (req, res, next) => { try { const password = await bcrypt.hash(req.body.password, 12); const user = await prisma.user.create({ data: { ...req.body, password } }); res.status(201).json(publicUser(user)); } catch (e) { next(e); } });
  router.patch('/:id', authenticate, authorize('ADMIN'), validate(updateSchema), async (req, res, next) => { try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' });
    const data = { ...req.body };
    if (data.password) data.password = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.update({ where: { id }, data }); res.json(publicUser(user));
  } catch (e) { if (e.code === 'P2025') return res.status(404).json({ error: 'Пользователь не найден' }); next(e); } });
  router.delete('/:id', authenticate, authorize('ADMIN'), async (req, res, next) => { try { const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' }); await prisma.user.delete({ where: { id } }); res.status(204).end(); } catch (e) { if (e.code === 'P2025') return res.status(404).json({ error: 'Пользователь не найден' }); next(e); } });
  return router;
}
