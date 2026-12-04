import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 简单的秒级倒计时，用于「重新发送验证码」按钮
 * 归零后 start() 可再次启动
 */
export function useCountdown(initial = 0) {
  const [seconds, setSeconds] = useState(initial);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (seconds <= 0) return;
    timer.current = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [seconds]);

  const start = useCallback((from: number) => {
    setSeconds(Math.max(0, Math.floor(from)));
  }, []);

  return { seconds, start, running: seconds > 0 };
}
