import fs from 'node:fs';
import path from 'node:path';
import { Resend } from 'resend';
import { config } from '../config';
import logger from '../config/logger';

/** 各流程共用的验证码用途 */
export type MailPurpose = 'REGISTER' | 'PASSWORD_RESET' | 'EMAIL_VERIFY' | 'LOGIN_2FA';

interface SendCodeParams {
  to: string;
  code: string;
  purpose: MailPurpose;
  ttlMinutes: number;
}

const SUBJECTS: Record<MailPurpose, string> = {
  REGISTER: '完成你的 KevinSpace 注册',
  PASSWORD_RESET: '重置你的 KevinSpace 密码',
  EMAIL_VERIFY: '验证你的 KevinSpace 邮箱',
  LOGIN_2FA: '你的 KevinSpace 登录验证码',
};

const HEADLINES: Record<MailPurpose, string> = {
  REGISTER: '完成注册',
  PASSWORD_RESET: '重置密码',
  EMAIL_VERIFY: '验证邮箱',
  LOGIN_2FA: '登录验证',
};

const DESCRIPTIONS: Record<MailPurpose, string> = {
  REGISTER: '你正在注册 KevinSpace，请输入下面的验证码验证邮箱归属，验证通过后账户才会创建。',
  PASSWORD_RESET: '我们收到了重置你账户密码的请求，请输入下面的验证码完成重置。',
  EMAIL_VERIFY: '感谢注册 KevinSpace，请输入下面的验证码完成邮箱验证。',
  LOGIN_2FA: '你正在登录 KevinSpace，请输入下面的验证码完成身份校验。',
};

const FOOTNOTES: Record<MailPurpose, string> = {
  REGISTER: '如果不是你本人操作，请忽略本邮件，我们不会创建任何账户。',
  PASSWORD_RESET: '如果不是你本人操作，请忽略本邮件，你的密码不会发生改变。',
  EMAIL_VERIFY: '如果不是你本人操作，请忽略本邮件。',
  LOGIN_2FA: '如果不是你本人操作，建议立即修改账户密码。',
};

let client: Resend | null = null;

/** 延迟初始化：没有配置 Key 时完全不触碰 SDK，避免开发环境启动报错 */
function getClient(): Resend | null {
  if (!config.mail.resendApiKey) return null;
  if (!client) client = new Resend(config.mail.resendApiKey);
  return client;
}

/** 邮件客户端兼容性考虑：全部内联样式 + table 布局 */
function renderCodeEmail(code: string, purpose: MailPurpose, ttlMinutes: number): string {
  const siteUrl = config.mail.siteUrl;
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <body style="margin:0;padding:0;background-color:#0a0a0f;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0f;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#111118;border:1px solid rgba(255,255,255,0.08);border-radius:14px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;">
            <tr>
              <td style="padding:28px 32px 0;text-align:center;">
                <a href="${siteUrl}" style="display:inline-block;font-size:20px;font-weight:800;letter-spacing:1px;color:#00e5ff;text-decoration:none;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">KevinSpace</a>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 0;">
                <h1 style="margin:0;font-size:19px;font-weight:700;color:#e8e8f0;text-align:center;">${HEADLINES[purpose]}</h1>
                <p style="margin:12px 0 0;font-size:14px;line-height:1.7;color:#9090a8;text-align:center;">${DESCRIPTIONS[purpose]}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px;">
                <div style="background-color:#0a0a0f;border:1px solid rgba(0,229,255,0.25);border-radius:10px;padding:20px 16px;text-align:center;">
                  <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#00e5ff;text-indent:10px;">${code}</div>
                  <div style="margin-top:12px;font-size:12px;color:#606078;">验证码 ${ttlMinutes} 分钟内有效，仅可使用一次</div>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 28px;">
                <p style="margin:0;font-size:12px;line-height:1.7;color:#606078;">${FOOTNOTES[purpose]}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 24px;border-top:1px solid rgba(255,255,255,0.06);">
                <p style="margin:0;font-size:11px;line-height:1.6;color:#4a4a5c;text-align:center;">
                  此邮件由系统自动发送，请勿直接回复。<br />
                  <a href="${siteUrl}" style="color:#606078;text-decoration:none;">${siteUrl}</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/** 邮件投递失败：与参数错误区分开，便于控制器返回 503 而不是 400/401 */
export class MailError extends Error {
  constructor(message = '邮件发送失败，请稍后重试') {
    super(message);
    this.name = 'MailError';
  }
}

/** 开发环境把验证码落到文件，方便在没有 Resend Key 时原地查看 */
function appendDevMailLog(to: string, code: string, purpose: MailPurpose, ttlMinutes: number): void {
  try {
    const line = `${new Date().toISOString()}\t${purpose}\t${to}\t${code}\t(有效 ${ttlMinutes} 分钟)\n`;
    fs.appendFileSync(path.resolve(process.cwd(), '.dev-emails.log'), line, 'utf8');
  } catch {
    // 写文件失败不影响主流程，日志里仍然有验证码
  }
}

/**
 * 发送验证码邮件。
 * - 未配置 RESEND_API_KEY 时降级为日志输出（开发环境照样能拿到验证码）
 * - 发送失败时抛错，由调用方决定是中断流程还是静默忽略
 */
export async function sendVerificationCode(params: SendCodeParams): Promise<{ delivered: boolean }> {
  const { to, code, purpose, ttlMinutes } = params;
  const resend = getClient();

  // 开发环境无论是否配置 Key 都留一份到本地文件，便于对照排查「验证码不对」的问题
  if (config.nodeEnv === 'development') appendDevMailLog(to, code, purpose, ttlMinutes);

  if (!resend) {
    logger.warn(
      `[mail:dev] 未配置 RESEND_API_KEY，验证码未真实发送。purpose=${purpose} to=${to} code=${code}`,
    );
    return { delivered: false };
  }

  try {
    const { error } = await resend.emails.send({
      from: config.mail.from,
      to,
      subject: SUBJECTS[purpose],
      html: renderCodeEmail(code, purpose, ttlMinutes),
      text: `${HEADLINES[purpose]}：${code}（${ttlMinutes} 分钟内有效，仅可使用一次）`,
    });

    if (error) {
      logger.error(`[mail] 发送失败 purpose=${purpose} to=${to}`, { error: error.message });
      throw new MailError();
    }

    logger.info(`[mail] 验证码已发送 purpose=${purpose} to=${to}`);
    return { delivered: true };
  } catch (err) {
    if (err instanceof MailError) throw err;
    logger.error(`[mail] 发送异常 purpose=${purpose} to=${to}`, { error: String(err) });
    throw new MailError();
  }
}
