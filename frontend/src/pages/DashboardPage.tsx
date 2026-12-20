import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Network,
  Play,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { DashboardSummary } from '../types/api';
import { StatCard } from '../components/ui/StatCard';
import { CategoryBadge, EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

const RISK_COLORS: Record<string, string> = {
  Critical: '#EF4444',
  High: '#F97316',
  Medium: '#F59E0B',
  Low: '#10B981',
};

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrator';
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [runningSweep, setRunningSweep] = useState(false);

  const fetchSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.getSummary();
      setData(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load dashboard telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const handleRunDetection = async () => {
    if (!isAdmin) {
      setActionError('Administrator role is required to run a detection sweep.');
      return;
    }
    setRunningSweep(true);
    setActionError('');
    try {
      await dashboardApi.runDetection(0.7);
      await fetchSummary();
    } catch (err: any) {
      setActionError(err?.response?.data?.detail || 'Detection sweep failed.');
    } finally {
      setRunningSweep(false);
    }
  };

  if (loading) return <LoadingState message="Loading executive AML telemetry..." />;
  if (error) return <ErrorState message={error} onRetry={fetchSummary} />;
  if (!data) return <EmptyState />;

  const raw = data as any;
  const totalAccounts = Number(raw.total_accounts ?? 0);
  const totalTransactions = Number(raw.total_transactions ?? 0);
  const suspiciousAccounts = Number(raw.suspicious_accounts ?? raw.flagged_accounts ?? 0);
  const suspiciousClusters = Number(raw.suspicious_clusters ?? raw.total_banks ?? 0);
  const metrics = raw.latest_run_metrics ?? {};
  const detectionRate = Number(raw.detection_rate ?? metrics.recall ?? metrics.detection_rate ?? 0);
  const falsePositiveRate = Number(raw.false_positive_rate ?? metrics.fpr ?? metrics.false_positive_rate ?? 0);
  const volumeSeries = Array.isArray(raw.transaction_volume_series) ? raw.transaction_volume_series : [];
  const riskDistribution: Array<{ category: string; count: number }> = Array.isArray(raw.risk_distribution)
    ? raw.risk_distribution
    : Object.entries(raw.risk_distribution ?? {}).map(([category, count]) => ({
        category,
        count: Number(count ?? 0),
      }));
  const recentActivity: Array<any> = Array.isArray(raw.recent_activity) ? raw.recent_activity : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Executive Dashboard</h1>
          <p className="text-sm text-slate-400">
            Real-time cross-bank mule network surveillance &amp; detection overview
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchSummary}
            className="px-3 py-2 rounded-lg glass-card text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            onClick={handleRunDetection}
            disabled={runningSweep || !isAdmin}
            title={isAdmin ? 'Run a new detection sweep' : 'Requires Administrator role'}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className="h-3.5 w-3.5" />
            {runningSweep ? 'Running Sweep...' : 'Run Detection Sweep'}
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-4">
          <span>{actionError}</span>
          <button
            onClick={() => setActionError('')}
            className="text-red-300 hover:text-white font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard
          title="Total Accounts"
          value={totalAccounts.toLocaleString()}
          subtitle={`${totalTransactions.toLocaleString()} transactions`}
          icon={Users}
          accent="blue"
        />
        <StatCard
          title="Suspicious Accounts"
          value={suspiciousAccounts.toLocaleString()}
          subtitle="Flagged above threshold"
          icon={AlertOctagon}
          accent="red"
        />
        <StatCard
          title={raw.suspicious_clusters != null ? 'Suspicious Clusters' : 'Participating Banks'}
          value={suspiciousClusters.toLocaleString()}
          subtitle={raw.suspicious_clusters != null ? 'Cross-bank mule rings' : 'Active institutions'}
          icon={Network}
          accent="purple"
        />
        <StatCard
          title="Detection Rate"
          value={`${(detectionRate * 100).toFixed(1)}%`}
          subtitle="Recall on mule accounts"
          icon={ShieldCheck}
          accent="emerald"
        />
        <StatCard
          title="False Positive Rate"
          value={`${(falsePositiveRate * 100).toFixed(2)}%`}
          subtitle="Hub-aware suppression"
          icon={TrendingUp}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-400" />
              Transaction Volume &amp; Suspicious Activity
            </h2>
          </div>
          <div className="h-72">
            {volumeSeries.length === 0 ? (
              <EmptyState title="No volume series available" description="Showing live risk distribution and activity." />
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={volumeSeries}>
                <defs>
                  <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="volume"
                  stroke="#3B82F6"
                  fillOpacity={1}
                  fill="url(#volGrad)"
                  name="Volume ($)"
                />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Risk Distribution</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis type="number" stroke="#64748B" fontSize={11} />
                <YAxis dataKey="category" type="category" stroke="#94A3B8" fontSize={12} width={70} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {riskDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={RISK_COLORS[entry.category] || '#3B82F6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="glass-panel rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Recent Surveillance Activity</h2>
        {recentActivity.length === 0 ? (
          <EmptyState title="No recent activity" description="Run a detection sweep to populate alerts." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3">Risk</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {recentActivity.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-400">
                      {new Date(item.timestamp || item.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-slate-200 font-medium">{item.action}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-blue-400">
                      {item.account_id || item.entity_id || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      {item.category ? <CategoryBadge category={item.category} /> : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-400">
                      {item.details || (item.actor ? `By ${item.actor} (${item.entity_type || 'system'})` : '—')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
