import { Router, RequestHandler } from 'express';
import { z } from 'zod';
import prisma from '../config/prisma';
import { authenticate } from '../middlewares/auth';
import logger from '../config/logger';

const router = Router();
const change = z.object({ kind: z.enum(['like', 'favorite']), active: z.boolean() });
const reactions: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const postId = req.params.id;
  const userId = req.user!.userId;
  const where = { postId, userId };
  try {
    const action = req.method === 'PUT' ? change.parse(req.body) : null;
    const data = await prisma.$transaction(async (tx) => {
      if (action) {
        // 对同一篇文章的状态变更串行处理，避免重试重复增减计数，保持正文更新时间。
        await tx.$executeRaw`UPDATE posts SET likes=likes WHERE id=${postId} AND published=true`;
        if (!(await tx.post.findFirst({ where: { id: postId, published: true }, select: { id: true } }))) return null;
        const unique = { userId_postId: where };
        if (action.kind === 'like') {
          const exists = await tx.like.findUnique({ where: unique });
          if (action.active && !exists) {
            await tx.like.create({ data: where });
            await tx.$executeRaw`UPDATE posts SET likes=likes+1 WHERE id=${postId}`;
          } else if (!action.active && exists) {
            await tx.like.delete({ where: unique });
            await tx.$executeRaw`UPDATE posts SET likes=likes-1 WHERE id=${postId} AND likes>0`;
          }
        } else if (action.active) await tx.favorite.upsert({ where: unique, create: where, update: {} });
        else await tx.favorite.deleteMany({ where });
      }
      const post = await tx.post.findFirst({
        where: { id: postId, published: true },
        select: {
          likes: true,
          likesRel: { where: { userId }, select: { id: true } },
          favorites: { where: { userId }, select: { id: true } },
        },
      });
      return post && { likes: post.likes, liked: !!post.likesRel.length, favorite: !!post.favorites.length };
    });
    if (data) res.json({ data });
    else res.status(404).json({ message: '文章不存在' });
  } catch (e) {
    if (e instanceof z.ZodError) res.status(400).json({ message: '无效操作' });
    else {
      logger.error('文章互动失败', { error: e });
      res.status(500).json({ message: '操作失败，请重试' });
    }
  }
};
router.get('/:id/reactions', authenticate, reactions);
router.put('/:id/reactions', authenticate, reactions);
export default router;
