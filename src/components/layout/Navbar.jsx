import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PenLine,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  User,
  Search,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useLogout } from '../../hooks/useQueries';
import { Avatar } from '../ui/Card';
import { Button } from '../ui/Button';

export function Navbar() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setRagChatOpen = useAppStore((s) => s.setRagChatOpen);
  const addToast = useAppStore((s) => s.addToast);

  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const logoutMutation = useLogout();

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    addToast('Signed out', 'info');
    navigate('/');
  };

  const isPro = user && user.plan_id !== 'free' && ['active', 'trialing'].includes(user.subscription_status);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E2DA] dark:border-[#22242A] bg-[#FAF8F5]/90 dark:bg-[#0B0C0E]/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-baseline gap-1 group">
            <span className="font-serif font-bold text-2xl tracking-[-0.03em] text-[#141413] dark:text-[#F2F0EC]">
              BBlog
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#C2410C]" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-medium text-[#5C5A55] dark:text-[#A3A098]">
            <Link to="/" className="hover:text-[#141413] dark:hover:text-white transition">
              Journal
            </Link>
            <Link to="/pricing" className="hover:text-[#141413] dark:hover:text-white transition">
              Membership
            </Link>
            {user && (
              <>
                <Link to="/dashboard" className="hover:text-[#141413] dark:hover:text-white transition">
                  Analytics
                </Link>
                <Link to="/bookmarks" className="hover:text-[#141413] dark:hover:text-white transition">
                  Library
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="text-[#C2410C] hover:text-[#9A3412] font-semibold transition"
                  >
                    Admin
                  </Link>
                )}
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setRagChatOpen(true)}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#DCD7CD] dark:border-[#2A2C33] bg-white dark:bg-[#141518] text-[#4B4944] dark:text-[#C8C5BD] hover:border-[#141413] dark:hover:border-[#555863] transition"
          >
            <Search className="h-3.5 w-3.5 text-[#C2410C]" />
            <span>Ask Assistant</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#F2EFE9] dark:bg-[#1E2025] text-[#8A867E]">
              Ctrl K
            </kbd>
          </button>

          <button
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg text-[#5C5A55] dark:text-[#A3A098] hover:text-[#141413] dark:hover:text-white hover:bg-[#EFECE5] dark:hover:bg-[#1C1E22] transition"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              <Button size="sm" onClick={() => navigate('/write')} className="hidden sm:inline-flex">
                <PenLine className="h-3.5 w-3.5" />
                Write
              </Button>

              <div className="hidden md:flex items-center gap-1.5 pl-2 ml-1 border-l border-[#E6E2DA] dark:border-[#24262C]">
                <Link
                  to={`/author/${user.username}`}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[#EFECE5]/70 dark:hover:bg-[#1C1E22] transition"
                >
                  <Avatar src={user.avatar_url} name={user.name} size="sm" />
                  <div className="text-left leading-tight">
                    <div className="text-xs font-medium text-[#141413] dark:text-[#F2F0EC] flex items-center gap-1.5">
                      {user.name.split(' ')[0]}
                      {isPro && (
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#C2410C]">
                          PRO
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="p-2 rounded-lg text-[#8A867E] hover:text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1416] transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
                Sign in
              </Button>
              <Button size="sm" onClick={() => navigate('/signup')}>
                Start writing
              </Button>
            </div>
          )}

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-lg text-[#5C5A55] dark:text-[#A3A098]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E6E2DA] dark:border-[#22242A] bg-[#FAF8F5] dark:bg-[#0B0C0E] px-4 py-4 space-y-1.5">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium">
            Journal
          </Link>
          <Link to="/pricing" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium">
            Membership
          </Link>
          <button
            onClick={() => {
              setMobileOpen(false);
              setRagChatOpen(true);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#C2410C]"
          >
            Ask Assistant
          </button>
          {user ? (
            <>
              <Link to="/write" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium">
                Write Story
              </Link>
              <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium">
                Analytics
              </Link>
              <Link to="/bookmarks" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-medium">
                Library
              </Link>
              {user.role === 'admin' && (
                <Link to="/admin" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#C2410C]">
                  Admin Console
                </Link>
              )}
              <Link to={`/author/${user.username}`} onClick={() => setMobileOpen(false)} className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium">
                <User className="h-4 w-4" /> Profile
              </Link>
              <button onClick={handleLogout} className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#B91C1C]">
                Sign out
              </button>
            </>
          ) : (
            <div className="flex gap-2 pt-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => { setMobileOpen(false); navigate('/login'); }}>
                Sign in
              </Button>
              <Button size="sm" className="flex-1" onClick={() => { setMobileOpen(false); navigate('/signup'); }}>
                Start writing
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
