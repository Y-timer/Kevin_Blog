import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import type { Manuscript, User } from '../types';
import MarkdownRenderer from './article/MarkdownRenderer';
import { getApiErrorMessage } from '../utils/errors';

const labels = { DRAFT: '云端草稿', PENDING: '待审核', RETURNED: '已退回', PUBLISHED: '已发布' };
export default function Manuscripts({ user }: { user: User }) {
  const admin = user.role === 'ADMIN';
  const [queue, setQueue] = useState(false);
  const [preview, setPreview] = useState('');
  const [feedback, setFeedback] = useState('');
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['manuscripts', user.id, queue],
    staleTime: 0,
    queryFn: async () => (await api.get<{ data: Manuscript[] }>('/manuscripts' + (queue ? '/queue' : ''))).data.data,
  });
  const detail = useQuery({
    queryKey: ['preview', user.id, preview],
    enabled: !!preview,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => (await api.get<{ data: Manuscript }>('/manuscripts/' + preview)).data.data,
  });
  const action = useMutation({
    mutationFn: async ({ draft, approve }: { draft: Manuscript; approve?: boolean }) => {
      await api.post('/manuscripts/' + draft.id + (approve === undefined ? '/withdraw' : '/review'), {
        revision: draft.revision,
        approve,
      });
      return approve === undefined ? '已撤回，可继续编辑' : approve ? '已审核发布' : '稿件已退回作者';
    },
    onSuccess: (message) => {
      setPreview('');
      setFeedback(message);
      for (const key of [
        'manuscripts',
        'post',
        'posts',
        'related',
        'categories',
        'tags',
        'neighbors',
        'stats',
        'my-posts',
      ]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e) => {
      setFeedback(getApiErrorMessage(e, '操作失败，请刷新重试'));
      void list.refetch();
    },
  });
  const draft = detail.data;
  const reviewing = queue && admin;
  return (
    <section className="min-w-0">
      <div className="mb-5 flex flex-wrap items-center gap-5">
        <h2 className="text-xl font-bold">{reviewing ? '投稿审核' : '我的稿件'}</h2>
        {admin && (
          <button
            className="text-accent-cyan"
            onClick={() => {
              setPreview('');
              setFeedback('');
              setQueue(!queue);
            }}
          >
            {queue ? '我的稿件' : '投稿审核'}
          </button>
        )}
        <Link className="text-accent-cyan ml-auto" to="/editor">
          写文章
        </Link>
      </div>
      <p role="status" className="text-accent-cyan text-sm">
        {feedback}
      </p>
      {list.isLoading && '正在加载…'}
      {list.isError && <button onClick={() => void list.refetch()}>加载失败，重试</button>}
      {list.data?.length === 0 && (
        <p className="text-text-secondary py-6">
          {queue ? '暂无待审核稿件' : '暂无云端稿件，在编辑器中选择「保存到云端」可在这里继续编辑。'}
        </p>
      )}
      {list.data?.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-4 border-b border-white/10 py-5">
          <div className="min-w-36 flex-1 break-all">
            <h3>{d.title || '未命名稿件'}</h3>
            <small className="text-text-secondary">
              {d.author.username} · {d.postId ? '修订稿' : '新文章'} · {labels[d.state]} ·{' '}
              {new Date(d.updatedAt).toLocaleString('zh-CN')}
            </small>
          </div>
          {d.state === 'PENDING' ? (
            <>
              <button
                className="text-accent-cyan"
                onClick={() => {
                  setFeedback('');
                  setPreview(d.id);
                }}
              >
                查看稿件
              </button>
              {!queue && (
                <button disabled={action.isPending} onClick={() => action.mutate({ draft: d })}>
                  撤回
                </button>
              )}
            </>
          ) : (
            <Link className="text-accent-cyan" to={'/editor?draft=' + d.id}>
              继续编辑
            </Link>
          )}
        </div>
      ))}
      {preview && detail.isLoading && '正在加载正文…'}
      {preview && detail.isError && <button onClick={() => void detail.refetch()}>稿件已变化或加载失败，重试</button>}
      {preview && draft?.payload && (
        <article className="mt-6 break-words">
          <button className="float-right" onClick={() => setPreview('')}>
            收起
          </button>
          <h2 className="text-2xl font-bold">{draft.title}</h2>
          <p className="text-text-secondary my-3">
            {draft.author.username} · {draft.payload.category || '未分类'} · {draft.payload.tags.join(' / ')}
          </p>
          {draft.post && (
            <Link className="text-accent-cyan" target="_blank" to={'/post/' + draft.post.slug}>
              查看原文
            </Link>
          )}
          <p className="my-4">{draft.payload.excerpt}</p>
          <MarkdownRenderer content={draft.payload.content} />
          {reviewing && draft.state === 'PENDING' && (
            <div className="mt-6 flex gap-6">
              <button
                className="text-accent-cyan"
                disabled={action.isPending}
                onClick={() => {
                  if (window.confirm('确认公开当前预览版本？')) action.mutate({ draft, approve: true });
                }}
              >
                通过并发布
              </button>
              <button disabled={action.isPending} onClick={() => action.mutate({ draft, approve: false })}>
                退回修改
              </button>
            </div>
          )}
        </article>
      )}
    </section>
  );
}
