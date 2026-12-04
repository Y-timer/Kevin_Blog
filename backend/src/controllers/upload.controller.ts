import { Request, Response } from 'express';
import { readFile, unlink } from 'node:fs/promises';
import prisma from '../config/prisma';
import logger from '../config/logger';
import { AVATAR_URL_PREFIX, hasImageSignature, resolveAvatarPath } from '../config/upload';
import { PUBLIC_USER_SELECT } from '../services/auth.service';

export class UploadController {
  // 单张图片上传，返回可访问的 URL，同时记录到 images 表
  async uploadImage(req: Request, res: Response) {
    const { file } = req;
    if (!file) {
      res.status(400).json({ message: '请选择 JPG、PNG、WebP 或 GIF 图片' });
      return;
    }
    const cleanup = async () => {
      await unlink(file.path).catch((error) => logger.error('无法清理未保存的上传文件', { error }));
    };
    try {
      if (!hasImageSignature(await readFile(file.path), file.mimetype)) {
        await cleanup();
        res.status(415).json({ message: '图片内容与文件格式不匹配' });
        return;
      }
      const url = `/uploads/${file.filename}`;
      await prisma.$executeRaw`
        INSERT INTO images (id, filename, url, size, user_id, created_at)
        VALUES (UUID(), ${file.filename}, ${url}, ${file.size}, ${req.user!.userId}, NOW())
      `;
      res.json({
        data: {
          url,
          filename: file.filename,
          size: file.size,
        },
      });
    } catch (error) {
      await cleanup();
      logger.error('保存图片失败', { error });
      res.status(500).json({ message: '保存图片失败，请重试' });
    }
  }

  /**
   * 头像上传：存入 uploads/avatars/，同时更新用户记录并删除上一张头像。
   * 一次请求完成「存文件 + 改资料」，避免前端分两步导致头像指向不存在的文件。
   */
  async uploadAvatar(req: Request, res: Response) {
    const { file } = req;
    if (!file) {
      res.status(400).json({ message: '请选择 JPG、PNG、WebP 或 GIF 图片' });
      return;
    }
    const cleanup = async () => {
      await unlink(file.path).catch((error) => logger.error('无法清理未保存的头像文件', { error }));
    };

    try {
      // 校验文件头，防止把其他文件改扩展名传上来
      if (!hasImageSignature(await readFile(file.path), file.mimetype)) {
        await cleanup();
        res.status(415).json({ message: '图片内容与文件格式不匹配' });
        return;
      }

      const userId = req.user!.userId;
      const current = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatar: true },
      });
      if (!current) {
        await cleanup();
        res.status(404).json({ message: '用户不存在' });
        return;
      }

      const url = `${AVATAR_URL_PREFIX}${file.filename}`;
      const user = await prisma.user.update({
        where: { id: userId },
        data: { avatar: url },
        select: PUBLIC_USER_SELECT,
      });

      // 数据库更新成功后再删旧文件；失败也不影响本次上传结果
      const previous = resolveAvatarPath(current.avatar);
      if (previous) {
        await unlink(previous).catch((error) =>
          logger.warn('旧头像删除失败，可能已被移除', { path: previous, error: String(error) }),
        );
      }

      res.json({ data: { user, url } });
    } catch (error) {
      // 走到这里说明数据库更新失败，刚上传的文件不该留在磁盘上
      await cleanup();
      logger.error('保存头像失败', { error });
      res.status(500).json({ message: '头像保存失败，请重试' });
    }
  }
}

export const uploadController = new UploadController();
