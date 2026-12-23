import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import logger from './config/logger';
import prisma from './config/prisma';
import routes from './routes';

const app = express();

// Security
app.use(helmet({ contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'data:', 'https:'] } } }));
app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
  }),
);

// Rate limiting
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    message: { message: '请求过于频繁，请稍后再试' },
  }),
);

// Serve uploaded images
// 头像和配图会被前端页面从别的源直接引用（开发时前端在 5173，接口在 3000），
// helmet 默认的 Cross-Origin-Resource-Policy: same-origin 会让浏览器拒绝渲染，
// 所以这里显式放开为 cross-origin；文件名带时间戳+随机哈希，可放心长缓存。
app.use(
  '/uploads',
  express.static('uploads', {
    maxAge: '30d',
    immutable: true,
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  }),
);

// Parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(compression());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 本地开发可自动建表，生产启动只使用已有表。
async function initDevelopmentTables() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS images (
        id VARCHAR(36) PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        url VARCHAR(500) NOT NULL,
        size INT NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_id (user_id)
      )
    `);
  } catch {}
}

if (config.nodeEnv !== 'production') {
  void initDevelopmentTables();
}

// API routes
app.use('/api', routes);

// 404
app.use((_req, res) => {
  res.status(404).json({ message: '接口不存在' });
});

app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port} [${config.nodeEnv}]`);
});

export default app;
