import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, X } from 'lucide-react';
import { useBlogTags, type CountedTag } from '../../hooks/useBlogQueries';

const VISIBLE_TAGS = 8;

export default function PopularTags({ tagId }: { tagId: string }) {
  const { data, isError, refetch } = useBlogTags();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const tags = data?.filter((tag) => tag._count.posts > 0) ?? [];
  const visible = tags.slice(0, VISIBLE_TAGS);
  const current = tags.find((tag) => tag.id === tagId);
  if (current && !visible.includes(current)) visible[VISIBLE_TAGS - 1] = current;
  const results = tags.filter((tag) => tag.name.toLowerCase().includes(query.trim().toLowerCase()));
  const link = (tag: CountedTag) => (
    <Link
      key={tag.id}
      to={tagId === tag.id ? '/#articles' : '/?tag=' + tag.id + '#articles'}
      aria-current={tagId === tag.id ? 'true' : undefined}
      title={tag.name + ' · ' + tag._count.posts + ' 篇文章'}
      onClick={() => dialog.current?.close()}
      className="hover:border-accent-cyan hover:text-accent-cyan aria-[current=true]:bg-accent-cyan/10 aria-[current=true]:border-accent-cyan aria-[current=true]:text-accent-cyan inline-flex max-w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-[#c7c7d7]"
    >
      <span className="truncate">{tag.name}</span>
      <span className="font-mono text-[#9999b3]">{tag._count.posts}</span>
    </Link>
  );

  return (
    <section className="card min-w-0 p-6" aria-label="热门标签">
      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
        <h4 className="before:bg-accent-cyan flex items-center gap-2 text-base font-bold before:h-[18px] before:w-1 before:rounded-sm">
          热门标签
        </h4>
        {tags.length > VISIBLE_TAGS && (
          <button
            type="button"
            onClick={() => dialog.current?.showModal()}
            aria-haspopup="dialog"
            className="text-accent-cyan flex items-center gap-1 text-xs hover:underline"
          >
            全部标签 {tags.length} <ChevronRight size={14} />
          </button>
        )}
      </div>
      {isError ? (
        <button className="text-accent-cyan text-sm" onClick={() => void refetch()}>
          标签加载失败，重试
        </button>
      ) : !tags.length ? (
        <p className="text-text-secondary text-sm">{data ? '暂无公开标签' : '正在加载…'}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">{visible.map(link)}</div>
      )}
      <dialog
        ref={dialog}
        onClose={() => setQuery('')}
        aria-labelledby="all-tags-title"
        className="text-text-primary m-auto w-[min(92vw,600px)] rounded-2xl border border-white/10 bg-[#14141e] p-6 shadow-2xl backdrop:bg-black/70"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="all-tags-title" className="text-lg font-bold">
            全部标签
          </h2>
          <button
            className="text-text-secondary p-1 hover:text-white"
            aria-label="关闭标签列表"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <input
          type="search"
          aria-label="搜索标签"
          placeholder="搜索标签"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="bg-bg-primary focus:border-accent-cyan mb-3 w-full rounded-lg border border-white/10 px-4 py-2 text-sm"
        />
        <p className="text-text-secondary mb-4 text-sm" aria-live="polite">
          共 {results.length} 个标签，按已发布文章数排序
        </p>
        <div className="grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-3">
          {results.map(link)}
        </div>
      </dialog>
    </section>
  );
}
