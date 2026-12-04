import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  baseUrl: process.env.BASE_URL || 'http://localhost:3000',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  mail: {
    resendApiKey: process.env.RESEND_API_KEY || '',
    // 未验证自有域名时，Resend 只允许从 onboarding@resend.dev 发给你自己账号的邮箱
    from: process.env.MAIL_FROM || 'KevinSpace <onboarding@resend.dev>',
    // 验证码使用 HMAC 哈希存储，密钥独立于 JWT；未单独配置时回退到 JWT 密钥
    codeSecret: process.env.EMAIL_CODE_SECRET || process.env.JWT_ACCESS_SECRET || 'dev-email-code-secret',
    // 验证码有效期（分钟）
    codeTtlMinutes: parseInt(process.env.EMAIL_CODE_TTL_MINUTES || '10', 10),
    // 单个验证码允许的错误尝试次数
    maxAttempts: parseInt(process.env.EMAIL_CODE_MAX_ATTEMPTS || '5', 10),
    // 同一邮箱两次发码的最小间隔（秒）
    resendCooldownSeconds: parseInt(process.env.EMAIL_CODE_COOLDOWN_SECONDS || '60', 10),
    // 前端站点地址，用于邮件里的「返回站点」链接
    siteUrl: process.env.SITE_URL || process.env.CORS_ORIGIN || 'http://localhost:5173',
    // 登录是否强制邮箱验证码二次校验：显式配置优先，否则「配了 API Key 就开启」
    loginCodeEnabled: process.env.LOGIN_EMAIL_CODE_ENABLED
      ? process.env.LOGIN_EMAIL_CODE_ENABLED === 'true'
      : Boolean(process.env.RESEND_API_KEY),
  },
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  db: {
    url: process.env.DATABASE_URL || 'mysql://root:root@localhost:3306/KevinSpace',
  },
};
