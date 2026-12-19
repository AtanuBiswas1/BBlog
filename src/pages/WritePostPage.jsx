import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Lock, Upload, CheckCircle2, Loader2, Wand2 } from 'lucide-react';
import { usePost, useSavePost } from '../hooks/useQueries';
import { apiRequest, streamSSE } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { TiptapEditor } from '../components/blog/TiptapEditor';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function WritePostPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const addToast = useAppStore((s) => s.addToast);

  const { data: existingData } = usePost(id);
  const saveMutation = useSavePost();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [featuredImageUrl, setFeaturedImageUrl] = useState('');
  const [status, setStatus] = useState('published');
  const [isPremium, setIsPremium] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [coverGenLoading, setCoverGenLoading] = useState(false);

  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState('thoughtful, clear, editorial');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiSteps, setAiSteps] = useState({});

  useEffect(() => {
    const p = existingData?.post;
    if (p && isEditing) {
      setTitle(p.title || '');
      setSlug(p.slug || '');
      setExcerpt(p.excerpt || '');
      setContent(p.content || '');
      setTagsInput((p.tags || []).join(', '));
      setFeaturedImageUrl(p.featured_image_url || '');
      setStatus(p.status || 'published');
      setIsPremium(Boolean(p.is_premium));
    }
  }, [existingData, isEditing]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const saved = await apiRequest('/api/posts/upload', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setFeaturedImageUrl(saved.url);
      addToast('Cover uploaded', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateCover = async () => {
    const targetTitle = title.trim() || aiTopic.trim();
    if (!targetTitle) return addToast('Enter a title or topic first', 'info');
    setCoverGenLoading(true);
    try {
      const saved = await apiRequest('/api/ai/generate-cover', {
        method: 'POST',
        body: { title: targetTitle },
      });
      setFeaturedImageUrl(saved.url);
      addToast('Cover illustration generated', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setCoverGenLoading(false);
    }
  };

  const handleRunCoWriter = async (e) => {
    e.preventDefault();
    if (!aiTopic.trim() || aiRunning) return;
    setAiRunning(true);
    setAiSteps({});
    try {
      await streamSSE('/api/ai/cowriter/stream', { topic: aiTopic, tone: aiTone }, (evt) => {
        if (evt.step === 'outline') {
          setAiSteps((prev) => ({ ...prev, outline: evt.data.outline }));
        } else if (evt.step === 'draft') {
          setAiSteps((prev) => ({ ...prev, draft: true }));
          setContent(evt.data.draftHtml);
        } else if (evt.step === 'polish') {
          setAiSteps((prev) => ({ ...prev, polish: true }));
          setContent(evt.data.polishedHtml);
        } else if (evt.step === 'seo_metadata') {
          setAiSteps((prev) => ({ ...prev, seo: true }));
          const seo = evt.data.seo;
          if (seo?.title) setTitle(seo.title);
          if (seo?.excerpt) setExcerpt(seo.excerpt);
          if (Array.isArray(seo?.tags)) setTagsInput(seo.tags.join(', '));
        } else if (evt.step === 'error') {
          addToast(evt.message || 'Co-Writer error', 'error');
        }
      });
      addToast('Draft ready for your review', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAiRunning(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      return addToast('Title and content are required', 'error');
    }
    const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean);

    try {
      const res = await saveMutation.mutateAsync({
        id: isEditing ? id : null,
        data: {
          title,
          slug: slug || undefined,
          excerpt: excerpt || undefined,
          content,
          featured_image_url: featuredImageUrl || undefined,
          status,
          is_premium: isPremium,
          tags,
        },
      });
      addToast(isEditing ? 'Essay updated' : 'Essay saved', 'success');
      navigate(`/post/${res.post.slug}`);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <div className="mb-8 pb-5 border-b border-[#E6E2DA] dark:border-[#24262C]">
        <h1 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
          {isEditing ? 'Edit Essay' : 'New Essay'}
        </h1>
        <p className="text-sm text-[#5C5A55] dark:text-[#A3A098] mt-1">
          Compose directly or draft with the multi-step LangGraph Co-Writer.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handleSubmit} className="lg:col-span-8 space-y-5">
          <Card className="p-6 space-y-5">
            <input
              placeholder="Essay headline..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full font-serif text-3xl font-semibold bg-transparent border-0 border-b border-[#E6E2DA] dark:border-[#24262C] pb-3 text-[#141413] dark:text-[#F2F0EC] placeholder:text-[#B5B0A6] focus:outline-none focus:border-[#141413]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Slug (optional)"
                placeholder="auto-generated-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
              <Input
                label="Topics (comma-separated)"
                placeholder="Postgres, Architecture, AI"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
              />
            </div>

            <Textarea
              label="Subtitle / Excerpt"
              rows={2}
              placeholder="A brief summary shown on the journal index..."
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
            />

            <TiptapEditor value={content} onChange={setContent} />
          </Card>

          <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-3 py-2 text-sm"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>

              <label className="flex items-center gap-2 cursor-pointer text-sm text-[#292826] dark:text-[#E4E2DD]">
                <input
                  type="checkbox"
                  checked={isPremium}
                  onChange={(e) => setIsPremium(e.target.checked)}
                  className="rounded border-[#DCD7CD]"
                />
                <Lock className="h-3.5 w-3.5 text-[#C2410C]" />
                Members-only paywall
              </label>
            </div>

            <Button type="submit" size="lg" loading={saveMutation.isPending}>
              {isEditing ? 'Save Changes' : status === 'draft' ? 'Save Draft' : 'Publish'}
            </Button>
          </Card>
        </form>

        <aside className="lg:col-span-4 space-y-6">
          <Card className="p-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] dark:text-[#A3A098] flex items-center gap-2">
              <ImagePlus className="h-4 w-4 text-[#C2410C]" />
              Cover Image
            </h3>

            {featuredImageUrl && (
              <img
                src={featuredImageUrl}
                alt="Cover preview"
                className="w-full aspect-video object-cover rounded-lg border border-[#E6E2DA] dark:border-[#24262C]"
              />
            )}

            <div className="flex flex-col gap-2">
              <label className="cursor-pointer inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] text-xs font-medium hover:bg-[#F5F2EC] dark:hover:bg-[#1C1E22] transition">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Upload Image'}
                <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
              </label>

              <Button variant="outline" size="md" onClick={handleGenerateCover} loading={coverGenLoading}>
                <Wand2 className="h-3.5 w-3.5 text-[#C2410C]" />
                Generate Cover Illustration
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5A55] dark:text-[#A3A098] flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-[#C2410C]" />
                LangGraph Co-Writer
              </h3>
              <p className="text-xs text-[#8A867E] mt-1">
                Streams outline, draft, editorial polish, and metadata.
              </p>
            </div>

            <form onSubmit={handleRunCoWriter} className="space-y-3">
              <Textarea
                label="Topic"
                rows={3}
                placeholder="e.g., Designing reliable event-driven analytics in Postgres"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
              />
              <Input label="Tone" value={aiTone} onChange={(e) => setAiTone(e.target.value)} />
              <Button type="submit" variant="accent" className="w-full" loading={aiRunning}>
                Draft with Co-Writer
              </Button>
            </form>

            {(aiRunning || Object.keys(aiSteps).length > 0) && (
              <div className="pt-3 border-t border-[#F0EDE6] dark:border-[#22242A] space-y-2 text-xs">
                {[
                  ['outline', '1. Outline'],
                  ['draft', '2. Section Draft'],
                  ['polish', '3. Editorial Polish'],
                  ['seo', '4. Headline & Tags'],
                ].map(([key, label]) => {
                  const done = Boolean(aiSteps[key]);
                  return (
                    <div key={key} className="flex items-center gap-2 text-[#4B4944] dark:text-[#C8C5BD]">
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#065F46] dark:text-[#6EE7B7] shrink-0" />
                      ) : aiRunning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C] shrink-0" />
                      ) : (
                        <span className="h-3.5 w-3.5 rounded-full border border-[#DCD7CD] shrink-0" />
                      )}
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
