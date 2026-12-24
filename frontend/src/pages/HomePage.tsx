import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import Hero from '../components/home/Hero';
import ArticleList from '../components/home/ArticleList';
import Sidebar from '../components/home/Sidebar';

export default function HomePage() {
  const [params] = useSearchParams();
  const { hash, key, state } = useLocation();
  const navigate = useNavigate();
  const search = params.get('q')?.trim().slice(0, 200) || '';
  const categoryId = params.get('category') || '';
  const tagId = params.get('tag') || '';
  const page = Math.min(1000000, Math.max(1, Math.trunc(Number(params.get('page'))) || 1));
  const filter = (name: string, value: string) =>
    navigate({ search: value ? '?' + new URLSearchParams({ [name]: value }) : '', hash: '#articles' });
  const turn = (next: number) => {
    const query = new URLSearchParams(params);
    query.set('page', String(next));
    navigate({ search: '?' + query, hash: '#articles' });
  };
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      let saved = null;
      try {
        saved = sessionStorage.getItem('blog-scroll:' + (state?.scrollKey ?? key));
      } catch {
        /* 可禁用存储 */
      }
      if (saved !== null) window.scrollTo({ top: Number(saved), behavior: 'instant' });
      else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
      else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [key, hash, state]);
  return (
    <>
      <Hero />
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-x-9 gap-y-6 py-5 pb-15 lg:grid-cols-[minmax(0,1fr)_320px]">
          <ArticleList {...{ search, categoryId, tagId, page, turn }} />
          <Sidebar
            key={search}
            search={search}
            tagId={tagId}
            activeCategoryId={categoryId}
            onCategoryClick={(id) => filter('category', categoryId === id ? '' : id)}
            onSearch={(q) => filter('q', q)}
          />
        </div>
      </div>
    </>
  );
}
