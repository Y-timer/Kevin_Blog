import Reactions from '../components/article/Reactions';
import { useEffect, useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useAuthStore } from '../store/authStore';
import api from '../services/api';
import ParticleBackground from '../components/layout/ParticleBackground';
import Footer from '../components/layout/Footer';
import ScrollToTop from '../components/layout/ScrollToTop';
import ReadingProgress from '../components/article/ReadingProgress';
import ArticleHeader from '../components/article/ArticleHeader';
import CommentSection from '../components/article/CommentSection';
import ArticleSidebar from '../components/article/ArticleSidebar';
import { useReadingProgress } from '../hooks/useReadingProgress';
import { createComment, getComments, getPostBySlug, getPosts } from '../services/post';
import MarkdownRenderer from '../components/article/MarkdownRenderer';
import { extractToc } from '../utils/toc';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ArticleDetailPage() {
  const { state } = useLocation();
  const returnPath =
    typeof state?.returnPath === 'string' && /^\/(?:[?#]|$)/.test(state.returnPath) ? state.returnPath : '/';
  const { slug } = useParams<{ slug: string }>();
  const [scrolled, setScrolled] = useState(false);
  const articleProgress = useReadingProgress();
  const currentUser = useAuthStore((s) => s.user);

  // 变量的定义
  const {
    data: post,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['post', slug],
    queryFn: () => getPostBySlug(slug!),
    enabled: !!slug,
    staleTime: 60 * 1000,
    retry: (count, error) => count < 1 && !(isAxiosError(error) && error.response?.status === 404),
    retryDelay: 1000,
  });
  const notFound = isAxiosError(error) && error.response?.status === 404;

  useDocumentTitle(post?.title, post);

  // 相关推荐：同分类文章（或最新文章），排除当前篇
  const { data: relatedPosts } = useQuery({
    queryKey: ['related', post?.categoryId || 'latest', post?.id],
    queryFn: async () => {
      const { data: posts } = await getPosts({ pageSize: 5, categoryId: post?.categoryId || undefined });
      return posts
        .filter((p) => p.id !== post?.id)
        .slice(0, 4)
        .map((p) => ({ title: p.title, href: `/post/${p.slug}` }));
    },
    enabled: !!post?.id,
    retry: 2,
  });

  // 前后篇邻接文章
  const { data: neighbors } = useQuery({
    queryKey: ['neighbors', slug],
    queryFn: () => api.get(`/posts/${slug}/neighbors`).then((r) => r.data.data),
    enabled: !!post,
  });

  // 评论数据
  const qc = useQueryClient();
  const commentsQuery = useInfiniteQuery({
    queryKey: ['comments', post?.id],
    queryFn: ({ pageParam, signal }) => getComments(post!.id, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }) => (pagination.page < pagination.totalPages ? pagination.page + 1 : undefined),
    enabled: !!post?.id,
  });
  const postComments = commentsQuery.data?.pages.flatMap((page) => page.data) ?? [];

  const addCommentMut = useMutation({
    mutationFn: ({ content, parentId }: { content: string; parentId?: string }) =>
      createComment(post!.id, content, parentId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', post?.id] }),
  });

  const delCommentMut = useMutation({
    mutationFn: (commentId: string) => api.delete(`/comments/${commentId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', post?.id] }),
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.scrollTo(0, 0);
    return () => window.removeEventListener('scroll', onScroll);
  }, [slug]);

  return (
    <div style={{ minHeight: '100vh', position: 'relative', zIndex: 1 }}>
      <ParticleBackground />
      <ReadingProgress progress={articleProgress} />

      {/* Navbar */}
      <nav
        className="glass fixed top-0 right-0 left-0 z-100 border-b transition-all duration-300"
        style={{
          borderBottomColor: scrolled ? 'rgba(0, 229, 255, 0.25)' : 'rgba(255, 255, 255, 0.06)',
          boxShadow: scrolled ? '0 1px 20px rgba(0, 229, 255, 0.08)' : 'none',
        }}
      >
        <div className="mx-auto flex items-center justify-between px-6" style={{ maxWidth: '1280px', height: '64px' }}>
          <Link
            to="/"
            className="gradient-text relative text-[1.6rem] font-extrabold tracking-[1px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            KevinBlog
            <span
              className="absolute left-0"
              style={{
                bottom: '-4px',
                width: '100%',
                height: '2px',
                background: 'linear-gradient(90deg, #00e5ff, #b44dff)',
                borderRadius: '1px',
              }}
            />
          </Link>
          <Link
            to={returnPath}
            state={{ scrollKey: state?.scrollKey }}
            className="group inline-flex items-center gap-1 text-[0.88rem] font-semibold text-[#9090a8] transition-all duration-300 hover:text-[#00e5ff]"
          >
            <span className="text-[1.1rem] transition-transform duration-300 group-hover:-translate-x-[3px]">
              &larr;
            </span>
            返回首页
          </Link>
        </div>
      </nav>

      {/* Main content */}
      <main style={{ paddingTop: '64px' }}>
        <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 24px' }}>
          <div className="grid grid-cols-1 gap-10 py-5 pb-[60px] lg:grid-cols-[1fr_280px]">
            {/* Article body —— min-w-0 防止长代码/URL 撑破网格，把侧边栏挤出去 */}
            <div className="min-w-0">
              {isLoading && (
                <div role="status" aria-label="正在加载文章" className="animate-pulse space-y-8 py-14">
                  <div className="h-12 w-2/3 rounded bg-white/10" />
                  <div className="h-5 w-1/3 rounded bg-white/10" />
                  <div className="h-64 rounded bg-white/5" />
                </div>
              )}
              {isError && (
                <div className="py-20 text-center">
                  <p className="mb-3 text-sm text-[#ff2d95]">{notFound ? '文章不存在或尚未发布' : '文章加载失败'}</p>
                  {!notFound && (
                    <button
                      onClick={() => void refetch()}
                      className="rounded-lg border border-[rgba(0,229,255,0.25)] px-5 py-2 text-sm text-[#00e5ff]"
                    >
                      重新加载
                    </button>
                  )}
                </div>
              )}
              {post && currentUser && currentUser.id === post.authorId && (
                <div className="mb-4">
                  <Link
                    to={`/editor/${post.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(0,229,255,0.25)] px-4 py-2 text-sm font-semibold text-[#00e5ff] transition-all hover:bg-[rgba(0,229,255,0.08)] hover:shadow-[0_0_12px_rgba(0,229,255,0.15)]"
                  >
                    &#9998; 编辑文章
                  </Link>
                </div>
              )}
              {post && (
                <ArticleHeader
                  category={post.category?.name || '未分类'}
                  categoryClass="cat-ai"
                  title={post?.title || '加载中...'}
                  subtitle={post?.excerpt || ''}
                  author={post?.author?.username || 'KevinBlog'}
                  authorInitials={post?.author?.username?.slice(0, 2).toUpperCase() || 'KB'}
                  date={post?.createdAt ? new Date(post.createdAt).toLocaleDateString('zh-CN') : ''}
                  readTime={post?.content ? `约 ${Math.max(1, Math.ceil(post.content.length / 300))} 分钟` : ''}
                />
              )}

              {/* Article content */}
              {post && <MarkdownRenderer content={post.content} />}

              {post && <Reactions key={post.id} post={post} userId={currentUser?.id} />}
              {/* Tags */}
              {post && (
                <div className="my-10 flex flex-wrap gap-2.5 border-y border-[rgba(255,255,255,0.06)] py-6">
                  {(post.tags || []).length > 0 &&
                    post.tags!.map((tag) => (
                      <Link
                        to={'/?tag=' + tag.id + '#articles'}
                        key={tag.id}
                        className="cursor-pointer rounded-[18px] border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.03)] px-4 py-1.5 text-[0.82rem] font-[var(--font-mono)] text-[#606078] transition-all hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.06)] hover:text-[#00e5ff] hover:shadow-[0_0_10px_rgba(0,229,255,0.1)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {tag.name}
                      </Link>
                    ))}
                </div>
              )}

              {/* Prev / Next nav —— 根据发布时间动态获取前后篇 */}
              <nav className="mb-12 grid grid-cols-1 gap-5 sm:grid-cols-2">
                {neighbors?.prev ? (
                  <Link
                    to={`/post/${neighbors.prev.slug}`}
                    className="card block p-[22px] text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[rgba(0,229,255,0.25)]"
                    style={{ boxShadow: 'none' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 30px rgba(0,229,255,0.15), 0 0 60px rgba(180,77,255,0.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div
                      className="mb-1.5 text-[0.76rem] font-[var(--font-mono)] tracking-[1.5px] text-[#606078] uppercase"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      &larr; 上一篇
                    </div>
                    <div className="text-[0.95rem] leading-[1.4] font-semibold text-[#9090a8]">
                      {neighbors.prev.title}
                    </div>
                  </Link>
                ) : (
                  <div />
                )}
                {neighbors?.next ? (
                  <Link
                    to={`/post/${neighbors.next.slug}`}
                    className="card ml-auto block p-[22px] text-right transition-all duration-300 hover:-translate-y-0.5 hover:border-[rgba(0,229,255,0.25)]"
                    style={{ boxShadow: 'none' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 30px rgba(0,229,255,0.15), 0 0 60px rgba(180,77,255,0.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div
                      className="mb-1.5 text-[0.76rem] font-[var(--font-mono)] tracking-[1.5px] text-[#606078] uppercase"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      下一篇 &rarr;
                    </div>
                    <div className="text-[0.95rem] leading-[1.4] font-semibold text-[#9090a8]">
                      {neighbors.next.title}
                    </div>
                  </Link>
                ) : (
                  <div />
                )}
              </nav>

              {/* Comments */}
              {post && (
                <CommentSection
                  key={post.id + currentUser?.id}
                  comments={postComments}
                  total={commentsQuery.data?.pages[0].pagination.total}
                  loading={commentsQuery.isLoading}
                  loadFailed={commentsQuery.isError && !commentsQuery.data}
                  onRetry={() => void commentsQuery.refetch()}
                  canLoadMore={commentsQuery.hasNextPage}
                  loadingMore={commentsQuery.isFetching}
                  loadMoreFailed={commentsQuery.isFetchNextPageError}
                  onLoadMore={() => void commentsQuery.fetchNextPage()}
                  isAuthenticated={!!currentUser}
                  currentUserId={currentUser?.id}
                  isAdmin={currentUser?.role === 'ADMIN'}
                  postAuthorId={post.authorId}
                  onAdd={async (content, parentId) => {
                    await addCommentMut.mutateAsync({ content, parentId });
                  }}
                  onDelete={async (commentId) => {
                    await delCommentMut.mutateAsync(commentId);
                  }}
                />
              )}
            </div>

            {/* Sidebar */}
            {post && (
              <ArticleSidebar
                author={{
                  initials: post?.author?.username?.slice(0, 2).toUpperCase() || 'KB',
                  name: post?.author?.username || 'KevinBlog',
                  bio: post.author?.bio || '',
                  articles: post.author?._count?.posts,
                }}
                tocItems={post?.content ? extractToc(post.content) : []}
                relatedPosts={relatedPosts || []}
              />
            )}
          </div>
        </div>
      </main>

      <Footer />
      <ScrollToTop />
    </div>
  );
}
