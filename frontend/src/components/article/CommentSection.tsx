import Avatar from '../common/Avatar';
import { useState } from 'react';
import type { Comment } from '../../types';
import { getApiErrorMessage } from '../../utils/errors';

interface CommentSectionProps {
  comments: Comment[];
  total?: number;
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  canLoadMore: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  onLoadMore: () => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onAdd: (content: string, parentId?: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
  currentUserId?: string;
  postAuthorId?: string;
}

// 组织评论层级：顶级 + 回复 map
function nestComments(all: Comment[]) {
  const top: Comment[] = [];
  const replies: Record<string, Comment[]> = {};
  all.forEach((c) => {
    if (c.parentId) {
      (replies[c.parentId] ??= []).push(c);
    } else {
      top.push(c);
    }
  });
  return { top, replies };
}

function DeleteCommentButton({ id, onDelete }: { id: string; onDelete: (id: string) => Promise<void> }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    if (!window.confirm('确定删除这条评论及其下方的全部回复？')) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(id);
    } catch (cause) {
      setError(getApiErrorMessage(cause, '删除评论失败，请重试'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="text-right">
      <button onClick={handleDelete} disabled={deleting} className="text-xs text-[#9090a8] hover:text-[#ff2d95]">
        {deleting ? '删除中...' : '删除'}
      </button>
      {error && (
        <p role="alert" className="text-xs text-[#ff2d95]">
          {error}
        </p>
      )}
    </div>
  );
}

function ReplyItem({
  comment,
  onDelete,
  canDelete,
  postAuthorId,
}: {
  comment: Comment;
  onDelete: (id: string) => Promise<void>;
  canDelete: boolean;
  postAuthorId?: string;
}) {
  return (
    <div className="relative mt-3 ml-12 rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] p-4">
      {/* 左边连接线装饰 */}
      <div className="absolute top-[18px] left-[-16px] h-3 w-3 rounded-bl border-b-2 border-l-2 border-[rgba(255,255,255,0.06)]" />
      <div className="mb-2 flex items-center gap-3">
        <Avatar name={comment.author.username} src={comment.author.avatar} size={32} />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <div className="text-text-primary flex items-center gap-1.5 text-[0.9rem] font-semibold">
            {comment.author.username}
            {comment.userId === postAuthorId && <span className="text-accent-purple text-[0.7rem]">作者</span>}
          </div>
          <div className="text-text-muted text-[0.76rem] font-(--font-mono)" style={{ fontFamily: 'var(--font-mono)' }}>
            {new Date(comment.createdAt).toLocaleString('zh-CN')}
          </div>
        </div>
        {canDelete && <DeleteCommentButton id={comment.id} onDelete={onDelete} />}
      </div>
      <p className="text-[0.9rem] leading-[1.7] break-all whitespace-pre-wrap text-[#c0c0ce]">{comment.content}</p>
    </div>
  );
}

function CommentItem({
  comment,
  replies,
  isAuthenticated,
  onAdd,
  onDelete,
  currentUserId,
  postAuthorId,
  isAdmin,
}: {
  comment: Comment;
  replies?: Comment[];
  isAuthenticated: boolean;
  onAdd: (content: string, parentId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  currentUserId?: string;
  postAuthorId?: string;
  isAdmin: boolean;
}) {
  const [showReply, setShowReply] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [repliesOpen, setRepliesOpen] = useState(true); // 子回复展开/收起

  const handleReply = async () => {
    if (!replyContent.trim() || submitting) return;
    setSubmitting(true);
    setReplyError('');
    try {
      await onAdd(replyContent.trim(), comment.id);
      setReplyContent('');
      setShowReply(false);
      setRepliesOpen(true);
    } catch (error) {
      setReplyError(getApiErrorMessage(error, '回复失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const replyCount = replies?.length || 0;

  return (
    <div className="card mb-4 px-6 py-5.5 transition-all duration-300 hover:border-[rgba(255,255,255,0.1)]">
      <div className="mb-3 flex items-center gap-3">
        <Avatar name={comment.author.username} src={comment.author.avatar} size={36} />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <div className="text-text-primary flex items-center gap-1.5 text-[0.92rem] font-semibold">
            {comment.author.username}
            {comment.userId === postAuthorId && <span className="text-accent-purple text-[0.7rem]">作者</span>}
          </div>
          <div className="text-text-muted text-[0.78rem] font-(--font-mono)" style={{ fontFamily: 'var(--font-mono)' }}>
            {new Date(comment.createdAt).toLocaleString('zh-CN')}
          </div>
        </div>
        {(isAdmin || currentUserId === comment.userId) && <DeleteCommentButton id={comment.id} onDelete={onDelete} />}
      </div>
      <p className="text-[0.92rem] leading-[1.7] break-all whitespace-pre-wrap text-[#c0c0ce]">{comment.content}</p>

      {/* Reply button + toggle */}
      <div className="mt-2 flex items-center gap-3">
        {isAuthenticated && (
          <button
            onClick={() => setShowReply(!showReply)}
            className="text-xs text-[#606078] transition-colors hover:text-[#00e5ff]"
          >
            {showReply ? '取消回复' : '回复'}
          </button>
        )}
        {replyCount > 0 && (
          <button
            onClick={() => setRepliesOpen(!repliesOpen)}
            className="text-xs text-[#606078] transition-colors hover:text-[#00e5ff]"
          >
            {repliesOpen ? '收起回复' : `展开 ${replyCount} 条回复`}
          </button>
        )}
      </div>

      {/* Reply form */}
      {showReply && (
        <div className="mt-3">
          <textarea
            disabled={submitting}
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            rows={2}
            maxLength={5000}
            aria-label={`回复 ${comment.author.username}`}
            placeholder={`回复 ${comment.author.username}...`}
            className="w-full resize-none rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-4 py-2.5 text-sm text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              onClick={() => setShowReply(false)}
              className="rounded-lg border border-[rgba(255,255,255,0.06)] bg-transparent px-4 py-1.5 text-xs text-[#9090a8] transition-all hover:border-[#00e5ff] hover:text-[#00e5ff]"
            >
              取消
            </button>
            <button
              onClick={handleReply}
              disabled={!replyContent.trim() || submitting}
              className="rounded-lg bg-gradient-to-r from-[#00e5ff] to-[#b44dff] px-4 py-1.5 text-xs font-semibold text-white transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.3)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? '提交中...' : '回复'}
            </button>
          </div>
          {replyError && (
            <p role="alert" className="text-xs text-[#ff2d95]">
              {replyError}
            </p>
          )}
        </div>
      )}

      {/* Nested replies —— 包裹在主评论卡片内部 */}
      {repliesOpen && replyCount > 0 && (
        <div className="mt-1">
          {replies!.map((r) => (
            <ReplyItem
              key={r.id}
              comment={r}
              onDelete={onDelete}
              canDelete={isAdmin || currentUserId === r.userId}
              postAuthorId={postAuthorId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CommentSection({
  comments,
  total,
  loading,
  loadFailed,
  onRetry,
  canLoadMore,
  loadingMore,
  loadMoreFailed,
  onLoadMore,
  isAuthenticated,
  isAdmin,
  onAdd,
  onDelete,
  currentUserId,
  postAuthorId,
}: CommentSectionProps) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ message: string; error: boolean }>();
  const { top, replies } = nestComments(comments);

  const handleSubmit = async () => {
    if (!content.trim() || submitting) return;
    setSubmitting(true);
    setSubmitFeedback(undefined);
    try {
      await onAdd(content.trim());
      setContent('');
      setSubmitFeedback({ message: canLoadMore ? '评论已发表，继续加载可查看最新评论' : '评论已发表', error: false });
    } catch (error) {
      setSubmitFeedback({ message: getApiErrorMessage(error, '评论发表失败，请重试'), error: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mb-12" id="comments">
      <h2 className="border-accent-cyan mb-7 border-l-[3px] pl-4 text-[1.3rem] font-bold">
        评论{total === undefined ? '' : ` (${total})`}
      </h2>

      {isAuthenticated && (
        <div className="card mb-5 p-5">
          <textarea
            disabled={submitting}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            maxLength={5000}
            aria-label="评论内容"
            placeholder="写下你的评论..."
            className="w-full resize-none rounded-lg border border-[rgba(255,255,255,0.06)] bg-[#111118] px-4 py-3 text-sm text-[#e0e0e8] transition-all outline-none placeholder:text-[#606078] focus:border-[#00e5ff] focus:shadow-[0_0_16px_rgba(0,229,255,0.15)]"
          />
          <div className="mt-3 flex items-center justify-between">
            <span className="text-text-secondary text-xs">{content.length} / 5000</span>
            <button
              onClick={handleSubmit}
              disabled={!content.trim() || submitting}
              className="rounded-lg bg-gradient-to-r from-[#00e5ff] to-[#b44dff] px-5 py-2 text-sm font-semibold text-white transition-all hover:shadow-[0_0_20px_rgba(0,229,255,0.3)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? '提交中...' : '发表评论'}
            </button>
          </div>
          {submitFeedback && (
            <p
              role={submitFeedback.error ? 'alert' : 'status'}
              className={submitFeedback.error ? 'text-sm text-[#ff2d95]' : 'text-accent-cyan text-sm'}
            >
              {submitFeedback.message}
            </p>
          )}
        </div>
      )}

      {loading && (
        <p role="status" className="py-8 text-center text-sm">
          正在加载评论…
        </p>
      )}
      {loadFailed && (
        <p role="alert" className="py-8 text-center text-sm">
          评论加载失败。
          <button className="text-accent-cyan" onClick={onRetry}>
            重试
          </button>
        </p>
      )}
      {total === 0 && <p className="py-8 text-center text-sm text-[#9090a8]">暂无评论</p>}

      {top.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          replies={replies[comment.id]}
          isAuthenticated={isAuthenticated}
          isAdmin={isAdmin}
          onAdd={onAdd}
          onDelete={onDelete}
          currentUserId={currentUserId}
          postAuthorId={postAuthorId}
        />
      ))}
      {canLoadMore && (
        <button
          onClick={onLoadMore}
          disabled={loadingMore}
          className="text-accent-cyan mx-auto block text-sm disabled:opacity-50"
        >
          {loadingMore ? '加载中…' : loadMoreFailed ? '加载失败，重试' : '加载更多评论'}
        </button>
      )}
    </section>
  );
}
