import React, { useEffect, useState } from 'react';
import { Download, Printer, ShieldAlert } from 'lucide-react';
import { reportsApi } from '../services/api';
import type { ReportSummary } from '../types/api';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const ReportsPage: React.FC = () => {
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reportsApi.getSummary();
      setReport(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load audit report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, []);

  const handleDownloadCsv = async () => {
    try {
      const blob = await reportsApi.downloadCsv();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aml-detection-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Failed to export CSV report.');
    }
  };

  if (loading) return <LoadingState message="Compiling compliance & audit report..." />;
  if (error) return <ErrorState message={error} onRetry={fetchReport} />;
  if (!report) return <EmptyState />;

  const ds = (report as any).detection_summary ?? {};
  const is = (report as any).investigation_summary ?? {};
  const auditLogs: any[] = Array.isArray((report as any).audit_logs) ? (report as any).audit_logs : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Reports &amp; Audit</h1>
          <p className="text-sm text-slate-400">
            Compliance-ready detection summary, investigation status, and immutable audit trail
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            onClick={handleDownloadCsv}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg glass-card text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Simulation Disclaimer */}
      <div className="glass-panel rounded-xl p-4 border-amber-500/30 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300">
          <span className="font-semibold text-amber-300">Simulation Data Disclaimer: </span>
          {report.disclaimer}
        </div>
      </div>

      {/* Summaries */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-3">Detection Summary</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Total Accounts</span>
              <span className="font-mono text-white">{Number(ds.total_accounts ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Total Transactions</span>
              <span className="font-mono text-white">{Number(ds.total_transactions ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Flagged Accounts</span>
              <span className="font-mono text-red-400">{Number(ds.flagged_accounts ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Detection Rate</span>
              <span className="font-mono text-emerald-400">
                {(Number(ds.detection_rate ?? 0) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">False Positive Rate</span>
              <span className="font-mono text-amber-400">
                {(Number(ds.false_positive_rate ?? 0) * 100).toFixed(2)}%
              </span>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-3">Investigation Summary</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Total Cases</span>
              <span className="font-mono text-white">{Number(is.total_cases ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Open Cases</span>
              <span className="font-mono text-blue-400">{Number(is.open_cases ?? 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800">
              <span className="text-slate-400">Escalated Cases</span>
              <span className="font-mono text-red-400">
                {Number(is.escalated_cases ?? 0)}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Closed Cases</span>
              <span className="font-mono text-emerald-400">
                {Number(is.closed_cases ?? 0)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Audit History */}
      <div className="glass-panel rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Audit History</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase">
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-3 font-mono text-slate-400">
                    {new Date(log.timestamp ?? log.created_at).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-blue-400 font-medium">{log.username ?? log.actor ?? '—'}</td>
                  <td className="py-2.5 px-3 text-white">{log.action}</td>
                  <td className="py-2.5 px-3 text-slate-400">
                    {typeof log.details === 'string'
                      ? log.details
                      : log.details
                        ? JSON.stringify(log.details)
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
