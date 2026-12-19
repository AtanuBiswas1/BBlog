import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

const VARIANTS = {
  primary:
    'bg-[#141413] text-[#FAF8F5] hover:bg-[#2C2C2A] dark:bg-[#F2F0EC] dark:text-[#141413] dark:hover:bg-white',
  accent:
    'bg-[#C2410C] text-white hover:bg-[#9A3412]',
  secondary:
    'bg-[#EFECE5] text-[#141413] hover:bg-[#E5E0D6] dark:bg-[#1F2126] dark:text-[#F2F0EC] dark:hover:bg-[#2A2D34]',
  outline:
    'border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#141518] text-[#292826] dark:text-[#E4E2DD] hover:bg-[#F5F2EC] dark:hover:bg-[#1C1E22]',
  ghost:
    'text-[#5C5A55] dark:text-[#A3A098] hover:text-[#141413] dark:hover:text-white hover:bg-[#EFECE5]/70 dark:hover:bg-[#1C1E22]',
  danger:
    'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-[13px] rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-lg gap-2',
};

export const Button = React.forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    className,
    type = 'button',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium tracking-[-0.01em] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 disabled:opacity-55 disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
});
