import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const imageExtensions = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

/** 上传根目录（文章配图）与头像子目录，均为相对后端进程工作目录 */
export const UPLOAD_ROOT = path.resolve('uploads');
export const AVATAR_DIR = path.join(UPLOAD_ROOT, 'avatars');
/** 头像对外的 URL 前缀，与 app.use('/uploads', ...) 对应 */
export const AVATAR_URL_PREFIX = '/uploads/avatars/';

// multer 的 diskStorage 不会自动建目录，启动时先确保存在
for (const dir of [UPLOAD_ROOT, AVATAR_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function buildFilename(file: Express.Multer.File): string {
  // 生成唯一文件名：时间戳 + 随机哈希 + 原扩展名
  const hash = crypto.randomBytes(8).toString('hex');
  const ext = imageExtensions.get(file.mimetype);
  return `${Date.now()}-${hash}${ext}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_ROOT);
  },
  filename: (_req, file, cb) => cb(null, buildFilename(file)),
});

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, AVATAR_DIR);
  },
  filename: (_req, file, cb) => cb(null, buildFilename(file)),
});

const imageFileFilter = (_req: Express.Request, file: Express.Multer.File, cb: multer.FileFilterCallback) =>
  cb(null, imageExtensions.has(file.mimetype));

// 只接受图片类型，最大 5MB
export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

// 头像单独一条通道：2MB 上限即可，前端上传前还会先压缩一次
export const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

export function hasImageSignature(bytes: Buffer, type: string) {
  const header = bytes.subarray(0, 12);
  switch (type) {
    case 'image/jpeg': return header.subarray(0, 3).toString('hex') === 'ffd8ff';
    case 'image/png': return header.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    case 'image/gif': return /^(GIF87a|GIF89a)$/.test(header.subarray(0, 6).toString('ascii'));
    case 'image/webp': return header.subarray(0, 4).toString('ascii') === 'RIFF' &&
      header.subarray(8, 12).toString('ascii') === 'WEBP';
    default: return false;
  }
}

/**
 * 把数据里记录的头像 URL 换算成磁盘路径。
 * 只处理本站头像目录下的相对路径，外部 URL 和旧配色头像一律忽略，避免误删文件。
 */
export function resolveAvatarPath(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(AVATAR_URL_PREFIX)) return null;
  const filename = path.basename(url);
  if (!filename || filename === '.' || filename === '..') return null;
  return path.join(AVATAR_DIR, filename);
}
