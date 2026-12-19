import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center animate-fade-up">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#C2410C] mb-2">Error 404</p>
      <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
        Page not found
      </h1>
      <p className="mt-3 text-sm text-[#5C5A55] dark:text-[#A3A098] max-w-md">
        The essay or route you requested does not exist or may have been moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to Journal</Button>
      </Link>
    </div>
  );
}
