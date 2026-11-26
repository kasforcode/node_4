import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { createUsersRouter } from './routes/users.js';
import { createPostsRouter } from './routes/posts.js';
import { createAuthRouter } from './routes/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(prisma) {
  const app = express();
  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());
  app.use('/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
  app.use('/auth', createAuthRouter(prisma));
  app.use('/api/users', createUsersRouter(prisma));
  app.use('/api/posts', createPostsRouter(prisma));
  app.use('/admin', createAdminRouter(prisma));
  app.use((_req, res) => res.status(404).json({ error: 'Маршрут не найден' }));
  app.use(errorHandler);
  return app;
}
