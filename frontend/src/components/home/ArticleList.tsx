import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import ArticleCard from './ArticleCard';
import { getPosts } from '../../services/post';

interface ArticleListProps {
  search: string;
  categoryId: string;
  tagId: string;
  page: number;
  turn: (page: number) => void;
}

export default function ArticleList({ search, categoryId, tagId, page, turn }: ArticleListProps) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['posts', { search, categoryId, tagId, page }],
    queryFn: () =>
      getPosts({
        page,
        pageSize: 20,
        search: search || undefined,
        categoryId: categoryId || undefined,
        tagId: tagId || undefined,
      }),
    staleTime: 60 * 1000,
  });
  const posts = data?.data ?? [];
  return (
    <section id="articles" className="min-w-0 [overflow-wrap:anywhere]">
      <h2 className="mb-6 border-l-[3px] border-[#00e5ff] pl-4 text-[1.3rem] font-bold tracking-[0.5px]">
        {search ? '搜索结果 · ' + search : categoryId ? '分类文章' : tagId ? '标签文章' : '最新文章'}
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

      <div className="flex flex-col gap-6">
        {posts.map((post, i) => (
          <ArticleCard key={post.id} post={post} index={i} />
        ))}
      </div>
      {(page > 1 || (data?.pagination.totalPages ?? 0) > 1) && (
        <nav aria-label="文章分页" className="mt-6 flex items-center justify-center gap-4 text-sm">
          <button className="text-accent-cyan disabled:opacity-40" disabled={page === 1} onClick={() => turn(page - 1)}>
            上一页
          </button>
          <span aria-live="polite">
            第 {page} 页{data && ' / 共 ' + data.pagination.totalPages + ' 页'}
          </span>
          <button
            className="text-accent-cyan disabled:opacity-40"
            disabled={!data || page >= data.pagination.totalPages}
            onClick={() => turn(page + 1)}
          >
            下一页
          </button>
        </nav>
      )}
    </section>
  );
}
