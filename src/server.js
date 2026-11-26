import { createApp } from './app.js';
import { PrismaClient } from '@prisma/client';
import { config } from './config/index.js';

createApp(new PrismaClient()).listen(config.port, () => console.log(`API запущен: http://localhost:${config.port}`));
