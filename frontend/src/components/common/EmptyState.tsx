import { type LucideIcon } from 'lucide-react';
import { type ReactNode } from 'react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-brand-sand dark:bg-brand-slate flex items-center justify-center mb-4 border border-brand-lightBorder dark:border-brand-darkBorder">
        <Icon size={28} className="text-brand-sage" />
      </div>
      <h3 className="font-display font-semibold text-base text-brand-forest dark:text-brand-beige mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-brand-sage max-w-xs">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
