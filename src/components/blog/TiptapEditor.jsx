import { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import LinkExtension from '@tiptap/extension-link';
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Undo,
  Redo,
  Wand2,
  Loader2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../lib/cn';

export function TiptapEditor({ value, onChange, placeholder = 'Begin writing your story...' }) {
  const [aiBusy, setAiBusy] = useState(false);
  const addToast = useAppStore((s) => s.addToast);

  const editor = useEditor({
    extensions: [
      StarterKit,
      LinkExtension.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || '',
    onUpdate: ({ editor: ed }) => {
      onChange?.(ed.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'bblog-prose min-h-[380px] px-6 py-5 focus:outline-none',
      },
    },
  });

  useEffect(() => {
    if (editor && value !== undefined && value !== editor.getHTML()) {
      editor.commands.setContent(value || '', false);
    }
  }, [value, editor]);

  if (!editor) return null;

  const runAiAssist = async (action) => {
    const { from, to } = editor.state.selection;
    const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
    const targetText = selectedText || editor.getText().trim();

    if (targetText.length < 5) {
      addToast('Write or select a few words first to polish', 'info');
      return;
    }

    setAiBusy(true);
    try {
      const data = await apiRequest('/api/ai/editor-assist', {
        method: 'POST',
        body: { text: targetText, action },
      });
      if (selectedText) {
        editor.chain().focus().insertContentAt({ from, to }, data.result).run();
      } else {
        editor.commands.setContent(data.result);
        onChange?.(data.result);
      }
      addToast('Editorial pass applied', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const ToolbarBtn = ({ active, onClick, icon: Icon, label }) => (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        'p-2 rounded-md text-[#5C5A55] dark:text-[#A3A098] hover:bg-[#EFECE5] dark:hover:bg-[#1E2025] transition',
        active && 'bg-[#141413] text-white dark:bg-[#F2F0EC] dark:text-[#141413]'
      )}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div className="rounded-xl border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#141518] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#E6E2DA] dark:border-[#24262C] bg-[#FAF8F5] dark:bg-[#101114]">
        <div className="flex flex-wrap items-center gap-0.5">
          <ToolbarBtn
            label="Bold"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            icon={Bold}
          />
          <ToolbarBtn
            label="Italic"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            icon={Italic}
          />
          <ToolbarBtn
            label="Heading 2"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            icon={Heading2}
          />
          <ToolbarBtn
            label="Heading 3"
            active={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            icon={Heading3}
          />
          <ToolbarBtn
            label="Bullet List"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            icon={List}
          />
          <ToolbarBtn
            label="Numbered List"
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            icon={ListOrdered}
          />
          <ToolbarBtn
            label="Quote"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            icon={Quote}
          />
          <ToolbarBtn
            label="Code Block"
            active={editor.isActive('codeBlock')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            icon={Code}
          />
          <div className="w-px h-4 bg-[#DCD7CD] dark:bg-[#2C2E35] mx-1.5" />
          <ToolbarBtn label="Undo" onClick={() => editor.chain().focus().undo().run()} icon={Undo} />
          <ToolbarBtn label="Redo" onClick={() => editor.chain().focus().redo().run()} icon={Redo} />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C2410C] mr-1">
            {aiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
            Edit:
          </span>
          {[
            ['improve', 'Refine'],
            ['shorten', 'Tighten'],
            ['expand', 'Expand'],
            ['grammar', 'Proofread'],
          ].map(([action, text]) => (
            <button
              key={action}
              type="button"
              disabled={aiBusy}
              onClick={() => runAiAssist(action)}
              className="px-2 py-1 text-[11px] font-medium rounded-md border border-[#E6E2DA] dark:border-[#2A2C33] bg-white dark:bg-[#141518] text-[#4B4944] dark:text-[#C8C5BD] hover:border-[#141413] dark:hover:border-white disabled:opacity-50 transition"
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
