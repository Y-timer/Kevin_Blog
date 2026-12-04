import { useEffect, useState } from 'react';
import { getAssetUrl } from '../../services/upload';

interface AvatarProps {
  src?: string | null;
  name?: string;
  /** 边长（px），组件本身是正圆 */
  size?: number;
  className?: string;
}

/**
 * 通用头像：有图显示图，无图或加载失败时回退到用户名首字母 + 渐变底色。
 * 列表、导航、用户中心共用同一套回退逻辑，避免各处样式不一致。
 */
export default function Avatar({ src, name, size = 40, className = '' }: AvatarProps) {
  const initial = name?.charAt(0).toUpperCase() || 'U';
  const [broken, setBroken] = useState(false);

  // 换了新图就重置，让失败过的组件有机会重新加载
  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (src && !broken) {
    return (
      <img
        src={getAssetUrl(src)}
        alt={name ? `${name} 的头像` : '用户头像'}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setBroken(true)}
        className={`rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center rounded-full font-bold text-white select-none ${className}`}
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(135deg, #00e5ff, #b44dff)',
        fontSize: Math.round(size * 0.42),
      }}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
