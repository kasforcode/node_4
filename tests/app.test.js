import request from 'supertest';
import { expect, test } from '@jest/globals';
import { createApp } from '../src/app.js';
import { createAccessToken, verifyAccessToken } from '../src/utils/jwt.js';

function createFakePrisma() {
  const users = [];
  const posts = [];
  let nextUserId = 1;
  let nextPostId = 1;
  return {
    user: {
      create: async ({ data }) => {
        if (users.some((user) => user.email === data.email)) { const error = new Error('duplicate'); error.code = 'P2002'; throw error; }
        const user = { id: nextUserId++, createdAt: new Date(), role: 'USER', ...data };
        users.push(user);
        return user;
      },
      findUnique: async ({ where }) => users.find((user) => where.id ? user.id === where.id : user.email === where.email) || null,
      update: async ({ where, data }) => {
        const user = users.find((item) => item.id === where.id);
        if (!user) { const error = new Error('missing'); error.code = 'P2025'; throw error; }
        Object.assign(user, data);
        return user;
      },
      findMany: async () => users,
      count: async () => users.length,
    },
    post: {
      create: async ({ data }) => {
        const post = { id: nextPostId++, createdAt: new Date(), published: false, content: null, authorId: data.authorId, title: data.title, tags: [], author: users.find((user) => user.id === data.authorId) };
        posts.push(post);
        return post;
      },
      findUnique: async ({ where }) => posts.find((post) => post.id === where.id) || null,
      delete: async ({ where }) => {
        const index = posts.findIndex((post) => post.id === where.id);
        if (index === -1) { const error = new Error('missing'); error.code = 'P2025'; throw error; }
        return posts.splice(index, 1)[0];
      },
      findMany: async () => posts,
      count: async () => posts.length,
    },
    $transaction: async (operations) => Promise.all(operations),
    _users: users,
    _posts: posts,
  };
}

async function register(app, email, name = 'User') {
  return request(app).post('/auth/register').send({ email, name, password: 'password123' });
}

async function login(app, email) {
  return request(app).post('/auth/login').send({ email, password: 'password123' });
}

test('регистрация: успех', async () => {
  const prisma = createFakePrisma();
  const app = createApp(prisma);
  const response = await register(app, 'one@example.com');
  expect(response.status).toBe(201);
  expect(response.body).not.toHaveProperty('password');
  expect(prisma._users[0].password).not.toBe('password123');
});

test('регистрация: дублирующийся email', async () => {
  const prisma = createFakePrisma();
  const app = createApp(prisma);
  await register(app, 'duplicate@example.com');
  const response = await register(app, 'duplicate@example.com');
  expect(response.status).toBe(409);
});

test('логин: успех и access token', async () => {
  const app = createApp(createFakePrisma());
  await register(app, 'login@example.com');
  const response = await login(app, 'login@example.com');
  expect(response.status).toBe(200);
  expect(response.body.accessToken).toEqual(expect.any(String));
  expect(response.headers['set-cookie'][0]).toContain('refreshToken');
});

test('логин: неверный пароль', async () => {
  const app = createApp(createFakePrisma());
  await register(app, 'wrong@example.com');
  const response = await request(app).post('/auth/login').send({ email: 'wrong@example.com', password: 'wrongpass' });
  expect(response.status).toBe(401);
});

test('защищённый маршрут без токена', async () => {
  const app = createApp(createFakePrisma());
  const response = await request(app).get('/auth/me');
  expect(response.status).toBe(401);
});

test('защищённый маршрут с токеном', async () => {
  const app = createApp(createFakePrisma());
  await register(app, 'me@example.com', 'Me');
  const auth = await login(app, 'me@example.com');
  const response = await request(app).get('/auth/me').set('Authorization', `Bearer ${auth.body.accessToken}`);
  expect(response.status).toBe(200);
  expect(response.body.email).toBe('me@example.com');
});

test('владелец удаляет свой пост', async () => {
  const prisma = createFakePrisma();
  const app = createApp(prisma);
  await register(app, 'owner@example.com');
  const auth = await login(app, 'owner@example.com');
  const created = await request(app).post('/api/posts').set('Authorization', `Bearer ${auth.body.accessToken}`).send({ title: 'Own post', tags: [] });
  const response = await request(app).delete(`/api/posts/${created.body.id}`).set('Authorization', `Bearer ${auth.body.accessToken}`);
  expect(response.status).toBe(204);
});

test('другой пользователь получает 403', async () => {
  const prisma = createFakePrisma();
  const app = createApp(prisma);
  await register(app, 'first@example.com');
  await register(app, 'second@example.com');
  const first = await login(app, 'first@example.com');
  const second = await login(app, 'second@example.com');
  const created = await request(app).post('/api/posts').set('Authorization', `Bearer ${first.body.accessToken}`).send({ title: 'Private post', tags: [] });
  const response = await request(app).delete(`/api/posts/${created.body.id}`).set('Authorization', `Bearer ${second.body.accessToken}`);
  expect(response.status).toBe(403);
});

test('unit: JWT содержит данные пользователя', () => {
  const token = createAccessToken({ id: 42, role: 'ADMIN' });
  expect(verifyAccessToken(token)).toMatchObject({ id: 42, role: 'ADMIN' });
});
