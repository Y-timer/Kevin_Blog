import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authController } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import {
  registerSchema,
  registerVerifySchema,
  loginSchema,
  profileSchema,
  changePasswordSchema,
  loginVerifySchema,
  emailCodeRequestSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../utils/validators';

const router = Router();

/**
 * 验证码相关端点单独限流：发信成本高且可被滥用为骚扰工具
 * 单 IP 10 分钟最多 10 次，叠加每邮箱 60 秒冷却形成双重约束
 */
const codeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: '操作过于频繁，请稍后再试' },
});

router.post('/register', validate(registerSchema), (req, res) => authController.register(req, res));
router.post('/register/verify', codeLimiter, validate(registerVerifySchema), (req, res) =>
  authController.registerVerify(req, res),
);
router.post('/login', validate(loginSchema), (req, res) => authController.login(req, res));
router.post('/login/verify', codeLimiter, validate(loginVerifySchema), (req, res) =>
  authController.loginVerify(req, res),
);
router.post('/refresh', (req, res) => authController.refresh(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/me', authenticate, (req, res) => authController.me(req, res));
router.put('/profile', authenticate, validate(profileSchema), (req, res) => authController.updateProfile(req, res));
router.put('/password', authenticate, validate(changePasswordSchema), (req, res) => authController.changePassword(req, res));
router.get('/posts', authenticate, (req, res) => authController.myPosts(req, res));
router.get('/favorites', authenticate, (req, res) => authController.myFavorites(req, res));

// 邮箱验证码：重发验证码 / 邮箱验证 / 忘记密码 / 重置密码
router.post('/email-code', codeLimiter, validate(emailCodeRequestSchema), (req, res) =>
  authController.requestEmailCode(req, res),
);
router.post('/verify-email', codeLimiter, validate(verifyEmailSchema), (req, res) =>
  authController.verifyEmail(req, res),
);
router.post('/forgot-password', codeLimiter, validate(forgotPasswordSchema), (req, res) =>
  authController.forgotPassword(req, res),
);
router.post('/reset-password', codeLimiter, validate(resetPasswordSchema), (req, res) =>
  authController.resetPassword(req, res),
);

export default router;
