import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT) || 3003,
  accessTokenSecret: process.env.ACCESS_TOKEN_SECRET || 'access-secret',
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET || 'refresh-secret',
  nodeEnv: process.env.NODE_ENV || 'development',
};
