import React from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';

export const LoadingState: React.FC<{ message?: string }> = ({ message = 'Loading AML telemetry...' }) => (
  <div className="flex flex-col items-center justify-center py-20 text-slate-400">
    <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-3" />
    <p className="text-sm font-medium">{message}</p>
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="glass-panel rounded-xl p-8 text-center max-w-md mx-auto my-10 border-red-500/30">
    <AlertTriangle className="h-10 w-10 text-red-400 mx-auto mb-3" />
    <h3 className="text-base font-semibold text-white mb-1">Unable to load data</h3>
    <p className="text-sm text-slate-400 mb-4">{message}</p>
    {onRetry && (
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
      >
        <RefreshCw className="h-4 w-4" />
        Retry
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{ title?: string; description?: string }> = ({
  title = 'No records found',
  description = 'Try adjusting your filters or running a detection sweep.',
}) => (
  <div className="glass-panel rounded-xl p-12 text-center my-6">
    <Inbox className="h-10 w-10 text-slate-500 mx-auto mb-3" />
    <h3 className="text-base font-semibold text-slate-200 mb-1">{title}</h3>
    <p className="text-sm text-slate-400">{description}</p>
  </div>
);

export const CategoryBadge: React.FC<{ category?: string }> = ({ category = 'Low' }) => {
  const styles: Record<string, string> = {
    Critical: 'bg-red-500/15 text-red-400 border-red-500/30',
    High: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    Low: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  };
  const cls = styles[category] || styles.Low;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {category}
    </span>
  );
};
