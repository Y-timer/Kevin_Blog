import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import prisma from '../config/prisma';
import logger from '../config/logger';

const router = Router();
const origin = new URL(process.env.SITE_URL || 'https://kevinblog.site').origin;
const postUrl = (slug: string) => origin + '/post/' + encodeURIComponent(slug);
const escape = (s: string) =>
  s
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

router.get('/sitemap.xml', async (_req, res) => {
  try {
    const posts = await prisma.post.findMany({
      where: { published: true },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    });
    const urls = posts
      .map(
        (p) =>
          '<url><loc>' + escape(postUrl(p.slug)) + '</loc><lastmod>' + p.updatedAt.toISOString() + '</lastmod></url>',
      )
      .join('');
    res
      .type('application/xml')
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
          escape(origin) +
          '/</loc></url>' +
          urls +
          '</urlset>',
      );
  } catch (e) {
    logger.error('站点地图生成失败', { error: e });
    res.sendStatus(503);
  }
});

router.get('/rss.xml', async (_req, res) => {
  try {
    const posts = await prisma.post.findMany({
      where: { published: true },
      take: 20,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { slug: true, title: true, excerpt: true, createdAt: true },
    });
    const items = posts
      .map((p) => {
        const link = escape(postUrl(p.slug));
        return (
          '<item><title>' +
          escape(p.title) +
          '</title><link>' +
          link +
          '</link><guid>' +
          link +
          '</guid><description>' +
          escape(p.excerpt || p.title) +
          '</description><pubDate>' +
          p.createdAt.toUTCString() +
          '</pubDate></item>'
        );
      })
      .join('');
    res
      .type('application/rss+xml')
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>KevinBlog</title><link>' +
          escape(origin) +
          '/</link><description>KevinBlog 最新文章</description>' +
          items +
          '</channel></rss>',
      );
  } catch (e) {
    logger.error('订阅生成失败', { error: e });
    res.sendStatus(503);
  }
});

// 由 Nginx 转发文章首屏请求。只读查询不影响阅读计数。
router.get('/post/:slug', async (req, res) => {
  try {
    const [template, post] = await Promise.all([
      readFile(resolve(process.cwd(), '../frontend/dist/index.html'), 'utf8'),
      prisma.post.findFirst({
        where: { slug: req.params.slug, published: true },
        select: {
          title: true,
          excerpt: true,
          createdAt: true,
          updatedAt: true,
          slug: true,
          author: { select: { username: true } },
        },
      }),
    ]);
    if (!post) {
      res.status(404).set('X-Robots-Tag', 'noindex').type('html').send(template);
      return;
    }
    const url = postUrl(post.slug);
    const title = post.title + ' - KevinBlog';
    const description = (post.excerpt || post.title).slice(0, 200);
    const article = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description,
      url,
      datePublished: post.createdAt,
      dateModified: post.updatedAt,
      author: { '@type': 'Person', name: post.author.username },
    }).replaceAll('<', '\\u003c');
    const head = [
      '<title>' + escape(title) + '</title>',
      '<meta name="description" content="' + escape(description) + '">',
      '<link rel="canonical" href="' + escape(url) + '">',
      '<meta property="og:title" content="' + escape(title) + '">',
      '<meta property="og:description" content="' + escape(description) + '">',
      '<meta property="og:url" content="' + escape(url) + '">',
      '<meta property="og:type" content="article">',
      '<script id="article-schema" type="application/ld+json">' + article + '</script>',
    ].join('\n');
    const html = template
      .replace(/<title>[\s\S]*?<link rel="canonical"[^>]*>/, () => head)
      .replace(
        '<div id="root"></div>',
        () =>
          '<div id="root"><article><h1>' +
          escape(post.title) +
          '</h1><p>' +
          escape(description) +
          '</p></article></div>',
      );
    res.type('html').send(html);
  } catch (e) {
    logger.error('文章预览生成失败', { error: e });
    res.sendStatus(503);
  }
});
export default router;
