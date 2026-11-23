import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Mail, Lock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import ParticleBackground from '../components/layout/ParticleBackground';
import CodeField from '../components/auth/CodeField';
import { useCountdown } from '../hooks/useCountdown';
import { useAuthStore } from '../store/authStore';
import { login as loginApi, verifyLoginCode, requestEmailCode } from '../services/auth';
import { isEmailCodeChallenge } from '../types';
import type { LoginInput } from '../types';
import { getApiErrorMessage } from '../utils/errors';

const loginSchema = z.object({
  email: z.string().email('请输入有效的邮箱地址'),
  password: z.string().min(6, '密码至少6位'),
});

export default function LoginPage() {
  const [showPwd, setShowPwd] = useState(false); //显示密码
  const [rememberMe, setRememberMe] = useState(false); //记住我
  const [serverError, setServerError] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 两阶段登录：密码校验通过后，若后端开启邮箱二次校验则进入验证码阶段
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [pendingEmail, setPendingEmail] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const countdown = useCountdown();

  const navigate = useNavigate();
  const loginState = useAuthStore((s) => s.login);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current as unknown as number);
    };
  }, []);

  const showError = (msg: string) => {
    setServerError(msg);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current as unknown as number);
    toastTimer.current = setTimeout(() => setToastVisible(false), 3500);
  };

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginInput) => {
    setServerError('');
    try {
      const result = await loginApi(data);
      if (isEmailCodeChallenge(result)) {
        setPendingEmail(result.email);
        setCode('');
        setStep('code');
        countdown.start(result.resendCooldownSeconds);
        return;
      }
      loginState(result.user, result.accessToken, result.refreshToken, rememberMe);
      navigate('/');
    } catch (err) {
      showError(getApiErrorMessage(err, '登录失败，请稍后重试'));
    }
  };

  /** 提交邮箱验证码，成功后拿到双 Token */
  const handleVerify = async (value?: string) => {
    const submitted = value ?? code;
    if (submitted.length !== 6 || verifying) return;
    setVerifying(true);
    setServerError('');
    try {
      const result = await verifyLoginCode(pendingEmail, submitted);
      loginState(result.user, result.accessToken, result.refreshToken, rememberMe);
      navigate('/');
    } catch (err) {
      showError(getApiErrorMessage(err, '验证码校验失败'));
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  /** 重新发送验证码，重置冷却倒计时 */
  const handleResend = async () => {
    if (countdown.running || resending) return;
    setResending(true);
    try {
      const { cooldownSeconds } = await requestEmailCode(pendingEmail, 'LOGIN_2FA');
      countdown.start(cooldownSeconds);
      setCode('');
      setServerError('');
    } catch (err) {
      showError(getApiErrorMessage(err, '验证码发送失败，请稍后重试'));
    } finally {
      setResending(false);
    }
  };

  const backToPassword = () => {
    setStep('password');
    setCode('');
    setServerError('');
  };

  return (
    <div className="bg-bg-primary relative flex min-h-screen items-center justify-center overflow-hidden">
      <ParticleBackground />

      {/* Back to home */}
      <Link
        to="/"
        className="text-text-secondary border-border-subtle hover:text-accent-cyan hover:border-border-glow group fixed top-6 left-6 z-10 flex items-center gap-2 rounded-3xl border bg-[rgba(10,10,15,0.7)] px-4 py-2 text-sm font-medium backdrop-blur-md transition-all hover:shadow-[0_0_16px_rgba(0,229,255,0.1)]"
      >
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
        返回首页
      </Link>

      {/* 登录卡片 */}
      <div className="relative z-10 w-full max-w-105 px-5">
        <div className="gradient-border-card">
          <div className="mb-8 text-center">
            <Link
              to="/"
              className="gradient-text text-2xl font-extrabold tracking-wider"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              KevinSpace
            </Link>
          </div>

          {step === 'password' ? (
            <>
              {/* 标题 */}
              <div className="mb-1.5 text-center">
                <h1 className="text-text-primary text-2xl font-bold tracking-[-0.3px]">欢迎回来</h1>
                <p className="text-text-muted mt-1.5 text-sm">登录您的账户以继续</p>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="mt-7 flex flex-col gap-4.5">
                {/* Email */}
                <div>
                  <label className="text-text-secondary mb-1.5 block text-[0.82rem] font-semibold tracking-wide">
                    邮箱地址
                  </label>
                  <div className="relative">
                    <Mail
                      size={18}
                      className="text-text-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
                    />
                    <input
                      type="email"
                      {...register('email')}
                      placeholder="you@example.com"
                      className="bg-bg-secondary w-full rounded-lg border border-[rgba(255,255,255,0.06)] py-3 pr-4 pl-11 text-[0.94rem] text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:bg-[rgba(0,229,255,0.02)] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                    />
                  </div>
                  {errors.email && <p className="mt-1.5 text-xs text-[#ff2d95]">{errors.email.message}</p>}
                </div>

                {/* 密码 */}
                <div>
                  <label className="mb-1.5 block text-[0.82rem] font-semibold tracking-wide text-[#9090a8]">密码</label>
                  <div className="relative">
                    <Lock
                      size={18}
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#606078]"
                    />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      {...register('password')}
                      placeholder="输入您的密码"
                      className="w-full rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] py-3 pr-11 pl-11 text-[0.94rem] text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:bg-[rgba(0,229,255,0.02)] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center p-1 text-[#606078] transition-colors hover:text-[#00e5ff]"
                      aria-label="切换密码可见性"
                    >
                      {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.password && <p className="mt-1.5 text-xs text-[#ff2d95]">{errors.password.message}</p>}
                </div>

                {/* 忘记密码 */}
                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[#9090a8] select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded border-[rgba(255,255,255,0.2)] bg-[#111118] accent-[#00e5ff]"
                    />
                    记住我
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[0.82rem] text-[#606078] transition-colors hover:text-[#00e5ff]"
                  >
                    忘记密码？
                  </Link>
                </div>

                {/* 提交按钮 */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="from-accent-cyan to-accent-purple before:from-accent-purple before:to-accent-pink relative w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 before:absolute before:inset-0 before:bg-linear-to-r before:opacity-0 before:transition-opacity hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)] hover:before:opacity-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="relative z-10">{isSubmitting ? '登录中...' : '登 录'}</span>
                </button>
              </form>

              <div className="my-6 flex items-center gap-3.5">
                <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
                <span className="text-[0.78rem] tracking-wider text-[#606078] uppercase">或</span>
                <div className="h-px flex-1 bg-[rgba(255,255,255,0.06)]" />
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => showError('该功能暂时还未做好，请使用邮箱登录')}
                  className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] py-[11px] text-[0.9rem] font-medium text-[#e0e0e8] transition-all hover:border-[rgba(0,229,255,0.25)] hover:bg-[#1a1a28] hover:shadow-[0_0_16px_rgba(0,229,255,0.06)]"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  使用 Google 账号登录
                </button>
                <button
                  onClick={() => showError('该功能暂时还未做好，请使用邮箱登录')}
                  className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] py-[11px] text-[0.9rem] font-medium text-[#e0e0e8] transition-all hover:border-[rgba(0,229,255,0.25)] hover:bg-[#1a1a28] hover:shadow-[0_0_16px_rgba(0,229,255,0.06)]"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="#e0e0e8">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                  使用 GitHub 账号登录
                </button>
              </div>
            </>
          ) : (
            <>
              {/* 验证码阶段 */}
              <div className="mb-1.5 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(0,229,255,0.25)] bg-[rgba(0,229,255,0.06)]">
                  <ShieldCheck size={22} className="text-[#00e5ff]" />
                </div>
                <h1 className="text-text-primary text-2xl font-bold tracking-[-0.3px]">验证你的邮箱</h1>
                <p className="text-text-muted mt-1.5 text-sm">
                  验证码已发送至
                  <span className="ml-1 font-medium text-[#00e5ff]">{pendingEmail}</span>
                </p>
              </div>

              <div className="mt-7 flex flex-col gap-4.5">
                <CodeField value={code} onChange={setCode} onComplete={handleVerify} autoFocus disabled={verifying} />

                <button
                  type="button"
                  onClick={() => handleVerify()}
                  disabled={code.length !== 6 || verifying}
                  className="from-accent-cyan to-accent-purple before:from-accent-purple before:to-accent-pink relative w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 before:absolute before:inset-0 before:bg-linear-to-r before:opacity-0 before:transition-opacity hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)] hover:before:opacity-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="relative z-10">{verifying ? '验证中...' : '验证并登录'}</span>
                </button>

                <div className="flex items-center justify-between text-[0.82rem]">
                  <button
                    type="button"
                    onClick={backToPassword}
                    className="flex items-center gap-1 text-[#606078] transition-colors hover:text-[#00e5ff]"
                  >
                    <ArrowLeft size={14} />
                    返回上一步
                  </button>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={countdown.running || resending}
                    className="text-[#606078] transition-colors hover:text-[#00e5ff] disabled:cursor-not-allowed disabled:text-[#3d3d4d] disabled:hover:text-[#3d3d4d]"
                  >
                    {countdown.running
                      ? `${countdown.seconds} 秒后可重新发送`
                      : resending
                        ? '发送中...'
                        : '重新发送验证码'}
                  </button>
                </div>

                <p className="text-center text-[0.76rem] leading-relaxed text-[#4a4a5c]">
                  验证码 10 分钟内有效。没有收到邮件？请检查垃圾邮件箱。
                </p>
              </div>
            </>
          )}

          {/* 注册链接 */}
          <p className="mt-6 text-center text-[0.86rem] text-[#606078]">
            还没有账户？{' '}
            <Link to="/register" className="font-semibold text-[#00e5ff] hover:text-[#b44dff]">
              立即注册
            </Link>
          </p>
        </div>
      </div>
      {/* Toast弹窗*/}
      <div
        className={`pointer-events-none fixed right-6 bottom-20 z-[999] rounded-lg border border-[rgba(255,45,149,0.25)] bg-[#14141e] px-6 py-3 text-[0.88rem] font-semibold text-[#ff2d95] transition-all duration-300 ${toastVisible ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0'}`}
        style={{ boxShadow: '0 0 20px rgba(255,45,149,0.15)' }}
      >
        {serverError}
      </div>
    </div>
  );
}
