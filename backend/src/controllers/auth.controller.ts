import { Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { EmailCodeError } from '../services/emailCode.service';
import { MailError } from '../services/mail.service';
import { config } from '../config';

/** 统一错误响应：验证码类错误带自己的 status，邮件失败按 503，其余用兜底状态码 */
function respondError(res: Response, err: unknown, fallbackStatus = 400) {
  if (err instanceof EmailCodeError) {
    if (err.retryAfter) res.setHeader('Retry-After', String(err.retryAfter));
    res.status(err.status).json({ message: err.message, retryAfter: err.retryAfter });
    return;
  }
  const message = err instanceof Error ? err.message : '操作失败，请稍后重试';
  res.status(err instanceof MailError ? 503 : fallbackStatus).json({ message });
}

export class AuthController {
  async register(req: Request, res: Response) {
    try {
      const { username, email, password } = req.body;
      // 只暂存注册信息并发码，验证码通过后才真正建号
      const result = await authService.startRegistration(username, email, password);
      res.status(201).json({ data: result });
    } catch (err) {
      respondError(res, err, 400);
    }
  }

  /** 注册第二阶段：校验邮箱验证码，通过后创建账号并登录 */
  async registerVerify(req: Request, res: Response) {
    try {
      const { email, code } = req.body;
      const result = await authService.completeRegistration(email, code);
      res.status(201).json({ data: result });
    } catch (err) {
      respondError(res, err, 400);
    }
  }

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);
      res.json({ data: result });
    } catch (err) {
      respondError(res, err, 401);
    }
  }

  /** 登录第二阶段：提交邮箱验证码换取 Token */
  async loginVerify(req: Request, res: Response) {
    try {
      const { email, code } = req.body;
      const result = await authService.loginWithCode(email, code);
      res.json({ data: result });
    } catch (err) {
      respondError(res, err, 401);
    }
  }

  async refresh(req: Request, res: Response) {
    try {
      const { refreshToken } = req.body;
      if (typeof refreshToken !== 'string' || !refreshToken) {
        res.status(400).json({ message: '缺少刷新令牌' });
        return;
      }
      const tokens = await authService.refreshToken(refreshToken);
      res.json({ data: tokens });
    } catch (err: any) {
      res.status(401).json({ message: err.message || '刷新令牌无效' });
    }
  }

  async logout(req: Request, res: Response) {
    try {
      const { refreshToken } = req.body;
      if (refreshToken) {
        await authService.logout(refreshToken);
      }
      res.json({ message: '已退出登录' });
    } catch {
      res.json({ message: '已退出登录' });
    }
  }

  async me(req: Request, res: Response) {
    try {
      const user = await authService.getMe(req.user!.userId);
      res.json({ data: user });
    } catch (err: any) {
      res.status(404).json({ message: err.message });
    }
  }

  async updateProfile(req: Request, res: Response) {
    try {
      const user = await authService.updateProfile(req.user!.userId, req.body);
      res.json({ data: user });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async changePassword(req: Request, res: Response) {
    try {
      const { oldPassword, newPassword } = req.body;
      await authService.changePassword(req.user!.userId, oldPassword, newPassword);
      res.json({ message: '密码修改成功' });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async myPosts(req: Request, res: Response) {
    try {
      const { published } = req.query;
      const p = published === 'false' ? false : published === 'true' ? true : undefined;
      const posts = await authService.getUserPosts(req.user!.userId, p);
      res.json({ data: posts });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  }

  async myFavorites(req: Request, res: Response) {
    try {
      const posts = await authService.getUserFavorites(req.user!.userId);
      res.json({ data: posts });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  }

  /**
   * 重发验证码：注册邮箱验证 / 登录二次校验
   * 无论邮箱是否存在都返回同样的成功响应，防止被用来枚举注册用户
   */
  async requestEmailCode(req: Request, res: Response) {
    try {
      const { email, purpose } = req.body;
      await authService.requestEmailCode(email, purpose);
      res.json({
        message: '如果该邮箱可用，验证码已发送',
        data: { cooldownSeconds: config.mail.resendCooldownSeconds },
      });
    } catch (err) {
      respondError(res, err, 429);
    }
  }

  /** 提交邮箱验证码，完成邮箱验证 */
  async verifyEmail(req: Request, res: Response) {
    try {
      const { email, code } = req.body;
      const result = await authService.verifyEmail(email, code);
      res.json({ data: result });
    } catch (err) {
      respondError(res, err, 400);
    }
  }

  /** 忘记密码：发送重置验证码（无论邮箱是否存在都返回成功） */
  async forgotPassword(req: Request, res: Response) {
    try {
      const { email } = req.body;
      await authService.requestPasswordReset(email);
      res.json({
        message: '如果该邮箱已注册，重置验证码已发送',
        data: { cooldownSeconds: config.mail.resendCooldownSeconds },
      });
    } catch (err) {
      respondError(res, err, 429);
    }
  }

  /** 用验证码重置密码 */
  async resetPassword(req: Request, res: Response) {
    try {
      const { email, code, newPassword } = req.body;
      await authService.resetPassword(email, code, newPassword);
      res.json({ message: '密码重置成功，请使用新密码登录' });
    } catch (err) {
      respondError(res, err, 400);
    }
  }
}

export const authController = new AuthController();
