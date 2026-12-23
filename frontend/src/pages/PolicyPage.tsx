import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

import ReactMarkdown from 'react-markdown';
import terms from './terms.md?raw';
import privacy from './privacy.md?raw';

export default function PolicyPage() {
  const { pathname } = useLocation();
  const isTerms = pathname === '/terms';
  const title = isTerms ? '服务条款' : '隐私政策';
  useDocumentTitle(title + '（草案）');
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <article className="mx-auto max-w-3xl px-6 py-14 leading-8">
      <p className="text-accent-cyan text-sm">KevinBlog · 审阅稿</p>
      <ReactMarkdown
        components={{
          h1: ({ children }) => <h1 className="my-5 text-3xl font-bold">{children}</h1>,
          h2: ({ children }) => <h2 className="mt-8 mb-2 text-xl font-semibold">{children}</h2>,
          blockquote: ({ children }) => (
            <blockquote className="card px-5 py-4 text-sm text-[#ffcc80]">{children}</blockquote>
          ),
          p: ({ children }) => <p>{children}</p>,
        }}
      >
        {isTerms ? terms : privacy}
      </ReactMarkdown>
      <Link className="mt-10 inline-block" to={isTerms ? '/privacy' : '/terms'}>
        查看{isTerms ? '隐私政策' : '服务条款'}草案 →
      </Link>
    </article>
  );
}
