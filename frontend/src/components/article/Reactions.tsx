import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart, Bookmark } from 'lucide-react';
import api from '../../services/api';
import type { Post } from '../../types';

type State = { liked: boolean; likes: number; favorite: boolean };
export default function Reactions({ post, userId }: { post: Post; userId?: string }) {
  const qc = useQueryClient();
  const key = ['reactions', post.id, userId];
  const url = '/posts/' + post.id + '/reactions';
  const state = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 0,
    queryFn: async () => (await api.get<{ data: State }>(url)).data.data,
  });
  const change = useMutation({
    mutationFn: async (kind: 'like' | 'favorite') =>
      (
        await api.put<{ data: State }>(url, {
          kind,
          active: kind === 'like' ? !state.data?.liked : !state.data?.favorite,
        })
      ).data.data,
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      qc.setQueryData(['post', post.slug], { ...post, likes: data.likes });
      void qc.invalidateQueries({ queryKey: ['my-favorites', userId] });
      void qc.invalidateQueries({ queryKey: ['my-posts'] });
    },
  });
  const style =
    'inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2 text-sm text-text-secondary aria-pressed:border-accent-cyan aria-pressed:text-accent-cyan disabled:opacity-60';
  return (
    <div className="mt-10 flex flex-wrap items-center gap-4">
      {userId ? (
        <>
          <button
            className={style}
            aria-pressed={!!state.data?.liked}
            disabled={!state.data || change.isPending}
            onClick={() => change.mutate('like')}
          >
            <Heart size={16} fill={state.data?.liked ? 'currentColor' : 'none'} /> {state.data?.liked ? '已赞' : '点赞'}{' '}
            {state.data?.likes ?? post.likes}
          </button>
          <button
            className={style}
            aria-pressed={!!state.data?.favorite}
            disabled={!state.data || change.isPending}
            onClick={() => change.mutate('favorite')}
          >
            <Bookmark size={16} fill={state.data?.favorite ? 'currentColor' : 'none'} />{' '}
            {state.data?.favorite ? '已收藏' : '收藏'}
          </button>
          {state.isError && <button onClick={() => void state.refetch()}>加载失败，重试</button>}
          {change.isError && <span role="alert">操作失败，请重试</span>}
        </>
      ) : (
        <Link className={style} to="/login">
          <Heart size={16} />
          {post.likes} 赞 · 登录后点赞、收藏或评论
        </Link>
      )}
    </div>
  );
}
