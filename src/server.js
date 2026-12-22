import { createApp } from './app.js';
import { PrismaClient } from '@prisma/client';
import { config } from './config/index.js';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { verifyAccessToken } from './utils/jwt.js';

const httpServer = createServer(createApp(new PrismaClient()));
const io = new Server(httpServer, { cors: { origin: true, credentials: true } });
const onlineUsers = new Map();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.replace(/^Bearer\s+/, '');
  if (!token) return next(new Error('Требуется аутентификация'));
  try {
    socket.user = verifyAccessToken(token);
    next();
  } catch { next(new Error('Недействительный токен')); }
});

io.on('connection', (socket) => {
  const userId = String(socket.user.id);
  onlineUsers.set(userId, socket.user);
  socket.emit('user:online', Array.from(onlineUsers.values()));
  socket.broadcast.emit('user:online', socket.user);

  socket.on('message:send', (message) => io.emit('message:new', { ...message, userId: socket.user.id }));
  socket.on('room:join', (room) => socket.join(room));
  socket.on('room:leave', (room) => socket.leave(room));
  socket.on('room:message', ({ room, message }) => io.to(room).emit('message:new', { message, room, userId: socket.user.id }));
  socket.on('disconnect', () => {
    onlineUsers.delete(userId);
    socket.broadcast.emit('user:offline', socket.user);
  });
});

httpServer.listen(config.port, () => console.log(`API запущен: http://localhost:${config.port}`));
