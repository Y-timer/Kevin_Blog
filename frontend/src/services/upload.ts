import api, { apiBaseUrl } from './api';
import type { User } from '../types';

const assetBaseUrl = apiBaseUrl.replace(/\/api\/?$/, '');

export function getAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${assetBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function uploadImage(file: File): Promise<{ url: string; filename: string; size: number }> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await api.post('/upload/image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data;
}

/** 上传头像：后端保存文件、更新用户并清理旧头像，返回最新的用户信息 */
export async function uploadAvatar(file: File): Promise<User> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await api.post('/upload/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data.user as User;
}
