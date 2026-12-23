import { useEffect } from 'react';
import type { Post } from '../types';

const BASE_TITLE = 'KevinBlog - 探索技术与未来的边界';
const DESCRIPTION = 'Kevin 的个人技术博客，记录前端、全栈开发、AI 应用和个人项目实践。';

function applyHead(title: string, post?: Post) {
  const url = 'https://kevinblog.site/' + (post ? 'post/' + encodeURIComponent(post.slug) : '');
  const description = post ? (post.excerpt || post.title).slice(0, 200) : DESCRIPTION;
  document.title = title;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  for (const [key, value] of Object.entries({ title, description, url, type: post ? 'article' : 'website' })) {
    document.querySelector(`meta[property="og:${key}"]`)?.setAttribute('content', value);
  }
  document.getElementById('article-schema')?.remove();
  if (!post) return;
  const schema = document.createElement('script');
  schema.id = 'article-schema';
  schema.type = 'application/ld+json';
  schema.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    url,
    description,
    datePublished: post.createdAt,
    dateModified: post.updatedAt,
    author: { '@type': 'Person', name: post.author?.username },
  });
  document.head.append(schema);
}

export function useDocumentTitle(title?: string, post?: Post) {
  useEffect(() => {
    if (title) applyHead(title + ' - KevinBlog', post);
    return () => applyHead(BASE_TITLE);
  }, [title, post]);
}
