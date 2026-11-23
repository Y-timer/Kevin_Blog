import { useRef } from 'react';

interface CodeFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** 6 位填满时自动触发，便于直接提交 */
  onComplete?: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  length?: number;
}

/**
 * 6 位数字验证码输入框
 *
 * 交互细节：
 * - 输入即跳到下一格，退格回到上一格
 * - 支持整段粘贴（邮箱里直接复制验证码就能填满）
 * - 只接受数字，过滤中文输入法与粘贴时带入的空格
 */
export default function CodeField({
  value,
  onChange,
  onComplete,
  disabled = false,
  autoFocus = false,
  length = 6,
}: CodeFieldProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(length, ' ').slice(0, length).split('');

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const handleChange = (index: number, raw: string) => {
    const typed = raw.replace(/\D/g, '');
    if (!typed) return;

    // 粘贴整串时按位置铺开
    if (typed.length > 1) {
      const merged = (value.slice(0, index) + typed).slice(0, length);
      commit(merged);
      inputs.current[Math.min(index + typed.length, length - 1)]?.focus();
      return;
    }

    const chars = value.split('');
    while (chars.length < length) chars.push('');
    chars[index] = typed;
    commit(chars.join('').trimEnd());
    if (index < length - 1) inputs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const chars = value.split('');
      if (chars[index]) {
        chars[index] = '';
        commit(chars.join('').trimEnd());
        return;
      }
      if (index > 0) {
        chars[index - 1] = '';
        commit(chars.join('').trimEnd());
        inputs.current[index - 1]?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputs.current[index - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="flex justify-center gap-2.5">
      {Array.from({ length }).map((_, index) => (
        <input
          key={index}
          ref={(el) => {
            inputs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus && index === 0}
          maxLength={1}
          disabled={disabled}
          value={digits[index]?.trim() ?? ''}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          aria-label={`验证码第 ${index + 1} 位`}
          className="h-13 w-11 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] text-center text-xl font-bold tracking-wider text-[#e0e0e8] transition-all outline-none focus:border-[#00e5ff] focus:bg-[rgba(0,229,255,0.02)] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)] disabled:cursor-not-allowed disabled:opacity-50"
          style={{ fontFamily: 'var(--font-mono)' }}
        />
      ))}
    </div>
  );
}
