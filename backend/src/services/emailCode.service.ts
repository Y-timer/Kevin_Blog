import crypto from 'crypto';
import prisma from '../config/prisma';
import { config } from '../config';
import { sendVerificationCode, MailPurpose } from './mail.service';

export type CodePurpose = MailPurpose;

/** 校验时同时接受的最近验证码条数：重发后旧邮件里的码短时间内仍然有效 */
const MAX_CANDIDATES = 3;

/** 带 HTTP 语义的业务异常，控制器可直接读取 status / retryAfter */
export class EmailCodeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'EmailCodeError';
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * 验证码只存 HMAC 摘要：数据库泄露时无法离线爆破出 6 位码
 * 绑定 email + purpose，避免跨场景复用
 */
function hashCode(email: string, purpose: CodePurpose, code: string): string {
  return crypto
    .createHmac('sha256', config.mail.codeSecret)
    .update(`${email}:${purpose}:${code}`)
    .digest('hex');
}

/** 6 位数字，用 CSPRNG 生成，避免 Math.random 的可预测性 */
function generateCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** 清理一天前过期的记录，避免表无限增长；失败不影响主流程 */
function cleanupExpired(): void {
  const threshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
  void prisma.emailCode
    .deleteMany({ where: { expiresAt: { lt: threshold } } })
    .catch(() => undefined);
}

/**
 * 签发验证码并写入数据库（不发送邮件）
 * 保留历史未消费记录，校验时一并比对，避免重发让旧邮件里的码立刻失效
 */
export async function issueCode(email: string, purpose: CodePurpose) {
  const target = normalizeEmail(email);
  const cooldown = config.mail.resendCooldownSeconds;

  const latest = await prisma.emailCode.findFirst({
    where: { email: target, purpose, consumedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });

  if (latest) {
    const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
    if (elapsed < cooldown) {
      const retryAfter = Math.max(1, Math.ceil(cooldown - elapsed));
      throw new EmailCodeError(`验证码发送过于频繁，请 ${retryAfter} 秒后重试`, 429, retryAfter);
    }
  }

  const code = generateCode();
  const ttlMinutes = config.mail.codeTtlMinutes;
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  // 不删除旧码：重发后用户可能仍看着上一封邮件，
  // 直接作废旧码会让人反复遇到「输对了却提示错误」。
  await prisma.emailCode.create({
    data: { email: target, purpose, codeHash: hashCode(target, purpose, code), expiresAt },
  });

  cleanupExpired();
  return { code, ttlMinutes, expiresAt };
}

/**
 * 校验并消费验证码。
 * 同时接受最近 3 条未失效的验证码，避免重发后旧邮件里的码立刻作废；
 * 命中后立即标记 consumedAt，同一个码无法二次使用；
 * 全部不命中时给最新一条累加 attempts，超过上限即作废。
 */
export async function consumeCode(email: string, purpose: CodePurpose, code: string): Promise<void> {
  const target = normalizeEmail(email);
  const candidates = await prisma.emailCode.findMany({
    where: { email: target, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    take: MAX_CANDIDATES,
  });

  if (candidates.length === 0) throw new EmailCodeError('验证码已过期或已失效，请重新获取', 400);

  const submittedHash = hashCode(target, purpose, code.trim());
  const matched = candidates.find((item) => safeEqual(submittedHash, item.codeHash));

  if (matched) {
    // 防并发重复消费：带上 consumedAt: null 条件，只有一次能更新成功
    const { count } = await prisma.emailCode.updateMany({
      where: { id: matched.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (count !== 1) throw new EmailCodeError('验证码已失效，请重新获取', 400);
    return;
  }

  const newest = candidates[0];
  if (newest.attempts >= config.mail.maxAttempts) {
    throw new EmailCodeError('验证码错误次数过多，请重新获取', 400);
  }

  await prisma.emailCode.update({
    where: { id: newest.id },
    data: { attempts: { increment: 1 } },
  });

  const remaining = config.mail.maxAttempts - newest.attempts - 1;
  if (remaining <= 0) throw new EmailCodeError('验证码错误次数过多，请重新获取', 400);
  throw new EmailCodeError(`验证码不正确，还可尝试 ${remaining} 次`, 400);
}

/** 签发 + 发送，供各业务流程直接调用 */
export async function issueAndSendCode(email: string, purpose: CodePurpose) {
  const { code, ttlMinutes } = await issueCode(email, purpose);
  const { delivered } = await sendVerificationCode({ to: normalizeEmail(email), code, purpose, ttlMinutes });
  return { delivered, ttlMinutes };
}
