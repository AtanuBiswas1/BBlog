import { create } from 'zustand';

const savedTheme =
  typeof window !== 'undefined' ? localStorage.getItem('bblog_theme') || 'light' : 'light';

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', savedTheme === 'dark');
}

export const useAppStore = create((set) => ({
  user: null,
  isAuthReady: false,
  theme: savedTheme,
  ragChatOpen: false,
  ragContext: { postId: null, postTitle: '' },
  toasts: [],

  setUser: (user) => set({ user, isAuthReady: true }),
  clearUser: () => set({ user: null, isAuthReady: true }),

  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('bblog_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),

  setRagChatOpen: (open, context = { postId: null, postTitle: '' }) =>
    set({ ragChatOpen: open, ragContext: open ? context : { postId: null, postTitle: '' } }),

  addToast: (message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({ toasts: [...state.toasts, { id, message, type }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },

  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));
