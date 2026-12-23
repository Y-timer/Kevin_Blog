import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getPosts, getCategories } from '../../services/post';
import api, { apiBaseUrl } from '../../services/api';
import { useState } from 'react';
import type { Category, Tag } from '../../types';

interface SidebarProps {
  onCategoryClick?: (categoryId: string, categoryName: string) => void;
  search: string;
  tagId: string;
  activeCategoryId?: string;
  onSearch?: (query: string) => void;
}

const categoryColors = ['#00e5ff', '#00ff88', '#ff2d95', '#ff6d3a', '#b44dff', '#ffcc00', '#00ffcc', '#ff8800'];

export default function Sidebar({ search, tagId, onCategoryClick, activeCategoryId, onSearch }: SidebarProps) {
  const [searchInput, setSearchInput] = useState(search);

  const { data: recentData } = useQuery({
    queryKey: ['posts', { search: '', categoryId: '', tagId: '', page: 1 }],
    queryFn: () => getPosts({ page: 1, pageSize: 20 }),
    staleTime: 60 * 1000,
  });
  const recentPosts = recentData?.data?.slice(0, 5) || [];

  // 从 API 加载分类数据（含 ID）
  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => getCategories(),
    staleTime: 5 * 60 * 1000,
  });
  const categories = (catData || []).map((c, index) => ({
    ...c,
    color: categoryColors[index % categoryColors.length],
  }));

  // 从 API 加载标签列表
  const { data: tagData } = useQuery({
    queryKey: ['tags'],
    queryFn: () => api.get<{ data: Tag[] }>('/tags').then((r) => r.data.data || []),
    staleTime: 5 * 60 * 1000,
  });

  const handleSearch = () => {
    onSearch?.(searchInput.trim());
  };

  return (
    <aside className="flex min-w-0 flex-col gap-7">
      {/* 搜索框 */}
      {onSearch && (
        <div className="card p-6">
          <h4 className="mb-[18px] flex items-center gap-2 border-b border-[rgba(255,255,255,0.06)] pb-3 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm before:bg-[#00e5ff] before:content-['']">
            搜索文章
          </h4>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="搜索文章关键词"
              maxLength={200}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              placeholder="输入关键词..."
              className="min-w-0 flex-1 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-3.5 py-2.5 text-sm text-[#e0e0e8] transition-all outline-none focus:border-[#00e5ff] focus:shadow-[0_0_12px_rgba(0,229,255,0.12)]"
            />
            <button
              onClick={handleSearch}
              className="rounded-lg bg-gradient-to-r from-[#00e5ff] to-[#b44dff] px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-white transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.3)]"
            >
              搜索
            </button>
          </div>
        </div>
      )}

      {/* About author */}
      <div id="about" className="card p-6">
        <h4 className="mb-[18px] flex items-center gap-2 border-b border-[rgba(255,255,255,0.06)] pb-3 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm before:bg-[#00e5ff] before:content-['']">
          关于作者
        </h4>
        <p className="text-[0.9rem] leading-relaxed text-[#9090a8]">
          一个前端想做
          <span className="font-semibold text-[#00e5ff]"> 全栈 </span>， 全栈又想搞
          <span className="font-semibold text-[#00e5ff]"> AI </span>
          的折腾型选手。 研究技术、开发应用、尝试各种新东西， 主打一个什么都想试试，什么都还得学学。
        </p>
      </div>

      {/* Categories */}
      <div id="categories" className="card p-6">
        <h4 className="mb-[18px] flex items-center gap-2 border-b border-[rgba(255,255,255,0.06)] pb-3 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm before:bg-[#00e5ff] before:content-['']">
          文章分类
        </h4>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onCategoryClick?.('', '全部')}
            className={`cursor-pointer rounded-2xl border-2 px-3.5 py-1.5 text-xs font-bold transition-all ${!activeCategoryId ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.06)] text-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.08)]' : 'border-[rgba(255,255,255,0.06)] text-[#9090a8] hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.06)] hover:text-[#00e5ff] hover:shadow-[0_0_12px_rgba(0,229,255,0.08)]'}`}
          >
            全部
          </button>
          {categories.map((cat: Category & { color: string }) => (
            <button
              key={cat.id}
              onClick={() => onCategoryClick?.(cat.id, cat.name)}
              className={`cursor-pointer rounded-2xl border-2 px-3.5 py-1.5 text-xs font-bold transition-all ${activeCategoryId === cat.id ? 'border-[#00e5ff] bg-[rgba(0,229,255,0.06)] text-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.08)]' : 'border-[rgba(255,255,255,0.06)] text-[#9090a8] hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.06)] hover:text-[#00e5ff] hover:shadow-[0_0_12px_rgba(0,229,255,0.08)]'}`}
            >
              {cat.name} ({cat._count?.posts || 0})
            </button>
          ))}
        </div>
      </div>

      {/* Recent posts */}
      <div className="card p-6">
        <h4 className="mb-[18px] flex items-center gap-2 border-b border-[rgba(255,255,255,0.06)] pb-3 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm before:bg-[#00e5ff] before:content-['']">
          近期文章
        </h4>
        <ul className="flex flex-col gap-3.5">
          {recentPosts.map((post) => (
            <li key={post.id}>
              <Link
                to={`/post/${post.slug}`}
                className="flex flex-col gap-1 rounded-lg px-3 py-2.5 text-[0.9rem] text-[#9090a8] transition-all hover:bg-[rgba(0,229,255,0.04)] hover:text-[#e0e0e8]"
              >
                {post.title}
                <span
                  className="text-[0.74rem] font-[var(--font-mono)] text-[#606078]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {new Date(post.createdAt).toLocaleDateString('zh-CN')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Tag cloud */}
      <div className="card p-6">
        <h4 className="mb-[18px] flex items-center gap-2 border-b border-[rgba(255,255,255,0.06)] pb-3 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm before:bg-[#00e5ff] before:content-['']">
          标签云
        </h4>
        <div className="flex flex-wrap gap-2">
          {(tagData || []).map((tag) => (
            <Link
              key={tag.id}
              aria-current={tagId === tag.id ? 'true' : undefined}
              to={tagId === tag.id ? '/#articles' : `/?tag=${tag.id}#articles`}
              className="aria-current:text-accent-cyan aria-current:border-accent-cyan rounded-2xl border border-[rgba(255,255,255,0.06)] px-3.5 py-1.5 text-xs text-[#9090a8] transition-all hover:border-[#00e5ff] hover:bg-[rgba(0,229,255,0.06)] hover:text-[#00e5ff] hover:shadow-[0_0_12px_rgba(0,229,255,0.08)]"
            >
              {tag.name}
            </Link>
          ))}
        </div>
      </div>

      <a className="card p-5 text-center text-sm" href={apiBaseUrl + '/rss.xml'}>
        通过 RSS 订阅最新文章 ↗
      </a>
    </aside>
  );
}
