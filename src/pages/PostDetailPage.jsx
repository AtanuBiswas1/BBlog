import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  Heart,
  Bookmark,
  Volume2,
  Lock,
  Edit3,
  Trash2,
  MessageSquare,
  Loader2,
  FileText,
  Share2,
} from 'lucide-react';
import {
  usePost,
  useDeletePost,
  useToggleLike,
  useToggleBookmark,
  useRelatedPosts,
} from '../hooks/useQueries';
import { useAppStore } from '../store/useAppStore';
import { apiRequest } from '../lib/api';
import { Avatar, Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Feedback';
import { CommentsSection } from '../components/blog/CommentsSection';

export function PostDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const setRagChatOpen = useAppStore((s) => s.setRagChatOpen);

  const { data, isLoading, error } = usePost(slug);
  const post = data?.post;

  const { data: relatedData } = useRelatedPosts(post?.id);
  const likeMutation = useToggleLike(slug);
  const bookmarkMutation = useToggleBookmark(slug);
  const deleteMutation = useDeletePost();

  const [aiMode, setAiMode] = useState(null);
  const [aiSummary, setAiSummary] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const [audioUrl, setAudioUrl] = useState('');
  const [audioLoading, setAudioLoading] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  useEffect(() => {
    if (!post?.id || post.is_locked) return;
    let sent = false;
    const onScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 0) {
        setReadProgress(Math.min(100, Math.round((window.scrollY / maxScroll) * 100)));
      }
      if (sent) return;
      const scrolled = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight > 0 && scrolled / docHeight > 0.85) {
        sent = true;
        apiRequest(`/api/posts/${post.id}/read-complete`, { method: 'POST' }).catch(() => {});
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [post?.id, post?.is_locked]);

  useEffect(() => {
    if (post?.audio_url) setAudioUrl(post.audio_url);
    if (post?.ai_summary) {
      setAiSummary(post.ai_summary);
      setAiMode('tldr');
    }
  }, [post?.id, post?.audio_url, post?.ai_summary]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 space-y-6">
        <Skeleton className="h-12 w-4/5" />
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h2 className="font-serif text-3xl font-semibold">Essay not found</h2>
        <Button className="mt-5" onClick={() => navigate('/')}>
          Return to Journal
        </Button>
      </div>
    );
  }

  const isAuthor = user?.id === post.author_id;
  const sanitizedHtml = DOMPurify.sanitize(post.content || '');

  const handleSummary = async (mode) => {
    if (!user) {
      setAiMode(mode);
      setAiSummary('Sign in to generate live summaries, plain-English explanations, and audio narration.');
      addToast('Sign in to generate summaries', 'info');
      return;
    }
    setAiMode(mode);
    setAiLoading(true);
    try {
      const res = await apiRequest('/api/ai/summary', {
        method: 'POST',
        body: { post_id: post.id, mode },
      });
      setAiSummary(res.summary);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAudio = async () => {
    if (!user) {
      setAiMode('audio');
      setAiSummary('Sign in to generate and play audio narration for this essay.');
      addToast('Sign in to listen to narration', 'info');
      return;
    }
    setAudioLoading(true);
    try {
      const res = await apiRequest('/api/ai/generate-audio', {
        method: 'POST',
        body: { post_id: post.id },
      });
      setAudioUrl(res.audio_url);
      addToast('Audio narration ready', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAudioLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this essay permanently?')) return;
    await deleteMutation.mutateAsync(post.id);
    addToast('Essay deleted', 'info');
    navigate('/');
  };

  return (
    <article className="py-10 sm:py-14 animate-fade-up">
      <div
        className="fixed top-0 left-0 h-[2.5px] bg-[#C2410C] z-50 transition-all duration-150"
        style={{ width: `${readProgress}%` }}
      />
      <header className="mx-auto max-w-[700px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#8A867E] mb-4">
          {post.tags?.[0] && (
            <span className="uppercase tracking-wider text-[#C2410C] font-semibold">
              {post.tags[0]}
            </span>
          )}
          {post.is_premium && (
            <span className="inline-flex items-center gap-1 text-[#9A3412] dark:text-[#FDBA74]">
              · <Lock className="h-3 w-3" /> Member Story
            </span>
          )}
          <span>·</span>
          <span className="font-mono tabular-nums">{post.reading_time_mins} min read</span>
          <span>·</span>
          <span className="font-mono tabular-nums">{post.views_count} views</span>
        </div>

        <h1 className="font-serif text-3xl sm:text-[44px] font-semibold tracking-[-0.025em] leading-[1.12] text-[#141413] dark:text-[#F2F0EC]">
          {post.title}
        </h1>

        {post.excerpt && (
          <p className="mt-4 text-lg text-[#5C5A55] dark:text-[#A3A098] leading-relaxed">
            {post.excerpt}
          </p>
        )}

        <div className="mt-7 py-5 border-y border-[#E6E2DA] dark:border-[#24262C] flex flex-wrap items-center justify-between gap-4">
          <Link to={`/author/${post.author_username}`} className="flex items-center gap-3 group">
            <Avatar src={post.author_avatar} name={post.author_name} size="md" />
            <div>
              <div className="font-medium text-sm text-[#141413] dark:text-[#F2F0EC] group-hover:underline">
                {post.author_name}
              </div>
              <div className="text-xs text-[#8A867E]">
                {post.published_at
                  ? new Date(post.published_at).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : 'Draft'}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              variant={post.liked_by_me ? 'primary' : 'outline'}
              size="sm"
              onClick={() => (user ? likeMutation.mutate(post.id) : addToast('Sign in to like', 'info'))}
            >
              <Heart className={`h-3.5 w-3.5 ${post.liked_by_me ? 'fill-current' : ''}`} />
              <span className="font-mono tabular-nums">{post.likes_count || 0}</span>
            </Button>
            <Button
              variant={post.bookmarked_by_me ? 'secondary' : 'outline'}
              size="sm"
              onClick={() =>
                user ? bookmarkMutation.mutate(post.id) : addToast('Sign in to save', 'info')
              }
            >
              <Bookmark className={`h-3.5 w-3.5 ${post.bookmarked_by_me ? 'fill-current' : ''}`} />
              {post.bookmarked_by_me ? 'Saved' : 'Save'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              title="Copy link to share"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                addToast('Article link copied!', 'success');
              }}
            >
              <Share2 className="h-3.5 w-3.5" />
            </Button>
            {isAuthor && (
              <>
                <Button variant="outline" size="sm" onClick={() => navigate(`/edit/${post.id}`)}>
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button variant="danger" size="sm" onClick={handleDelete} loading={deleteMutation.isPending}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {post.featured_image_url && (
        <div className="mx-auto max-w-4xl px-4 sm:px-6 my-9">
          <img
            src={post.featured_image_url}
            alt={post.title}
            className="w-full max-h-[480px] object-cover rounded-xl border border-[#E6E2DA] dark:border-[#24262C]"
          />
        </div>
      )}

      <div className="mx-auto max-w-[700px] px-4 sm:px-6">
        {/* Clean Editorial Reader Tools */}
        {!post.is_locked && (
          <div className="my-7 p-4 rounded-xl border border-[#E6E2DA] dark:border-[#24262C] bg-white dark:bg-[#141518]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5A55] dark:text-[#A3A098]">
                <FileText className="h-3.5 w-3.5 text-[#C2410C]" />
                Reader Tools
              </span>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant={aiMode === 'tldr' ? 'primary' : 'outline'} onClick={() => handleSummary('tldr')}>
                  TL;DR
                </Button>
                <Button size="sm" variant={aiMode === 'eli5' ? 'primary' : 'outline'} onClick={() => handleSummary('eli5')}>
                  Plain English
                </Button>
                <Button size="sm" variant={aiMode === 'deep_dive' ? 'primary' : 'outline'} onClick={() => handleSummary('deep_dive')}>
                  Key Takeaways
                </Button>
                <Button size="sm" variant="outline" onClick={handleAudio} loading={audioLoading}>
                  <Volume2 className="h-3.5 w-3.5" />
                  Listen
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRagChatOpen(true, { postId: post.id, postTitle: post.title })}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Ask
                </Button>
              </div>
            </div>

            {audioUrl && (
              <div className="mt-3 pt-3 border-t border-[#F0EDE6] dark:border-[#22242A]">
                <audio controls src={audioUrl} className="w-full h-9" />
              </div>
            )}

            {(aiLoading || aiSummary) && (
              <div className="mt-3 pt-3 border-t border-[#F0EDE6] dark:border-[#22242A] text-sm text-[#292826] dark:text-[#DDDAD3] whitespace-pre-wrap leading-relaxed">
                {aiLoading ? (
                  <span className="inline-flex items-center gap-2 text-xs text-[#8A867E]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Summarizing essay...
                  </span>
                ) : (
                  aiSummary
                )}
              </div>
            )}
          </div>
        )}

        {/* Essay Prose */}
        <div className="bblog-prose" dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />

        {/* Tags */}
        {Array.isArray(post.tags) && post.tags.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2">
            {post.tags.map((t) => (
              <span
                key={t}
                className="px-3 py-1 rounded-md text-xs font-medium bg-[#F2EFE9] dark:bg-[#1A1C21] text-[#5C5A55] dark:text-[#A3A098]"
              >
                {t}
              </span>
            ))}
          </div>
        )}

        {/* Paywall Card */}
        {post.is_locked && (
          <Card className="my-10 p-8 text-center border-[#FED7AA] dark:border-[#5C2D16] bg-[#FFFBF7] dark:bg-[#1A1410]">
            <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-[#FFF4ED] dark:bg-[#2D1A12] text-[#C2410C] flex items-center justify-center">
              <Lock className="h-4 w-4" />
            </div>
            <h3 className="font-serif text-2xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
              Continue reading with BBlog Membership
            </h3>
            <p className="mt-2 text-sm text-[#5C5A55] dark:text-[#A3A098] max-w-md mx-auto">
              Members unlock full access to subscriber-only essays, audio narration, and the complete editorial toolset.
            </p>
            <Button className="mt-5" variant="accent" onClick={() => navigate('/pricing')}>
              View Membership Plans
            </Button>
          </Card>
        )}

        {/* Related Essays */}
        {relatedData?.posts?.length > 0 && (
          <section className="mt-12 pt-8 border-t border-[#E6E2DA] dark:border-[#24262C]">
            <h3 className="font-serif font-semibold text-xl text-[#141413] dark:text-[#F2F0EC] mb-4">
              Further Reading
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {relatedData.posts.map((rel) => (
                <Link
                  key={rel.id}
                  to={`/post/${rel.slug}`}
                  className="p-4 rounded-xl border border-[#E6E2DA] dark:border-[#24262C] bg-white dark:bg-[#141518] hover:border-[#C5BFB3] transition"
                >
                  <div className="text-[11px] font-mono text-[#8A867E] mb-1">
                    {rel.author_name} · {rel.reading_time_mins}m read
                  </div>
                  <h4 className="font-serif font-semibold text-base text-[#141413] dark:text-[#F2F0EC] line-clamp-2">
                    {rel.title}
                  </h4>
                </Link>
              ))}
            </div>
          </section>
        )}

        <CommentsSection postId={post.id} />
      </div>
    </article>
  );
}
