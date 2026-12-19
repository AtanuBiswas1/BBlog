import { cn } from '../../lib/cn';

export function Card({ children, className, hover = false, ...props }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E6E2DA] dark:border-[#24262C] bg-white dark:bg-[#141518]',
        hover && 'transition-all duration-200 hover:border-[#C9C3B8] dark:hover:border-[#383B44]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

const BADGE_STYLES = {
  default: 'bg-[#F2EFE9] text-[#4B4944] dark:bg-[#1E2025] dark:text-[#C8C5BD]',
  indigo: 'bg-[#F2EFE9] text-[#141413] dark:bg-[#22242A] dark:text-[#F2F0EC] border border-[#E2DDD3] dark:border-[#30333B]',
  amber: 'bg-[#FFF4ED] text-[#9A3412] dark:bg-[#2D1A12] dark:text-[#FDBA74] border border-[#FED7AA] dark:border-[#5C2D16]',
  emerald: 'bg-[#ECFDF5] text-[#065F46] dark:bg-[#0D261F] dark:text-[#6EE7B7]',
  rose: 'bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2B1416] dark:text-[#FCA5A5]',
};

export function Badge({ children, variant = 'default', className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-wide',
        BADGE_STYLES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({ src, name = 'User', size = 'md', className }) {
  const sizes = {
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-9 w-9 text-xs',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  };
  const initials = (name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn('rounded-full object-cover ring-1 ring-black/10 dark:ring-white/10', sizes[size], className)}
      />
    );
  }

  return (
    <div
      className={cn(
        'rounded-full bg-[#141413] dark:bg-[#F2F0EC] text-[#FAF8F5] dark:text-[#141413] font-semibold flex items-center justify-center shrink-0',
        sizes[size],
        className
      )}
    >
      {initials}
    </div>
  );
}
