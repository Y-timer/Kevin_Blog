import { Router, RequestHandler, Request } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/prisma';
import { authenticate, requireAdmin } from '../middlewares/auth';
import { slugify } from '../utils/slug';
import logger from '../config/logger';

const router = Router();
router.use(authenticate);
const payload = z.object({
  title: z.string().trim().max(200),
  category: z.string().trim().max(50),
  tags: z.array(z.string().trim().min(1).max(50)).max(30),
  content: z.string().max(2000000),
  excerpt: z.string().max(1000),
});
const revision = z.number().int().positive();
const save = z
  .object({
    id: z.string().uuid().optional(),
    revision: revision.optional(),
    postId: z.string().uuid().nullable(),
    payload,
    submit: z.boolean(),
  })
  .refine((v) => Boolean(v.id) === Boolean(v.revision));
const summary = {
  id: true,
  title: true,
  state: true,
  revision: true,
  updatedAt: true,
  postId: true,
  author: { select: { username: true } },
  post: { select: { slug: true, createdAt: true } },
};

function handle(fn: (req: Request) => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const data = await fn(req);
      if (!data) res.status(404).json({ message: '找不到稿件或没有权限' });
      else res.json({ data });
    } catch (e) {
      if (e instanceof z.ZodError) res.status(400).json({ message: '请检查标题、正文及标签长度' });
      else if (e instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2025'].includes(e.code))
        res.status(409).json({ message: '稿件状态已变化，请保留本地内容并刷新后重试' });
      else {
        logger.error('稿件处理失败', { error: e });
        res.status(500).json({ message: '稿件处理失败，请稍后再试' });
      }
    }
  };
}

// 只有管理员直接发布或确认审核时才写入公开文章及分类、标签。
async function publish(
  tx: Prisma.TransactionClient,
  authorId: string,
  postId: string | null,
  fields: z.infer<typeof payload>,
) {
  const { title, content, excerpt, category, tags } = fields;
  const cat = category
    ? await tx.category.upsert({
        where: { name: category },
        update: {},
        create: { name: category, slug: slugify(category) },
      })
    : null;
  const ids = new Set<string>();
  for (const name of new Set(tags)) {
    const tag = await tx.tag.upsert({ where: { name }, update: {}, create: { name, slug: slugify(name) } });
    ids.add(tag.id);
  }
  const data = { title, content, excerpt, published: true, categoryId: cat?.id ?? null };
  const create = Array.from(ids, (tagId) => ({ tagId }));
  if (postId) {
    return tx.post.update({
      where: { id: postId, authorId },
      data: { ...data, tags: { deleteMany: {}, create } },
      select: { slug: true },
    });
  }
  return tx.post.create({
    data: { ...data, authorId, slug: slugify(title), tags: { create } },
    select: { slug: true },
  });
}

router.get(
  '/',
  handle((req) =>
    prisma.manuscript.findMany({
      where: { authorId: req.user!.userId },
      select: summary,
      orderBy: { updatedAt: 'desc' },
    }),
  ),
);
router.get(
  '/queue',
  requireAdmin,
  handle(() =>
    prisma.manuscript.findMany({
      where: { state: 'PENDING' },
      select: summary,
      orderBy: { updatedAt: 'asc' },
    }),
  ),
);
router.get(
  '/:id',
  handle((req) =>
    prisma.manuscript.findFirst({
      where: {
        id: req.params.id,
        OR: [{ authorId: req.user!.userId }, ...(req.user!.role === 'ADMIN' ? [{ state: 'PENDING' }] : [])],
      },
      select: { ...summary, payload: true },
    }),
  ),
);

router.post(
  '/',
  handle(async (req) => {
    const { id, revision, postId, payload: fields, submit } = save.parse(req.body);
    const authorId = req.user!.userId;
    if (submit && (!fields.title || !fields.content.trim())) throw new z.ZodError([]);
    return prisma.$transaction(async (tx) => {
      if (postId && !(await tx.post.findFirst({ where: { id: postId, authorId }, select: { id: true } }))) return null;
      const data = { title: fields.title, payload: fields, state: submit ? 'PENDING' : 'DRAFT' };
      const draft = id
        ? await tx.manuscript.update({
            where: { id, authorId, postId, revision, state: { in: ['DRAFT', 'RETURNED'] } },
            data: { ...data, revision: { increment: 1 } },
            select: summary,
          })
        : await tx.manuscript.create({ data: { ...data, authorId, postId }, select: summary });
      if (!submit || req.user!.role !== 'ADMIN') return draft;
      const post = await publish(tx, authorId, postId, fields);
      await tx.manuscript.delete({ where: { id: draft.id } });
      return { state: 'PUBLISHED', post };
    });
  }),
);

router.post(
  '/:id/withdraw',
  handle((req) =>
    prisma.manuscript.update({
      where: {
        id: req.params.id,
        authorId: req.user!.userId,
        state: 'PENDING',
        revision: revision.parse(req.body?.revision),
      },
      data: { state: 'DRAFT', revision: { increment: 1 } },
      select: summary,
    }),
  ),
);
router.post(
  '/:id/review',
  requireAdmin,
  handle((req) => {
    const input = z.object({ revision, approve: z.boolean() }).parse(req.body);
    return prisma.$transaction(async (tx) => {
      const where = { id: req.params.id, state: 'PENDING', revision: input.revision };
      if (!input.approve)
        return tx.manuscript.update({
          where,
          data: { state: 'RETURNED', revision: { increment: 1 } },
          select: summary,
        });
      // 条件删除锁定管理员预览的版本，发布失败时事务回滚。
      const draft = await tx.manuscript.delete({ where });
      const post = await publish(tx, draft.authorId, draft.postId, payload.parse(draft.payload));
      return { state: 'PUBLISHED', post };
    });
  }),
);
export default router;
