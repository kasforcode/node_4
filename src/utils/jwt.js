import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';

export const createAccessToken = (user) => jwt.sign({ id: user.id, role: user.role }, config.accessTokenSecret, { expiresIn: '15m' });
export const createRefreshToken = (user) => jwt.sign({ id: user.id, role: user.role }, config.refreshTokenSecret, { expiresIn: '7d' });
export const verifyAccessToken = (token) => jwt.verify(token, config.accessTokenSecret);
export const verifyRefreshToken = (token) => jwt.verify(token, config.refreshTokenSecret);
