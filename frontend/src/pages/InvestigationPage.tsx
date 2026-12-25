import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, GitBranch, Save, Search } from 'lucide-react';
import { accountsApi, casesApi, graphApi } from '../services/api';
import type { AccountExplain, GraphPath, InvestigationCase } from '../types/api';
import { CategoryBadge, EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const InvestigationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [accountIdInput, setAccountIdInput] = useState('');
  const [explain, setExplain] = useState<AccountExplain | null>(null);
  const [pathData, setPathData] = useState<GraphPath | null>(null);
  const [caseData, setCaseData] = useState<InvestigationCase | null>(null);
  const [status, setStatus] = useState('Open');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');

  const loadAccount = async (id: string) => {
    if (!id.trim()) return;
    setLoading(true);
    setError('');
    setSaveMsg('');
    try {
      const [exp, pathRes, casesRes] = await Promise.all([
        accountsApi.getExplain(id.trim()),
        graphApi.getPath(id.trim()).catch(() => null),
        casesApi.list(id.trim()).catch(() => []),
      ]);
      setExplain(exp);
      setPathData(pathRes);
      if (casesRes && casesRes.length > 0) {
        setCaseData(casesRes[0]);
        setStatus(casesRes[0].status);
        setNotes(casesRes[0].notes);
      } else {
        setCaseData(null);
        setStatus('Open');
        setNotes('');
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || `Account ${id} not found.`);
      setExplain(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const requestedId = searchParams.get('accountId')?.trim();
    if (requestedId) {
      setAccountIdInput(requestedId);
      void loadAccount(requestedId);
      return () => { active = false; };
    }
    const loadDefaultAccount = async () => {
      try {
        const risks = await accountsApi.getRisk({ limit: 1 });
        let defaultId = risks[0]?.account_id;
        if (!defaultId) {
          const accts = await accountsApi.list({ limit: 1 });
          defaultId = accts[0]?.account_id;
        }
        if (active && defaultId) {
          setAccountIdInput(defaultId);
          loadAccount(defaultId);
        }
      } catch {
        // Leave input empty for manual inspection
      }
    };
    loadDefaultAccount();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadAccount(accountIdInput);
  };

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!explain) return;
    setSaving(true);
    setSaveMsg('');
    try {
      const saved = await casesApi.upsert({
        account_id: explain.account.account_id,
        status,
        notes,
      });
      setCaseData(saved);
      setSaveMsg('Case updated successfully.');
    } catch (err: any) {
      setSaveMsg(err?.response?.data?.detail || 'Failed to save case.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Investigation Centre</h1>
          <p className="text-sm text-slate-400">
            Deep-dive account profile, transaction timeline, path tracing, and case management
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={accountIdInput}
              onChange={(e) => setAccountIdInput(e.target.value)}
              placeholder="Enter Account ID..."
              className="bg-[#0B1221] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Inspect
          </button>
        </form>
      </div>

      {loading ? (
        <LoadingState message="Loading investigation dossier..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadAccount(accountIdInput)} />
      ) : !explain ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 cols */}
          <div className="lg:col-span-2 space-y-6">
            {/* Profile & Inbound/Outbound */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-panel rounded-xl p-4">
                <p className="text-xs text-slate-400">Account Profile</p>
                <p className="text-lg font-bold font-mono text-white mt-1">
                  {explain.account.account_id}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Bank: <span className="text-slate-200">{explain.account.bank_id}</span> • Age:{' '}
                  <span className="text-slate-200">{explain.account.age_days}d</span>
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <CategoryBadge category={explain.risk_score.category} />
                  <span className="font-mono text-xs text-white">
                    Score: {explain.risk_score.risk_score.toFixed(3)}
                  </span>
                </div>
              </div>

              <div className="glass-panel rounded-xl p-4">
                <p className="text-xs text-slate-400 flex items-center gap-1">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-400" />
                  Inbound Summary
                </p>
                <p className="text-lg font-bold font-mono text-white mt-1">
                  ${explain.inbound_summary.total_amount.toLocaleString()}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {explain.inbound_summary.tx_count} txs from {explain.inbound_summary.unique_senders}{' '}
                  senders
                </p>
              </div>

              <div className="glass-panel rounded-xl p-4">
                <p className="text-xs text-slate-400 flex items-center gap-1">
                  <ArrowUpRight className="h-3.5 w-3.5 text-purple-400" />
                  Outbound Summary
                </p>
                <p className="text-lg font-bold font-mono text-white mt-1">
                  ${explain.outbound_summary.total_amount.toLocaleString()}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {explain.outbound_summary.tx_count} txs to{' '}
                  {explain.outbound_summary.unique_receivers} receivers
                </p>
              </div>
            </div>

            {/* Traced Path */}
            {pathData && pathData.paths.length > 0 && (
              <div className="glass-panel rounded-xl p-4">
                <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-purple-400" />
                  Traced Cross-Bank Path
                </h3>
                <div className="space-y-2">
                  {pathData.paths.slice(0, 3).map((p, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-[#060B19]/80 border border-slate-800">
                      <p className="font-mono text-xs text-purple-300">{p.nodes.join(' → ')}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Hops: {p.total_hops} • Banks: {p.banks_traversed.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline */}
            <div className="glass-panel rounded-xl p-4">
              <h3 className="text-sm font-semibold text-white mb-3">Transaction Timeline</h3>
              <div className="max-h-72 overflow-y-auto space-y-2">
                {explain.timeline.map((ev, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#060B19]/60 border border-slate-800/80 text-xs"
                  >
                    <div>
                      <span
                        className={`font-semibold ${
                          ev.direction === 'inbound' ? 'text-emerald-400' : 'text-purple-400'
                        }`}
                      >
                        {ev.direction.toUpperCase()}
                      </span>{' '}
                      <span className="font-mono text-slate-200">{ev.counterparty_id}</span>
                      <span className="text-slate-500 ml-2">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-white">
                      ${ev.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right col: Case Management & Connected Accounts */}
          <div className="space-y-6">
            <form onSubmit={handleSaveCase} className="glass-panel rounded-xl p-4 space-y-4">
              <h3 className="text-sm font-semibold text-white">Case Management</h3>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Case Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full bg-[#060B19] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Open">Open</option>
                  <option value="In Review">In Review</option>
                  <option value="Escalated">Escalated</option>
                  <option value="Closed - Confirmed Mule">Closed - Confirmed Mule</option>
                  <option value="Closed - False Positive">Closed - False Positive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Analyst Notes</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Document investigation findings..."
                  className="w-full bg-[#060B19] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-500"
                />
              </div>
              {saveMsg && <p className="text-xs text-blue-400">{saveMsg}</p>}
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Case'}
              </button>
            </form>

            <div className="glass-panel rounded-xl p-4">
              <h3 className="text-sm font-semibold text-white mb-3">
                Connected Accounts ({explain.connected_accounts.length})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {explain.connected_accounts.map((ca) => (
                  <div
                    key={ca.account_id}
                    onClick={() => {
                      setAccountIdInput(ca.account_id);
                      loadAccount(ca.account_id);
                    }}
                    className="p-2.5 rounded-lg bg-[#060B19]/60 border border-slate-800 hover:border-blue-500/40 cursor-pointer text-xs flex justify-between"
                  >
                    <div>
                      <p className="font-mono text-blue-400">{ca.account_id}</p>
                      <p className="text-slate-500">{ca.bank_id}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-white">${ca.total_amount.toLocaleString()}</p>
                      <p className="text-slate-500">{ca.tx_count} txs</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
