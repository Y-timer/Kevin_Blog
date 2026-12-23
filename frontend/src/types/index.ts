/**
 * 全局 TypeScript 类型定义
 *
 * 与后端 Prisma schema 保持一致，用于前后端接口对接和组件 props 类型约束
 *
 * 关键类型：
 * - User/Post/Category/Tag/Comment —— 与数据库模型一一对应
 * - AuthResponse —— 登录/注册接口返回的双 Token + 用户信息
 * - Pagination —— 分页数据的标准格式 { page, pageSize, total, totalPages }
 * - LoginInput/RegisterInput —— 表单收集的数据结构
 */

export interface User {
  id: string;
  username: string;
  email: string;
  avatar?: string;
  bio?: string;
  role: 'USER' | 'ADMIN';
  emailVerified?: boolean;
  createdAt: string;
}

export interface Post {
  id: string;
  title: string;
  slug: string;
  content: string;
  coverImage?: string;
  excerpt?: string;
  published: boolean;
  views: number;
  likes: number;
  authorId: string;
  author?: User & { _count?: { posts: number } };
  categoryId?: string;
  category?: Category;
  tags?: Tag[];
  createdAt: string;
  updatedAt: string;
}

export type PostSummary = Omit<Post, 'content'> & { readingMinutes: number };

export interface Category {
  id: string;
  name: string;
  slug: string;
  _count?: { posts: number };
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

export interface Comment {
  id: string;
  content: string;
  postId: string;
  userId: string;
  parentId: string | null;
  author: Pick<User, 'id' | 'username' | 'avatar'>;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

/** 登录第一阶段：开启邮箱二次校验时只返回这些字段，不带 Token */
export interface EmailCodeChallenge {
  requiresEmailCode: true;
  email: string;
  expiresInMinutes: number;
  resendCooldownSeconds: number;
}

export type LoginResponse = AuthResponse | EmailCodeChallenge;

export function isEmailCodeChallenge(res: LoginResponse): res is EmailCodeChallenge {
  return (res as EmailCodeChallenge).requiresEmailCode === true;
}

/** 邮箱验证码用途，与后端保持一致 */
export type EmailCodePurpose = 'REGISTER' | 'EMAIL_VERIFY' | 'LOGIN_2FA';

export interface ApiResponse<T> {
  data: T;
  message?: string;
  pagination?: Pagination;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
// 登录输入接口
export interface LoginInput {
  email: string;
  password: string;
}

// 注册输入接口
export interface RegisterInput {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface Manuscript {
  id: string;
  title: string;
  state: 'DRAFT' | 'PENDING' | 'RETURNED' | 'PUBLISHED';
  revision: number;
  updatedAt: string;
  author: { username: string };
  postId: string | null;
  post?: { slug: string; createdAt?: string };
  payload?: { title: string; category: string; tags: string[]; excerpt: string; content: string };
}
