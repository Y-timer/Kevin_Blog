const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** 与后端 avatarUpload 的 limits 保持一致 */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** 前端先拦一道，避免把明显不合规的文件传上去再被后端拒绝 */
export function validateAvatarFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return '仅支持 JPG、PNG、WebP、GIF 格式的图片';
  if (file.size > AVATAR_MAX_BYTES) return '头像大小不能超过 2 MB';
  return null;
}

/**
 * 头像上传前先压到最长边 512px。
 * - GIF 原样返回，压缩会丢掉动画
 * - 已经足够小且尺寸不超限时原样返回，避免无意义的重编码
 * - 统一转 WebP：体积小且保留 PNG 的透明通道
 */
export async function prepareAvatar(file: File, maxSize = 512): Promise<File> {
  if (file.type === 'image/gif') return file;

  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxSize / longest);

    if (scale === 1 && file.size <= 512 * 1024) {
      bitmap.close?.();
      return file;
    }

    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (!blob) return file;

    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  } catch {
    // 浏览器不支持解码（极少见）时退回原文件，交给后端校验
    return file;
  }
}
