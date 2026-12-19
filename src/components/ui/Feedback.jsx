import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../lib/cn';

export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div
        className={cn(
          'w-full rounded-xl bg-white dark:bg-[#141518] border border-[#E6E2DA] dark:border-[#24262C] shadow-xl overflow-hidden',
          maxWidth
        )}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA] dark:border-[#24262C]">
          <h3 className="font-serif font-semibold text-lg text-[#141413] dark:text-[#F2F0EC]">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8A867E] hover:text-[#141413] dark:hover:text-white hover:bg-[#F2EFE9] dark:hover:bg-[#1E2025]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('rounded-xl skeleton-shimmer', className)} />;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="text-center py-16 px-6 rounded-xl border border-dashed border-[#DCD7CD] dark:border-[#2A2C33] bg-white/70 dark:bg-[#141518]/60">
      {Icon && (
        <div className="mx-auto mb-3 h-11 w-11 rounded-xl bg-[#F2EFE9] dark:bg-[#1E2025] text-[#5C5A55] dark:text-[#A3A098] flex items-center justify-center">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="font-serif text-xl font-semibold text-[#141413] dark:text-[#F2F0EC]">{title}</h3>
      {description && <p className="mt-1.5 text-sm text-[#5C5A55] dark:text-[#A3A098] max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        return (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium',
              t.type === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] dark:bg-[#2B1416] dark:border-[#5C2328] dark:text-[#FCA5A5]'
                : t.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] dark:bg-[#0D261F] dark:border-[#1B4D3E] dark:text-[#6EE7B7]'
                : 'bg-white border-[#E6E2DA] text-[#141413] dark:bg-[#141518] dark:border-[#24262C] dark:text-[#F2F0EC]'
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{t.message}</span>
            <button onClick={() => removeToast(t.id)} className="opacity-60 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
