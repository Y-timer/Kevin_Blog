import { useEffect, useRef, useState } from 'react';
import Manuscripts from '../components/Manuscripts';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, Lock, FileText, Heart, LogOut, Camera, Loader2 } from 'lucide-react';
import ParticleBackground from '../components/layout/ParticleBackground';
import Footer from '../components/layout/Footer';
import ScrollToTop from '../components/layout/ScrollToTop';
import Avatar from '../components/common/Avatar';
import { useAuthStore } from '../store/authStore';
import { getMe, logout as logoutApi } from '../services/auth';
import { uploadAvatar } from '../services/upload';
import { prepareAvatar, validateAvatarFile } from '../utils/image';
import api from '../services/api';
import type { Post } from '../types';
import { getApiErrorMessage } from '../utils/errors';

const tabs = [
  { key: 'profile', label: '个人资料', icon: User },
  { key: 'password', label: '修改密码', icon: Lock },
  { key: 'posts', label: '我的文章', icon: FileText },
  { key: 'drafts', label: '稿件箱', icon: FileText },
  { key: 'favorites', label: '我的收藏', icon: Heart },
] as const;
type TabKey = (typeof tabs)[number]['key'];

const profileSchema = z.object({
  username: z.string().min(2, '用户名至少2个字符').max(20),
  bio: z.string().max(200).optional(),
});
type ProfileForm = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, '请输入原密码'),
    newPassword: z.string().min(8, '新密码至少8位'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: '两次密码不一致', path: ['confirmPassword'] });
type PasswordForm = z.infer<typeof passwordSchema>;

export default function UserCenterPage() {
  const [params, setParams] = useSearchParams();
  const activeTab: TabKey = tabs.find((tab) => tab.key === params.get('tab'))?.key ?? 'profile';
  const setActiveTab = (tab: TabKey) => setParams({ tab });
  const [profileMsg, setProfileMsg] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const authLogout = useAuthStore((s) => s.logout);
  const setStoreUser = useAuthStore((s) => s.setUser);
  const accountId = useAuthStore((s) => s.user?.id);

  // 头像上传：本地预览 + 上传状态 + 结果提示
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // blob 预览用完要释放，避免内存泄漏
  useEffect(() => {
    return () => {
      if (avatarPreview?.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const { data: user } = useQuery({
    queryKey: ['me', accountId],
    queryFn: getMe,
    enabled: !!accountId,
    staleTime: 30 * 1000,
  });

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    values: { username: user?.username || '', bio: user?.bio || '' },
  });
  const passwordForm = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });

  const postsQuery = useQuery({
    queryKey: ['my-posts', accountId],
    queryFn: async () => {
      const r = await api.get<{ data: Post[] }>('/auth/posts');
      return r.data.data;
    },
    enabled: !!accountId && activeTab === 'posts',
  });

  const favoritesQuery = useQuery({
    queryKey: ['my-favorites', accountId],
    queryFn: async () => {
      const r = await api.get<{ data: Post[] }>('/auth/favorites');
      return r.data.data;
    },
    enabled: !!accountId && activeTab === 'favorites',
  });

  const profileMut = useMutation({
    mutationFn: (data: ProfileForm) => api.put('/auth/profile', data),
    onSuccess: () => {
      setProfileMsg('资料已更新');
      qc.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e) => setProfileMsg(getApiErrorMessage(e, '更新失败')),
  });

  const passwordMut = useMutation({
    mutationFn: (data: PasswordForm) =>
      api.put('/auth/password', { oldPassword: data.oldPassword, newPassword: data.newPassword }),
    onSuccess: () => {
      setPasswordMsg('密码修改成功');
      passwordForm.reset();
    },
    onError: (e) => setPasswordMsg(getApiErrorMessage(e, '修改失败')),
  });

  const openAvatarPicker = () => {
    if (avatarUploading) return;
    avatarInputRef.current?.click();
  };

  /** 选图 → 本地预览 → 压缩 → 上传 → 同步 store 与查询缓存 */
  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 清空 value，否则连续选同一张图不会触发 change
    event.target.value = '';
    if (!file) return;

    const invalid = validateAvatarFile(file);
    if (invalid) {
      setAvatarMsg(invalid);
      return;
    }

    setAvatarMsg('');
    setAvatarUploading(true);
    setAvatarPreview(URL.createObjectURL(file));

    try {
      const prepared = await prepareAvatar(file);
      const updated = await uploadAvatar(prepared);
      setStoreUser(updated);
      await qc.invalidateQueries({ queryKey: ['me'] });
      setAvatarPreview(updated.avatar || null);
      setAvatarMsg('头像已更新');
    } catch (e) {
      setAvatarPreview(null);
      setAvatarMsg(getApiErrorMessage(e, '头像上传失败，请重试'));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutApi(localStorage.getItem('refreshToken') || '');
    } catch {
      localStorage.removeItem('refreshToken');
    }
    authLogout();
    navigate('/');
  };

  return (
    <div style={{ minHeight: '100vh', position: 'relative', zIndex: 1 }}>
      <ParticleBackground />

      {/* 顶部导航栏 */}
      <nav className="glass border-border-subtle fixed top-0 right-0 left-0 z-100 border-b">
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
          <div className="flex items-center gap-3">
            <Link to="/" className="text-text-secondary hover:text-accent-cyan text-sm font-bold transition-colors">
              返回首页
            </Link>
            <button
              onClick={handleLogout}
              className="text-text-secondary hover:text-accent-pink ml-5 flex items-center gap-1 text-sm font-bold transition-colors"
            >
              <LogOut size={14} /> 退出
            </button>
          </div>
        </div>
      </nav>

      <main style={{ paddingTop: '64px' }}>
        <div style={{ maxWidth: '1024px', margin: '0 auto', padding: '0 24px' }} className="py-10">
          {/* 用户介绍卡片 */}
          <div className="card mt-6 mb-8 flex flex-col items-center gap-6 p-8 sm:flex-row sm:items-start">
            {/* 头像：点击即可更换，悬浮出现遮罩提示 */}
            <div className="relative flex-shrink-0">
              <button
                type="button"
                onClick={openAvatarPicker}
                disabled={avatarUploading}
                aria-label="点击更换头像"
                title="点击更换头像"
                className="group relative block h-20 w-20 overflow-hidden rounded-full ring-1 ring-[rgba(0,229,255,0.25)] transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.25)] hover:ring-[rgba(0,229,255,0.7)] disabled:cursor-wait"
              >
                <Avatar
                  src={avatarPreview ?? user?.avatar}
                  name={user?.username}
                  size={80}
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-[rgba(10,10,15,0.72)] opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera size={18} className="text-[#00e5ff]" />
                  <span className="text-[0.62rem] tracking-wide text-[#e0e0e8]">更换</span>
                </span>
                {avatarUploading && (
                  <span className="absolute inset-0 flex items-center justify-center bg-[rgba(10,10,15,0.75)]">
                    <Loader2 size={20} className="animate-spin text-[#00e5ff]" />
                  </span>
                )}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <h1 className="mb-1 text-2xl font-bold text-[#e0e0e8]">{user?.username || '...'}</h1>
              <p className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm text-[#606078] sm:justify-start">
                {user?.email}
                {user &&
                  (user.emailVerified ? (
                    <span className="rounded-md border border-[rgba(0,229,255,0.15)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[0.68rem] text-[#00e5ff]">
                      已验证
                    </span>
                  ) : (
                    <Link
                      to="/verify-email"
                      className="rounded-md border border-[rgba(255,45,149,0.25)] bg-[rgba(255,45,149,0.08)] px-1.5 py-0.5 text-[0.68rem] text-[#ff2d95] transition-colors hover:bg-[rgba(255,45,149,0.16)]"
                    >
                      未验证，去验证
                    </Link>
                  ))}
              </p>
              <p className="max-w-lg text-sm leading-relaxed text-[#9090a8]">{user?.bio || '暂无个人简介'}</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span
                  className="inline-block rounded-lg border border-[rgba(0,229,255,0.15)] bg-[rgba(0,229,255,0.08)] px-3 py-1 font-mono text-xs text-[#00e5ff]"
                  style={{ fontFamily: 'var(--font-mono)', fontWeight: 'bold' }}
                >
                  {user?.role === 'ADMIN' ? '管理员' : '用户'}
                </span>
                <button
                  type="button"
                  onClick={openAvatarPicker}
                  disabled={avatarUploading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] px-3 py-1 text-xs font-medium text-[#9090a8] transition-all hover:border-[rgba(0,229,255,0.3)] hover:bg-[rgba(0,229,255,0.06)] hover:text-[#00e5ff] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {avatarUploading ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                  {avatarUploading ? '上传中...' : user?.avatar ? '更换头像' : '上传头像'}
                </button>
              </div>
              {avatarMsg && (
                <p
                  className={`mt-2 text-xs ${avatarMsg.includes('失败') || avatarMsg.includes('仅支持') || avatarMsg.includes('不能超过') ? 'text-[#ff2d95]' : 'text-[#00ff88]'}`}
                >
                  {avatarMsg}
                </p>
              )}
            </div>
          </div>

          {/* 标签 */}
          <div className="mb-8 flex gap-1 overflow-x-auto border-b border-[rgba(255,255,255,0.06)]">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`-mb-[1px] flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-bold font-medium whitespace-nowrap transition-all ${activeTab === tab.key ? 'border-[#00e5ff] text-[#00e5ff]' : 'border-transparent text-[#606078] hover:text-[#9090a8]'}`}
              >
                <tab.icon size={16} /> {tab.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="card mb-10 p-8">
            {activeTab === 'drafts' && user && <Manuscripts key={user.id} user={user} />}
            {activeTab === 'profile' && (
              <form onSubmit={profileForm.handleSubmit((d) => profileMut.mutate(d))} className="max-w-md">
                <h2 className="mb-6 text-lg font-bold text-[#e0e0e8]">编辑个人资料</h2>
                <div className="flex flex-col gap-4">
                  <div>
                    <label className="mb-1.5 block text-[0.82rem] font-semibold text-[#9090a8]">用户名</label>
                    <input
                      {...profileForm.register('username')}
                      className="w-full rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-4 py-3 text-sm text-[#e0e0e8] transition-all outline-none focus:border-[#00e5ff] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                    />
                    {profileForm.formState.errors.username && (
                      <p className="mt-1 text-xs text-[#ff2d95]">{profileForm.formState.errors.username.message}</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[0.82rem] font-semibold text-[#9090a8]">个人简介</label>
                    <textarea
                      {...profileForm.register('bio')}
                      rows={3}
                      className="w-full resize-none rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-4 py-3 text-sm text-[#e0e0e8] transition-all outline-none focus:border-[#00e5ff] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                    />
                  </div>
                  {profileMsg && (
                    <p className={`text-sm ${profileMsg.includes('失败') ? 'text-[#ff2d95]' : 'text-[#00ff88]'}`}>
                      {profileMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={profileMut.isPending}
                    className="rounded-lg bg-gradient-to-r from-[#00e5ff] to-[#b44dff] px-6 py-3 font-semibold text-white transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.3)] disabled:opacity-60"
                  >
                    保存修改
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'password' && (
              <form onSubmit={passwordForm.handleSubmit((d) => passwordMut.mutate(d))} className="max-w-md">
                <h2 className="mb-6 text-lg font-bold text-[#e0e0e8]">修改密码</h2>
                <div className="flex flex-col gap-4">
                  {(['oldPassword', 'newPassword', 'confirmPassword'] as const).map((field) => (
                    <div key={field}>
                      <label className="mb-1.5 block text-[0.82rem] font-semibold text-[#9090a8]">
                        {field === 'oldPassword' ? '原密码' : field === 'newPassword' ? '新密码' : '确认新密码'}
                      </label>
                      <input
                        type="password"
                        {...passwordForm.register(field)}
                        className="w-full rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-4 py-3 text-sm text-[#e0e0e8] transition-all outline-none focus:border-[#00e5ff] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
                      />
                      {passwordForm.formState.errors[field] && (
                        <p className="mt-1 text-xs text-[#ff2d95]">{passwordForm.formState.errors[field]?.message}</p>
                      )}
                    </div>
                  ))}
                  {passwordMsg && (
                    <p
                      className={`text-sm ${passwordMsg.includes('失败') || passwordMsg.includes('错误') ? 'text-[#ff2d95]' : 'text-[#00ff88]'}`}
                    >
                      {passwordMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={passwordMut.isPending}
                    className="rounded-lg bg-gradient-to-r from-[#00e5ff] to-[#b44dff] px-6 py-3 font-semibold text-white transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.3)] disabled:opacity-60"
                  >
                    修改密码
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'posts' && (
              <div>
                <h2 className="mb-6 text-lg font-bold text-[#e0e0e8]">我的文章</h2>
                {postsQuery.isLoading && <p className="text-sm text-[#606078]">加载中...</p>}
                {postsQuery.data?.length === 0 && <p className="text-sm text-[#606078]">暂无文章</p>}
                <div className="flex flex-col gap-3">
                  {postsQuery.data?.map((post) => (
                    <Link
                      key={post.id}
                      to={`/${post.published ? 'post' : 'editor'}/${post.slug}`}
                      className="card group flex items-center justify-between p-4 transition-all hover:border-[rgba(0,229,255,0.2)] hover:bg-[#1a1a28]"
                    >
                      <div>
                        <div className="mb-1 flex items-center gap-2">
                          <span className="text-sm font-medium text-[#e0e0e8] transition-colors group-hover:text-[#00e5ff]">
                            {post.title}
                          </span>
                          {!post.published && (
                            <span className="rounded bg-[rgba(255,45,149,0.1)] px-2 py-0.5 text-[0.7rem] text-[#ff2d95]">
                              草稿
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[#606078]">
                          {new Date(post.createdAt).toLocaleDateString('zh-CN')} · {post.views} 阅读 · {post.likes} 赞
                        </span>
                      </div>
                      <span className="text-xs text-[#606078] transition-colors group-hover:text-[#00e5ff]">
                        &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'favorites' && (
              <div>
                <h2 className="mb-6 text-lg font-bold text-[#e0e0e8]">我的收藏</h2>
                {favoritesQuery.isError && (
                  <button onClick={() => void favoritesQuery.refetch()}>收藏加载失败，点击重试</button>
                )}
                {favoritesQuery.isLoading && <p className="text-sm text-[#606078]">加载中...</p>}
                {favoritesQuery.data?.length === 0 && <p className="text-sm text-[#606078]">暂无收藏</p>}
                <div className="flex flex-col gap-3">
                  {favoritesQuery.data?.map((post) => (
                    <Link
                      key={post.id}
                      to={`/post/${post.slug}`}
                      className="card group flex items-center justify-between p-4 transition-all hover:border-[rgba(0,229,255,0.2)] hover:bg-[#1a1a28]"
                    >
                      <div>
                        <span className="text-sm font-medium text-[#e0e0e8] transition-colors group-hover:text-[#00e5ff]">
                          {post.title}
                        </span>
                        <div className="mt-1 text-xs text-[#606078]">
                          {post.author?.username} · {new Date(post.createdAt).toLocaleDateString('zh-CN')}
                        </div>
                      </div>
                      <Heart size={14} className="text-[#ff2d95]" fill="#ff2d95" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
      <ScrollToTop />
    </div>
  );
}
