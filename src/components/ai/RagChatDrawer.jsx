import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Send, BookOpen, Loader2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { apiRequest } from '../../lib/api';
import { Button } from '../ui/Button';

export function RagChatDrawer() {
  const open = useAppStore((s) => s.ragChatOpen);
  const { postId, postTitle } = useAppStore((s) => s.ragContext);
  const setOpen = useAppStore((s) => s.setRagChatOpen);
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);

  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    setMessages([
      {
        role: 'assistant',
        text: postTitle
          ? `Ask any question about "${postTitle}" — answers are grounded in this article.`
          : 'Ask any question across published BBlog essays. Citations link directly to source articles.',
        sources: [],
      },
    ]);
  }, [postId, postTitle]);

  if (!open) return null;

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    if (!user) {
      addToast('Sign in to ask the research assistant', 'info');
      return;
    }

    const q = question.trim();
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setLoading(true);

    try {
      const res = await apiRequest('/api/ai/rag-chat', {
        method: 'POST',
        body: { question: q, post_id: postId },
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, sources: res.sources || [] },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Unable to answer right now.', sources: [] },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-[#FAF8F5] dark:bg-[#0F1013] h-full shadow-2xl border-l border-[#E6E2DA] dark:border-[#24262C] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E6E2DA] dark:border-[#24262C] flex items-center justify-between bg-white dark:bg-[#141518]">
          <div>
            <h3 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC]">
              Research Assistant
            </h3>
            <p className="text-[11px] text-[#8A867E]">Grounded in indexed BBlog articles</p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-[#8A867E] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2025]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[88%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#141413] text-[#FAF8F5] dark:bg-[#F2F0EC] dark:text-[#141413]'
                    : 'bg-white dark:bg-[#141518] border border-[#E6E2DA] dark:border-[#24262C] text-[#292826] dark:text-[#E4E2DD]'
                }`}
              >
                {m.text}
              </div>

              {m.sources?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 max-w-[88%]">
                  {m.sources.map((src) => (
                    <Link
                      key={src.id}
                      to={`/post/${src.slug}`}
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-white dark:bg-[#141518] border border-[#E6E2DA] dark:border-[#24262C] text-[#C2410C] hover:underline"
                    >
                      <BookOpen className="h-3 w-3" />
                      {src.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#8A867E]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C2410C]" />
              Searching archive...
            </div>
          )}
        </div>

        <form onSubmit={handleAsk} className="p-4 border-t border-[#E6E2DA] dark:border-[#24262C] bg-white dark:bg-[#141518] flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question..."
            className="flex-1 rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-[#FAF8F5] dark:bg-[#0B0C0E] px-3.5 py-2 text-sm focus:outline-none focus:border-[#141413]"
          />
          <Button type="submit" size="md" disabled={loading || !question.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
