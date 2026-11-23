import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail, Lock, Eye, EyeOff, KeyRound, CheckCircle2 } from 'lucide-react';
import ParticleBackground from '../components/layout/ParticleBackground';
import CodeField from '../components/auth/CodeField';
import { useCountdown } from '../hooks/useCountdown';
import { forgotPassword, resetPassword } from '../services/auth';
import { getApiErrorMessage } from '../utils/errors';

/**
 * 忘记密码：邮箱 + 验证码 + 新密码
 * 两步在同一页面完成，避免把验证码通过 URL 传递（链接方式更容易被日志/Referer 泄漏）
 */
export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const countdown = useCountdown();
  const navigate = useNavigate();

  const requestCode = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { cooldownSeconds } = await forgotPassword(email.trim());
      countdown.start(cooldownSeconds);
      setCode('');
      setStep('reset');
    } catch (err) {
      setError(getApiErrorMessage(err, '验证码发送失败，请稍后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const normalized = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('请输入有效的邮箱地址');
      return;
    }
    setEmail(normalized);
    await requestCode();
  };

  const handleResend = async () => {
    if (countdown.running || resending) return;
    setResending(true);
    setError('');
    try {
      const { cooldownSeconds } = await forgotPassword(email);
      countdown.start(cooldownSeconds);
      setCode('');
    } catch (err) {
      setError(getApiErrorMessage(err, '验证码发送失败，请稍后重试'));
    } finally {
      setResending(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (code.length !== 6) {
      setError('请输入 6 位验证码');
      return;
    }
    if (newPassword.length < 8) {
      setError('新密码至少 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await resetPassword(email, code, newPassword);
      setStep('done');
    } catch (err) {
      setError(getApiErrorMessage(err, '密码重置失败，请稍后重试'));
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-bg-primary relative flex min-h-screen items-center justify-center overflow-hidden py-10">
      <ParticleBackground />

      <Link
        to="/login"
        className="text-text-secondary border-border-subtle hover:text-accent-cyan hover:border-border-glow group fixed top-6 left-6 z-10 flex items-center gap-2 rounded-3xl border bg-[rgba(10,10,15,0.7)] px-4 py-2 text-sm font-medium backdrop-blur-md transition-all hover:shadow-[0_0_16px_rgba(0,229,255,0.1)]"
      >
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
        返回登录
      </Link>

      <div className="relative z-10 w-full max-w-110 px-5">
        <div className="gradient-border-card">
          <div className="mb-7 text-center">
            <Link
              to="/"
              className="gradient-text text-2xl font-extrabold tracking-wider"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              KevinSpace
            </Link>
          </div>

          {step === 'done' ? (
            <div className="py-4 text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)]">
                <CheckCircle2 size={26} className="text-[#00e5ff]" />
              </div>
              <h1 className="text-text-primary text-xl font-bold">密码重置成功</h1>
              <p className="text-text-muted mt-2 text-sm leading-relaxed">
                为安全起见，所有设备上的登录状态已失效，
                <br />
                请使用新密码重新登录。
              </p>
              <button
                onClick={() => navigate('/login')}
                className="from-accent-cyan to-accent-purple relative mt-7 w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)]"
              >
                去登录
              </button>
            </div>
          ) : (
            <>
              <div className="mb-1.5 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(0,229,255,0.25)] bg-[rgba(0,229,255,0.06)]">
                  <KeyRound size={22} className="text-[#00e5ff]" />
                </div>
                <h1 className="text-text-primary text-2xl font-bold tracking-[-0.3px]">重置密码</h1>
                <p className="text-text-muted mt-1.5 text-sm">
                  {step === 'email' ? '输入注册邮箱，我们会发送验证码' : '输入邮箱收到的验证码并设置新密码'}
                </p>
              </div>

              {step === 'email' ? (
                <form onSubmit={handleEmailSubmit} className="mt-7 flex flex-col gap-4.5">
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
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        autoFocus
                        className="bg-bg-secondary w-full rounded-lg border border-[rgba(255,255,255,0.06)] py-3 pr-4 pl-11 text-[0.94rem] text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:bg-[rgba(0,229,255,0.02)] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                      />
                    </div>
                  </div>

                  {error && <p className="text-xs text-[#ff2d95]">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="from-accent-cyan to-accent-purple relative w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? '发送中...' : '发送验证码'}
                  </button>

                  <p className="text-center text-[0.76rem] leading-relaxed text-[#4a4a5c]">
                    为了账户安全，无论邮箱是否注册都会提示发送成功。
                  </p>
                </form>
              ) : (
                <form onSubmit={handleReset} className="mt-7 flex flex-col gap-4.5">
                  <p className="text-center text-[0.84rem] text-[#9090a8]">
                    验证码已发送至 <span className="font-medium text-[#00e5ff]">{email}</span>
                  </p>

                  <CodeField value={code} onChange={setCode} autoFocus disabled={submitting} />

                  <div>
                    <label className="mb-1.5 block text-[0.82rem] font-semibold tracking-wide text-[#9090a8]">
                      新密码
                    </label>
                    <div className="relative">
                      <Lock
                        size={18}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#606078]"
                      />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="至少 8 位字符"
                        autoComplete="new-password"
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
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[0.82rem] font-semibold tracking-wide text-[#9090a8]">
                      确认新密码
                    </label>
                    <div className="relative">
                      <Lock
                        size={18}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#606078]"
                      />
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="再次输入新密码"
                        autoComplete="new-password"
                        className="w-full rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] py-3 pr-4 pl-11 text-[0.94rem] text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:bg-[rgba(0,229,255,0.02)] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                      />
                    </div>
                  </div>

                  {error && <p className="text-xs text-[#ff2d95]">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || code.length !== 6}
                    className="from-accent-cyan to-accent-purple relative w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? '提交中...' : '重置密码'}
                  </button>

                  <div className="flex items-center justify-between text-[0.82rem]">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email');
                        setCode('');
                        setError('');
                      }}
                      className="flex items-center gap-1 text-[#606078] transition-colors hover:text-[#00e5ff]"
                    >
                      <ArrowLeft size={14} />
                      换个邮箱
                    </button>
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={countdown.running || resending}
                      className="text-[#606078] transition-colors hover:text-[#00e5ff] disabled:cursor-not-allowed disabled:text-[#3d3d4d]"
                    >
                      {countdown.running
                        ? `${countdown.seconds} 秒后可重新发送`
                        : resending
                          ? '发送中...'
                          : '重新发送验证码'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
