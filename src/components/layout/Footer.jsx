import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-[#E6E2DA] dark:border-[#22242A] bg-[#FAF8F5] dark:bg-[#0B0C0E] py-10 mt-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-serif font-bold text-lg text-[#141413] dark:text-[#F2F0EC]">
            BBlog<span className="text-[#C2410C]">.</span>
          </span>
          <span className="text-xs text-[#8A867E]">
            Independent publishing, reader analytics &amp; editorial intelligence
          </span>
        </div>
        <div className="flex items-center gap-6 text-xs font-medium text-[#5C5A55] dark:text-[#A3A098]">
          <Link to="/" className="hover:text-[#141413] dark:hover:text-white transition">Journal</Link>
          <Link to="/pricing" className="hover:text-[#141413] dark:hover:text-white transition">Membership</Link>
          <Link to="/dashboard" className="hover:text-[#141413] dark:hover:text-white transition">Analytics</Link>
        </div>
      </div>
    </footer>
  );
}
