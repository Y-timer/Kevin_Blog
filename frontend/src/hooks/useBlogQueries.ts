import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import { getPosts } from '../services/post';
import type { Tag } from '../types';

export const HOME_PAGE_SIZE = 6;

export function useHomePosts({ page = 1, search = '', categoryId = '', tagId = '' } = {}) {
  const params = {
    page,
    pageSize: HOME_PAGE_SIZE,
    search: search || undefined,
    categoryId: categoryId || undefined,
    tagId: tagId || undefined,
  };
  return useQuery({
    queryKey: ['posts', params],
    queryFn: () => getPosts(params),
    staleTime: 60_000,
  });
}

export type CountedTag = Tag & { _count: { posts: number } };

export function useBlogTags() {
  return useQuery({
    queryKey: ['tags'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CountedTag[] }>('/tags');
      return data.data.sort((a, b) => b._count.posts - a._count.posts || a.name.localeCompare(b.name, 'zh-CN'));
    },
    staleTime: 300_000,
  });
}
