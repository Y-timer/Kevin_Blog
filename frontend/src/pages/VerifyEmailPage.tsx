import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, MailCheck, CheckCircle2, ShieldCheck } from 'lucide-react';
import ParticleBackground from '../components/layout/ParticleBackground';
import CodeField from '../components/auth/CodeField';
import { useCountdown } from '../hooks/useCountdown';
import { useAuthStore } from '../store/authStore';
import { requestEmailCode, verifyEmail } from '../services/auth';
import { getApiErrorMessage } from '../utils/errors';

/**
 * 注册后的邮箱验证页
 * 注册接口已经发过一次验证码，这里进入时直接开始 60 秒冷却
 */
export default function VerifyEmailPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const countdown = useCountdown(60);

  if (!user) return <Navigate to="/login" replace />;

  const isVerified = verified || user.emailVerified === true;

  const handleVerify = async (value?: string) => {
    const submitted = value ?? code;
    if (submitted.length !== 6 || verifying) return;
    setVerifying(true);
    setError('');
    try {
      await verifyEmail(user.email, submitted);
      setUser({ ...user, emailVerified: true });
      setVerified(true);
    } catch (err) {
      setError(getApiErrorMessage(err, '验证失败，请稍后重试'));
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (countdown.running || resending) return;
    setResending(true);
    setError('');
    try {
      const { cooldownSeconds } = await requestEmailCode(user.email, 'EMAIL_VERIFY');
      countdown.start(cooldownSeconds);
      setCode('');
    } catch (err) {
      setError(getApiErrorMessage(err, '验证码发送失败，请稍后重试'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="bg-bg-primary relative flex min-h-screen items-center justify-center overflow-hidden py-10">
      <ParticleBackground />

      <Link
        to="/"
        className="text-text-secondary border-border-subtle hover:text-accent-cyan hover:border-border-glow group fixed top-6 left-6 z-10 flex items-center gap-2 rounded-3xl border bg-[rgba(10,10,15,0.7)] px-4 py-2 text-sm font-medium backdrop-blur-md transition-all hover:shadow-[0_0_16px_rgba(0,229,255,0.1)]"
      >
        <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
        返回首页
      </Link>

      <div className="relative z-10 w-full max-w-105 px-5">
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

          {isVerified ? (
            <div className="py-4 text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)]">
                <CheckCircle2 size={26} className="text-[#00e5ff]" />
              </div>
              <h1 className="text-text-primary text-xl font-bold">邮箱已验证</h1>
              <p className="text-text-muted mt-2 text-sm leading-relaxed">
                {user.email} 已完成验证，
                <br />
                现在可以正常使用全部功能。
              </p>
              <button
                onClick={() => navigate('/')}
                className="from-accent-cyan to-accent-purple relative mt-7 w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)]"
              >
                开始探索
              </button>
            </div>
          ) : (
            <>
              <div className="mb-1.5 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(0,229,255,0.25)] bg-[rgba(0,229,255,0.06)]">
                  <MailCheck size={22} className="text-[#00e5ff]" />
                </div>
                <h1 className="text-text-primary text-2xl font-bold tracking-[-0.3px]">验证你的邮箱</h1>
                <p className="text-text-muted mt-1.5 text-sm">
                  验证码已发送至
                  <span className="ml-1 font-medium text-[#00e5ff]">{user.email}</span>
                </p>
              </div>

              <div className="mt-7 flex flex-col gap-4.5">
                <CodeField value={code} onChange={setCode} onComplete={handleVerify} autoFocus disabled={verifying} />

                {error && <p className="text-center text-xs text-[#ff2d95]">{error}</p>}

                <button
                  type="button"
                  onClick={() => handleVerify()}
                  disabled={code.length !== 6 || verifying}
                  className="from-accent-cyan to-accent-purple relative w-full overflow-hidden rounded-lg bg-linear-to-r py-3.25 text-[0.96rem] font-bold tracking-[0.5px] text-white transition-all duration-300 hover:-translate-y-px hover:shadow-[0_0_28px_rgba(0,229,255,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {verifying ? '验证中...' : '完成验证'}
                </button>

                <div className="flex items-center justify-between text-[0.82rem]">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="text-[#606078] transition-colors hover:text-[#00e5ff]"
                  >
                    稍后再说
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

                <div className="mt-1 flex items-start gap-2 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] p-3">
                  <ShieldCheck size={15} className="mt-0.5 flex-shrink-0 text-[#606078]" />
                  <p className="text-[0.76rem] leading-relaxed text-[#606078]">
                    验证邮箱后可以找回密码、接收回复通知。未验证也可以正常浏览和评论。
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
