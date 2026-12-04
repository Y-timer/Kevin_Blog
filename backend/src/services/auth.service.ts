import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type { User as PrismaUser } from '@prisma/client';
import prisma from '../config/prisma';
import { config } from '../config';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken, TokenPayload } from '../utils/jwt';
import { consumeCode, issueAndSendCode, EmailCodeError } from './emailCode.service';

/** 对外返回的用户字段，统一在此维护，避免 password 泄漏 */
export const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  avatar: true,
  bio: true,
  role: true,
  emailVerified: true,
  createdAt: true,
} as const;

/**
 * 对 JWT token 做 SHA-256 哈希后存入数据库
 * 原始 JWT 太长（>191 字符），无法直接存入 MySQL VARCHAR 列
 * 哈希后固定 64 字符，查找时同样哈希后比对
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export class AuthService {
  /**
   * 注册第一步：暂存待注册信息 → 发送邮箱验证码
   * 此时不创建用户，避免「注册了但没验证」的半成品账号占用用户名和邮箱
   */
  async startRegistration(username: string, email: string, password: string) {
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (existing) {
      throw new Error(existing.email === email ? '邮箱已被注册' : '用户名已被使用');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const ttlMinutes = config.mail.codeTtlMinutes;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    // 同一邮箱重复提交时覆盖旧的暂存记录，用户改了用户名或密码也能生效
    await prisma.pendingRegistration.upsert({
      where: { email },
      create: { email, username, passwordHash, expiresAt },
      update: { username, passwordHash, expiresAt },
    });

    // 顺手清理过期暂存记录，失败不影响主流程
    void prisma.pendingRegistration
      .deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .catch(() => undefined);

    try {
      await issueAndSendCode(email, 'REGISTER');
    } catch (err) {
      // 60 秒冷却说明上一封验证码仍在有效期内，照常进入验证码步骤；
      // 其余错误（邮件发送失败）直接抛出，此时没有创建任何账号，用户可重试
      if (!(err instanceof EmailCodeError && err.status === 429)) throw err;
    }

    return {
      requiresEmailCode: true as const,
      email,
      expiresInMinutes: ttlMinutes,
      resendCooldownSeconds: config.mail.resendCooldownSeconds,
    };
  }

  /**
   * 注册第二步：校验验证码 → 创建用户 → 直接签发 Token
   * 邮箱已验证，因此新用户 emailVerified 直接为 true
   */
  async completeRegistration(email: string, code: string) {
    const pending = await prisma.pendingRegistration.findUnique({ where: { email } });
    if (!pending) throw new EmailCodeError('注册信息已失效，请重新提交注册', 400);

    if (pending.expiresAt.getTime() < Date.now()) {
      await prisma.pendingRegistration.delete({ where: { id: pending.id } }).catch(() => undefined);
      throw new EmailCodeError('注册信息已失效，请重新提交注册', 400);
    }

    await consumeCode(email, 'REGISTER', code);

    // 验证码有效期内可能有人抢先注册同名用户，落库前再确认一次
    const conflict = await prisma.user.findFirst({
      where: { OR: [{ email }, { username: pending.username }] },
    });
    if (conflict) {
      await prisma.pendingRegistration.delete({ where: { id: pending.id } }).catch(() => undefined);
      throw new Error(conflict.email === email ? '邮箱已被注册' : '用户名已被使用');
    }

    const user = await prisma.user.create({
      data: {
        username: pending.username,
        email,
        password: pending.passwordHash,
        emailVerified: true,
      },
      select: PUBLIC_USER_SELECT,
    });
    await prisma.pendingRegistration.delete({ where: { id: pending.id } }).catch(() => undefined);

    const tokens = this.generateTokens({ userId: user.id, role: user.role });
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    return { user, ...tokens };
  }

  /**
   * 登录第一阶段：校验密码。
   * 开启邮箱二次校验时只发验证码并返回 requiresEmailCode，不签发 Token；
   * 否则直接签发（行为与原逻辑一致）。
   */
  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error('邮箱或密码错误');
    // 返回相同错误信息防止用户枚举攻击

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw new Error('邮箱或密码错误');

    if (config.mail.loginCodeEnabled) {
      try {
        // 发送失败需要让用户知道（否则会卡在验证码页），因此这里不吞异常
        await issueAndSendCode(user.email, 'LOGIN_2FA');
      } catch (err) {
        // 命中 60 秒冷却说明上一封验证码仍在有效期内，照常进入验证码步骤即可
        if (!(err instanceof EmailCodeError && err.status === 429)) throw err;
      }
      return {
        requiresEmailCode: true as const,
        email: user.email,
        expiresInMinutes: config.mail.codeTtlMinutes,
        resendCooldownSeconds: config.mail.resendCooldownSeconds,
      };
    }

    return this.issueSession(user);
  }

  /** 登录第二阶段：校验邮箱验证码后签发 Token */
  async loginWithCode(email: string, code: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new EmailCodeError('验证码无效或已过期', 400);

    await consumeCode(user.email, 'LOGIN_2FA', code);
    return this.issueSession(user);
  }

  /** 签发 Token 并返回脱敏用户信息 */
  private async issueSession(user: PrismaUser) {
    const tokens = this.generateTokens({ userId: user.id, role: user.role });
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    // 解构移除 password 字段，确保密码不返回给客户端
    const { password: _password, ...userWithoutPassword } = user;
    return { user: userWithoutPassword, ...tokens };
  }

  /**
   * 刷新 Token：验证旧 refreshToken，匹配旧记录后原子替换
   * 采用"滚动刷新"策略——每次使用后旧 Token 立即失效，防止被窃取后重复使用
   */
  async refreshToken(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);
    const token = hashToken(refreshToken);
    const stored = await prisma.refreshToken.findUnique({
      where: { token },
    });
    if (!stored || stored.userId !== payload.userId) throw new Error('刷新令牌无效');
    const user = await prisma.user.findUnique({ where: { id: stored.userId }, select: { role: true } });
    if (!user) throw new Error('刷新令牌无效');

    const tokens = this.generateTokens({ userId: stored.userId, role: user.role });
    const { exp } = verifyRefreshToken(tokens.refreshToken);
    const { count } = await prisma.refreshToken.updateMany({
      where: { id: stored.id, token, expiresAt: { gt: new Date() } },
      data: { token: hashToken(tokens.refreshToken), expiresAt: new Date(exp * 1000) },
    });
    if (count !== 1) throw new Error('刷新令牌无效');

    return tokens;
  }

  async logout(refreshToken: string) {
    await prisma.refreshToken.deleteMany({ where: { token: hashToken(refreshToken) } });
  }

  // OAuth 登录：邮箱已存在 → 直接签发 Token；不存在 → 自动注册
  async oauthLogin(email: string, username: string, avatar?: string) {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // 用户名可能重复，加随机后缀避免冲突
      const baseName = username.slice(0, 15);
      const uniqueName = `${baseName}_${crypto.randomBytes(3).toString('hex')}`;
      user = await prisma.user.create({
        data: {
          email,
          username: uniqueName,
          password: await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12),
          avatar,
          // 第三方平台已校验过邮箱归属，直接标记为已验证
          emailVerified: true,
        },
      });
    }
    if (!user) throw new Error('OAuth 登录失败');
    return this.issueSession(user);
  }

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new Error('用户不存在');
    return user;
  }

  async updateProfile(userId: string, data: { username?: string; bio?: string; avatar?: string }) {
    // 修改用户名时检查是否与其他用户重复（排除自己）
    if (data.username) {
      const existing = await prisma.user.findFirst({ where: { username: data.username, NOT: { id: userId } } });
      if (existing) throw new Error('用户名已被使用');
    }
    return prisma.user.update({
      where: { id: userId },
      data,
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * 修改密码：先验证旧密码正确性，再加密新密码写入
   */
  async changePassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('用户不存在');
    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) throw new Error('原密码错误');
    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: userId }, data: { password: hashed } });
  }

  /**
   * 重发验证码（注册 / 注册后邮箱验证 / 登录二次校验）
   * 不暴露邮箱是否已注册：无论结果如何调用方都返回成功
   */
  async requestEmailCode(email: string, purpose: 'REGISTER' | 'EMAIL_VERIFY' | 'LOGIN_2FA') {
    if (purpose === 'REGISTER') {
      // 只有存在待注册记录才重发，否则说明流程已失效
      const pending = await prisma.pendingRegistration.findUnique({
        where: { email },
        select: { email: true, expiresAt: true },
      });
      if (!pending || pending.expiresAt.getTime() < Date.now()) return { sent: false };

      // 重发同时顺延暂存有效期，避免「码是新的但注册信息已过期」
      await prisma.pendingRegistration.update({
        where: { email },
        data: { expiresAt: new Date(Date.now() + config.mail.codeTtlMinutes * 60 * 1000) },
      });
      await issueAndSendCode(email, 'REGISTER');
      return { sent: true };
    }

    const user = await prisma.user.findUnique({ where: { email }, select: { email: true, emailVerified: true } });
    if (!user) return { sent: false };
    if (purpose === 'EMAIL_VERIFY' && user.emailVerified) return { sent: false, alreadyVerified: true };

    await issueAndSendCode(user.email, purpose);
    return { sent: true };
  }

  /** 校验邮箱验证码并标记邮箱已验证 */
  async verifyEmail(email: string, code: string) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } });
    if (!user) throw new EmailCodeError('验证码无效或已过期', 400);
    if (user.emailVerified) return { alreadyVerified: true };

    await consumeCode(email, 'EMAIL_VERIFY', code);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
      select: PUBLIC_USER_SELECT,
    });
    return { alreadyVerified: false, user: updated };
  }

  /**
   * 发起密码重置：只为存在的邮箱发码，但对外始终返回成功，防止枚举注册用户
   */
  async requestPasswordReset(email: string) {
    const user = await prisma.user.findUnique({ where: { email }, select: { email: true } });
    if (!user) return { sent: false };

    await issueAndSendCode(user.email, 'PASSWORD_RESET');
    return { sent: true };
  }

  /**
   * 用验证码重置密码：校验通过后更新密码，并吊销该用户所有 refreshToken
   * 强制旧设备重新登录，避免密码泄露后攻击者会话继续有效
   */
  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) throw new EmailCodeError('验证码无效或已过期', 400);

    await consumeCode(email, 'PASSWORD_RESET', code);

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { password: hashed } }),
      prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
    ]);
  }

  /** 获取用户的文章列表，可按发布状态过滤 */
  async getUserPosts(userId: string, published?: boolean) {
    const where: any = { authorId: userId };
    if (published !== undefined) where.published = published;
    return prisma.post.findMany({
      where,
      include: { category: true, tags: { include: { tag: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** 获取用户的收藏文章列表，取出关联的 post 并含作者/分类/标签信息 */
  async getUserFavorites(userId: string) {
    const favs = await prisma.favorite.findMany({
      where: { userId, post: { published: true } },
      include: {
        post: {
          include: {
            author: { select: { id: true, username: true, avatar: true } },
            category: true,
            tags: { include: { tag: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return favs.map((f) => f.post);
  }

  /**
   * 生成 accessToken（短期 15min）+ refreshToken（长期 7d）双 Token
   * accessToken 用于接口鉴权，refreshToken 用于无感刷新
   */
  private generateTokens(payload: TokenPayload) {
    return {
      accessToken: generateAccessToken(payload),
      refreshToken: generateRefreshToken(payload),
    };
  }

  /**
   * 存储 refreshToken：从 JWT 解析过期时间 → 哈希后存入 MySQL
   * 哈希存储防止数据库泄露时攻击者直接获取有效 Token
   */
  private async storeRefreshToken(userId: string, token: string) {
    const decoded = verifyRefreshToken(token);
    // JWT payload 中的 exp 是秒级 Unix 时间戳，需转换为毫秒
    const expiresAt = new Date(decoded.exp * 1000);

    await prisma.refreshToken.create({
      data: { token: hashToken(token), userId, expiresAt },
    });
  }
}

export const authService = new AuthService();
