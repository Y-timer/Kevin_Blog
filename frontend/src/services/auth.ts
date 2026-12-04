import api from './api';
import type {
  LoginInput,
  RegisterInput,
  AuthResponse,
  LoginResponse,
  EmailCodeChallenge,
  User,
  EmailCodePurpose,
} from '../types';

/**
 * 认证相关 API 调用封装
 *
 * 注意：
 * - register 只提交注册信息并发送验证码，返回 requiresEmailCode，账号尚未创建
 * - verifyRegistration 校验验证码后才真正建号并返回双 Token
 * - login 在开启邮箱二次校验时返回 { requiresEmailCode: true }，需要用 verifyLoginCode 换 Token
 * - refreshToken 的刷新走独立的 /auth/refresh 端点
 */

export async function login(data: LoginInput): Promise<LoginResponse> {
  const res = await api.post('/auth/login', data);
  return res.data.data;
}

/** 登录第二阶段：提交邮箱验证码换取双 Token */
export async function verifyLoginCode(email: string, code: string): Promise<AuthResponse> {
  const res = await api.post('/auth/login/verify', { email, code });
  return res.data.data;
}

/** 注册第一阶段：暂存注册信息并发送邮箱验证码（此时账号尚未创建） */
export async function register(data: RegisterInput): Promise<EmailCodeChallenge> {
  // 解构排除 confirmPassword —— 该字段仅用于前端验证，后端不接收
  const rest = {
    username: data.username,
    email: data.email,
    password: data.password,
  };
  const res = await api.post('/auth/register', rest);
  return res.data.data;
}

/** 注册第二阶段：校验验证码，通过后建号并返回双 Token */
export async function verifyRegistration(email: string, code: string): Promise<AuthResponse> {
  const res = await api.post('/auth/register/verify', { email, code });
  return res.data.data;
}

/** 重发邮箱验证码（邮箱验证 / 登录二次校验） */
export async function requestEmailCode(
  email: string,
  purpose: EmailCodePurpose,
): Promise<{ cooldownSeconds: number }> {
  const res = await api.post('/auth/email-code', { email, purpose });
  return res.data.data;
}

/** 提交邮箱验证码完成邮箱验证 */
export async function verifyEmail(
  email: string,
  code: string,
): Promise<{ alreadyVerified: boolean; user?: User }> {
  const res = await api.post('/auth/verify-email', { email, code });
  return res.data.data;
}

/** 忘记密码：请求重置验证码 */
export async function forgotPassword(email: string): Promise<{ cooldownSeconds: number }> {
  const res = await api.post('/auth/forgot-password', { email });
  return res.data.data;
}

/** 用验证码 + 新密码完成重置 */
export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  await api.post('/auth/reset-password', { email, code, newPassword });
}

/** 用 refreshToken 换取新的 accessToken */
export async function refreshToken(token: string): Promise<{ accessToken: string; refreshToken: string }> {
  const res = await api.post('/auth/refresh', { refreshToken: token });
  return res.data.data;
}

export async function logout(refreshToken: string): Promise<void> {
  await api.post('/auth/logout', { refreshToken });
}

/** 获取当前登录用户信息 */
export async function getMe(): Promise<User> {
  const res = await api.get('/auth/me');
  return res.data.data;
}
