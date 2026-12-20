import React, { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { accountsApi } from '../services/api';
import type { RiskScoreItem } from '../types/api';
import { CategoryBadge, EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const RiskAnalysisPage: React.FC = () => {
  const [items, setItems] = useState<RiskScoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [variant, setVariant] = useState('hub_aware');
  const [threshold, setThreshold] = useState(0.7);
  const [categoryFilter, setCategoryFilter] = useState('');

  const fetchRisk = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await accountsApi.getRisk({
        variant,
        threshold,
        category: categoryFilter || undefined,
      });
      setItems(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load risk analysis.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRisk();
  }, [variant, threshold, categoryFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Risk Analysis</h1>
        <p className="text-sm text-slate-400">
          Account-level feature breakdown, reason codes, detection variant, and threshold tuning
        </p>
      </div>

      {/* Controls */}
      <div className="glass-panel rounded-xl p-4 flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-blue-400" />
          <span className="text-xs font-medium text-slate-300">Detection Variant:</span>
          <select
            value={variant}
            onChange={(e) => setVariant(e.target.value)}
            className="bg-[#060B19] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="hub_aware">Hub-Aware Rule</option>
            <option value="baseline">Baseline Rule</option>
            <option value="ml">ML (Gradient Boosting)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-300">
            Threshold: <span className="font-mono text-blue-400">{threshold.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min="0.30"
            max="0.95"
            step="0.05"
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="accent-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-300">Category:</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-[#060B19] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="">All Categories</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Computing account risk scores..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchRisk} />
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B1221] text-xs uppercase text-slate-400">
                  <th className="py-3 px-4">Account ID</th>
                  <th className="py-3 px-4">Bank</th>
                  <th className="py-3 px-4">Risk Score</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Features (RP / New / XB / Peers)</th>
                  <th className="py-3 px-4">Reason Codes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {items.map((item) => (
                  <tr key={item.account_id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs text-blue-400">{item.account_id}</td>
                    <td className="py-3 px-4 text-xs text-slate-300">{item.bank_id}</td>
                    <td className="py-3 px-4 font-mono text-xs font-bold text-white">
                      {item.risk_score.toFixed(3)}
                    </td>
                    <td className="py-3 px-4">
                      <CategoryBadge category={item.category} />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">
                      {item.features.rapid_pass.toFixed(2)} / {item.features.new_acc} /{' '}
                      {item.features.cross_bank.toFixed(2)} / {item.features.n_peers}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {item.reason_codes.map((rc, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]"
                          >
                            {rc}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
