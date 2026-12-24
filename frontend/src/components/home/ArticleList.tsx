import { useHomePosts, HOME_PAGE_SIZE, useBlogTags } from '../../hooks/useBlogQueries';
import { Link } from 'react-router-dom';
import ArticleCard from './ArticleCard';

interface ArticleListProps {
  search: string;
  categoryId: string;
  tagId: string;
  page: number;
  turn: (page: number) => void;
}

export default function ArticleList({ search, categoryId, tagId, page, turn }: ArticleListProps) {
  const { data, isLoading, isError, refetch } = useHomePosts({ search, categoryId, tagId, page });
  const { data: tags } = useBlogTags();
  const label = tags?.find((t) => t.id === tagId)?.name;
  const total = data?.pagination.totalPages ?? 0;
  const start = Math.max(1, Math.min(page - 2, total - 4));
  const numbers = Array.from({ length: Math.min(total, 5) }, (_, i) => start + i);
  const posts = data?.data ?? [];
  return (
    <>
      <section id="articles" className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
        <h2 className="mb-6 border-l-[3px] border-[#00e5ff] pl-4 text-[1.3rem] font-bold tracking-[0.5px]">
          {search
            ? '搜索结果 · ' + search
            : categoryId
              ? '分类文章'
              : tagId
                ? label
                  ? '标签 · ' + label
                  : '标签文章'
                : '最新文章'}
          {(search || categoryId || tagId) && (
            <Link className="ml-4 text-sm" to="/#articles">
              清除筛选
            </Link>
          )}
        </h2>

        {isLoading && (
          <div role="status" aria-label="正在加载文章" className="space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card animate-pulse space-y-5 p-8">
                <div className="h-6 w-2/3 rounded bg-white/10" />
                <div className="h-12 rounded bg-white/5" />
                <div className="h-4 w-1/3 rounded bg-white/10" />
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div role="alert" className="py-8 text-center text-sm">
            文章列表加载失败。
            <button onClick={() => void refetch()} className="text-accent-cyan">
              重试
            </button>
          </div>
        )}
        {data && posts.length === 0 && <p className="py-8 text-center text-sm text-[#9090a8]">暂无匹配的文章</p>}

        <div className={'flex flex-col gap-6 ' + (posts.length === HOME_PAGE_SIZE ? 'lg:grow' : '')}>
          {posts.map((post, i) => (
            <ArticleCard key={post.id} post={post} index={i} />
          ))}
        </div>
      </section>
      {(page > 1 || total > 1) && (
        <nav
          aria-label="文章分页"
          className="flex flex-wrap items-center justify-center gap-2 text-sm lg:col-start-1 lg:row-start-2"
        >
          <button
            className="text-accent-cyan px-2 py-2 disabled:opacity-40"
            disabled={page === 1}
            onClick={() => turn(page - 1)}
          >
            上一页
          </button>
          {numbers.map((n) => (
            <button
              key={n}
              aria-current={page === n ? 'page' : undefined}
              aria-label={'第 ' + n + ' 页'}
              className="hover:border-accent-cyan aria-[current=page]:border-accent-cyan aria-[current=page]:text-accent-cyan aria-[current=page]:bg-accent-cyan/10 hidden size-9 rounded-lg border border-white/10 sm:block"
              onClick={() => turn(n)}
            >
              {n}
            </button>
          ))}
          <span className="sm:sr-only" aria-live="polite">
            第 {page} 页{total > 0 && ' / 共 ' + total + ' 页'}
          </span>
          <button
            className="text-accent-cyan px-2 py-2 disabled:opacity-40"
            disabled={!data || page >= total}
            onClick={() => turn(page + 1)}
          >
            下一页
          </button>
          {data && (
            <span className="text-text-secondary hidden text-xs sm:inline">
              共 {data.pagination.total} 篇 · {total} 页
            </span>
          )}
        </nav>
      )}
    </>
  );
}
