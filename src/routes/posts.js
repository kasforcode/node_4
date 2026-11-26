import { Router } from 'express';
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize } from '../middleware/auth.js';

export function createPostsRouter(prisma) {
  const router = Router();
  const postFields = { title: Joi.string().min(1).required(), content: Joi.string().allow('').optional(), published: Joi.boolean().default(false), tags: Joi.array().items(Joi.string().min(1)).default([]) };
  const createSchema = Joi.object(postFields);
  const updateSchema = Joi.object({ title: Joi.string().min(1), content: Joi.string().allow(''), published: Joi.boolean(), tags: Joi.array().items(Joi.string().min(1)) }).min(1);
  const include = { author: true, tags: true };
  async function requireOwnerOrPrivileged(req, res, next) {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' });
      const post = await prisma.post.findUnique({ where: { id }, select: { authorId: true } });
      if (!post) return res.status(404).json({ error: 'Пост не найден' });
      if (req.user.role === 'USER' && post.authorId !== req.user.id) return res.status(403).json({ error: 'Недостаточно прав' });
      next();
    } catch (error) { next(error); }
  }
  router.get('/', authenticate, authorize('USER', 'MODERATOR', 'ADMIN'), async (req, res, next) => { try {
    const page = Number(req.query.page || 1), limit = Number(req.query.limit || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ error: 'Некорректная пагинация' });
    const where = {};
    if (req.query.search) where.title = { contains: req.query.search, mode: 'insensitive' };
    if (req.query.published !== undefined) {
      if (!['true', 'false'].includes(req.query.published)) return res.status(400).json({ error: 'Некорректное значение published' });
      where.published = req.query.published === 'true';
    }
    if (req.query.authorId !== undefined) {
      const authorId = Number(req.query.authorId);
      if (!Number.isInteger(authorId) || authorId < 1) return res.status(400).json({ error: 'Некорректный authorId' });
      where.authorId = authorId;
    }
    if (req.query.tag) where.tags = { some: { name: req.query.tag } };
    const [data, total] = await prisma.$transaction([prisma.post.findMany({ where, include, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }), prisma.post.count({ where })]);
    res.json({ data, meta: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (e) { next(e); } });
  router.get('/:id', authenticate, authorize('USER', 'MODERATOR', 'ADMIN'), async (req, res, next) => { try { const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Некорректный идентификатор' }); const post = await prisma.post.findUnique({ where: { id }, include }); if (!post) return res.status(404).json({ error: 'Пост не найден' }); res.json(post); } catch (e) { next(e); } });
  router.post('/', authenticate, authorize('USER', 'MODERATOR', 'ADMIN'), validate(createSchema), async (req, res, next) => { try {
    const { tags, ...data } = req.body;
    const uniqueTags = [...new Set(tags)];
    const post = await prisma.post.create({ data: { ...data, authorId: req.user.id, tags: { connectOrCreate: uniqueTags.map((name) => ({ where: { name }, create: { name } })) } }, include });
    res.status(201).json(post);
  } catch (e) { next(e); } });
  router.patch('/:id', authenticate, authorize('USER', 'MODERATOR', 'ADMIN'), requireOwnerOrPrivileged, validate(updateSchema), async (req, res, next) => { try { const id = Number(req.params.id); const { tags, ...data } = req.body; const uniqueTags = tags && [...new Set(tags)]; const post = await prisma.post.update({ where: { id }, data: { ...data, ...(uniqueTags && { tags: { set: [], connectOrCreate: uniqueTags.map((name) => ({ where: { name }, create: { name } })) } }) }, include }); res.json(post); } catch (e) { next(e); } });
  router.delete('/:id', authenticate, authorize('USER', 'MODERATOR', 'ADMIN'), requireOwnerOrPrivileged, async (req, res, next) => { try { await prisma.post.delete({ where: { id: Number(req.params.id) } }); res.status(204).end(); } catch (e) { next(e); } });
  return router;
}
