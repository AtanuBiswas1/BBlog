import React, { useId } from 'react';
import { cn } from '../../lib/cn';

export const Input = React.forwardRef(function Input(
  { label, error, hint, className, type = 'text', ...props },
  ref
) {
  const id = useId();
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium uppercase tracking-wider text-[#5C5A55] dark:text-[#A3A098]">
          {label}
        </label>
      )}
      <input
        id={id}
        ref={ref}
        type={type}
        className={cn(
          'w-full rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F2F0EC] placeholder:text-[#9C988F] focus:border-[#141413] dark:focus:border-[#F2F0EC] focus:outline-none transition',
          error && 'border-[#B91C1C]',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
      {hint && !error && <p className="text-xs text-[#8A867E]">{hint}</p>}
    </div>
  );
});

export const Textarea = React.forwardRef(function Textarea(
  { label, error, className, rows = 3, ...props },
  ref
) {
  const id = useId();
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium uppercase tracking-wider text-[#5C5A55] dark:text-[#A3A098]">
          {label}
        </label>
      )}
      <textarea
        id={id}
        ref={ref}
        rows={rows}
        className={cn(
          'w-full rounded-lg border border-[#DCD7CD] dark:border-[#2C2E35] bg-white dark:bg-[#0F1013] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F2F0EC] placeholder:text-[#9C988F] focus:border-[#141413] dark:focus:border-[#F2F0EC] focus:outline-none transition',
          error && 'border-[#B91C1C]',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
    </div>
  );
});
