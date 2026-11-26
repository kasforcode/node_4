import { config } from '../config/index.js';
export function errorHandler(error, _req, res, _next) {
  if (error.code === 'P2002') return res.status(409).json({ error: 'Запись с таким уникальным полем уже существует' });
  if (error.code === 'P2003') return res.status(400).json({ error: 'Связанная запись не найдена' });
  if (config.nodeEnv !== 'production') console.error(error);
  res.status(500).json(config.nodeEnv === 'production' ? { error: 'Внутренняя ошибка сервера' } : { error: 'Внутренняя ошибка сервера', stack: error.stack });
}
