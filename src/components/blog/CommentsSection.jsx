import { useState } from 'react';
import { MessageSquare, Reply, Trash2, ShieldCheck } from 'lucide-react';
import { useComments, useAddComment } from '../../hooks/useQueries';
import { useAppStore } from '../../store/useAppStore';
import { apiRequest } from '../../lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar } from '../ui/Card';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';

export function CommentsSection({ postId }) {
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const qc = useQueryClient();

  const { data, isLoading } = useComments(postId);
  const addComment = useAddComment(postId);

  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');

  const comments = data?.comments || [];
  const rootComments = comments.filter((c) => !c.parent_id);
  const repliesByParent = comments.reduce((acc, c) => {
    if (c.parent_id) {
      acc[c.parent_id] = acc[c.parent_id] || [];
      acc[c.parent_id].push(c);
    }
    return acc;
  }, {});

  const submitComment = async (e, parentId = null) => {
    e.preventDefault();
    const text = parentId ? replyBody : body;
    if (!text.trim()) return;
    try {
      const res = await addComment.mutateAsync({ body: text, parent_id: parentId });
      if (res?.comment?.moderation_status === 'pending') {
        addToast('Comment queued for moderation review', 'info');
      } else {
        addToast('Comment added!', 'success');
      }
      if (parentId) {
        setReplyBody('');
        setReplyTo(null);
      } else {
        setBody('');
      }
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDelete = async (commentId) => {
    try {
      await apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['comments', postId] });
      addToast('Comment deleted', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const renderComment = (comment, isReply = false) => (
    <div
      key={comment.id}
      className={`${isReply ? 'ml-10 mt-3 pl-4 border-l-2 border-slate-200 dark:border-slate-800' : 'py-4 border-b border-slate-100 dark:border-slate-800'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Avatar src={comment.author_avatar} name={comment.author_name} size="sm" />
          <div>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {comment.author_name}
            </span>
            <span className="text-xs text-slate-400 ml-2">
              {new Date(comment.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>
        {user?.id === comment.user_id && (
          <button
            onClick={() => handleDelete(comment.id)}
            className="text-slate-400 hover:text-rose-500 p-1"
            title="Delete comment"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        {comment.body}
      </p>

      {!isReply && user && (
        <button
          onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600"
        >
          <Reply className="h-3 w-3" />
          Reply
        </button>
      )}

      {replyTo === comment.id && (
        <form onSubmit={(e) => submitComment(e, comment.id)} className="mt-3 flex gap-2">
          <input
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder={`Reply to ${comment.author_name}...`}
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
          />
          <Button type="submit" size="sm" loading={addComment.isPending}>
            Reply
          </Button>
        </form>
      )}

      {(repliesByParent[comment.id] || []).map((reply) => renderComment(reply, true))}
    </div>
  );

  return (
    <section className="mt-12 pt-8 border-t border-[#E6E2DA] dark:border-[#24262C]">
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-serif font-semibold text-xl text-[#141413] dark:text-[#F2F0EC] flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#C2410C]" />
          Discussion ({comments.length})
        </h3>
        <span className="inline-flex items-center gap-1 text-xs text-[#8A867E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#065F46] dark:text-[#6EE7B7]" />
          AI Moderated
        </span>
      </div>

      {user ? (
        <form onSubmit={(e) => submitComment(e, null)} className="mb-6 space-y-3">
          <Textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share your thoughts or ask the author a question..."
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={addComment.isPending} disabled={!body.trim()}>
              Post Comment
            </Button>
          </div>
        </form>
      ) : (
        <p className="mb-6 text-sm text-[#5C5A55] dark:text-[#A3A098] bg-[#F2EFE9] dark:bg-[#141518] p-4 rounded-xl border border-[#E6E2DA] dark:border-[#24262C]">
          Sign in to join the discussion.
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading comments...</p>
      ) : rootComments.length === 0 ? (
        <p className="text-sm text-slate-500">No comments yet. Start the conversation!</p>
      ) : (
        <div>{rootComments.map((c) => renderComment(c))}</div>
      )}
    </section>
  );
}
