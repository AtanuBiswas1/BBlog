import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useCurrentUser } from './hooks/useQueries';
import { useAppStore } from './store/useAppStore';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { RagChatDrawer } from './components/ai/RagChatDrawer';
import { ToastContainer } from './components/ui/Feedback';

export default function App() {
  useCurrentUser();
  const setRagChatOpen = useAppStore((s) => s.setRagChatOpen);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setRagChatOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setRagChatOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0B0C0E] text-[#141413] dark:text-[#F2F0EC]">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <RagChatDrawer />
      <ToastContainer />
    </div>
  );
}
