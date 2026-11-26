import { Router } from 'express';
import bcrypt from 'bcrypt';
import Joi from 'joi';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { createAccessToken, createRefreshToken, verifyRefreshToken } from '../utils/jwt.js';

const registerSchema = Joi.object({ email: Joi.string().email().required(), name: Joi.string().min(2).required(), password: Joi.string().min(6).required() });
const loginSchema = Joi.object({ email: Joi.string().email().required(), password: Joi.string().required() });
const refreshOptions = { httpOnly: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000 };
const publicUser = ({ password, ...user }) => user;

export function createAuthRouter(prisma) {
  const router = Router();
  router.post('/register', validate(registerSchema), async (req, res, next) => { try {
    const password = await bcrypt.hash(req.body.password, 12);
    const user = await prisma.user.create({ data: { email: req.body.email, name: req.body.name, password } });
    res.status(201).json(publicUser(user));
  } catch (error) { next(error); } });
  router.post('/login', validate(loginSchema), async (req, res, next) => { try {
    const user = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (!user || !(await bcrypt.compare(req.body.password, user.password))) return res.status(401).json({ error: 'Неверный email или пароль' });
    const accessToken = createAccessToken(user);
    res.cookie('refreshToken', createRefreshToken(user), refreshOptions).json({ accessToken });
  } catch (error) { next(error); } });
  router.post('/refresh', (req, res) => { try {
    const payload = verifyRefreshToken(req.cookies.refreshToken);
    res.json({ accessToken: createAccessToken(payload) });
  } catch { res.status(401).json({ error: 'Недействительный refresh token' }); } });
  router.post('/logout', (_req, res) => res.clearCookie('refreshToken', { httpOnly: true, sameSite: 'strict' }).status(204).end());
  router.get('/me', authenticate, async (req, res, next) => { try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json(publicUser(user));
  } catch (error) { next(error); } });
  return router;
}
