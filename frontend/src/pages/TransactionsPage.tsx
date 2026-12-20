import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Filter, Search, X } from 'lucide-react';
import { transactionsApi } from '../services/api';
import type { Transaction } from '../types/api';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const TransactionsPage: React.FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const [search, setSearch] = useState('');
  const [bank, setBank] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);

  const fetchTransactions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await transactionsApi.list({
        search: search || undefined,
        bank: bank || undefined,
        min_amount: minAmount ? Number(minAmount) : undefined,
        max_amount: maxAmount ? Number(maxAmount) : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        suspicious_only: suspiciousOnly || undefined,
        limit: 100,
      });
      const items = Array.isArray(res) ? res : res.items || [];
      setTransactions(items);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load transactions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [suspiciousOnly]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTransactions();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Transaction Monitoring</h1>
        <p className="text-sm text-slate-400">
          Real-time cross-bank payment stream with suspicious indicator flagging
        </p>
      </div>

      {/* Filters */}
      <form onSubmit={handleFilterSubmit} className="glass-panel rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search account ID or tx ID..."
              className="w-full bg-[#060B19] border border-slate-700/80 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <input
            type="text"
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            placeholder="Bank (e.g. BANK_A)"
            className="bg-[#060B19] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            type="number"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            placeholder="Min Amount ($)"
            className="bg-[#060B19] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            type="number"
            value={maxAmount}
            onChange={(e) => setMaxAmount(e.target.value)}
            placeholder="Max Amount ($)"
            className="bg-[#060B19] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-500 text-white rounded-lg px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Filter className="h-3.5 w-3.5" />
            Apply Filters
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-[#060B19] border border-slate-700/80 rounded px-2 py-1 text-xs text-white"
            />
            <span>To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-[#060B19] border border-slate-700/80 rounded px-2 py-1 text-xs text-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={suspiciousOnly}
              onChange={(e) => setSuspiciousOnly(e.target.checked)}
              className="rounded border-slate-700 bg-[#060B19] text-blue-600"
            />
            Suspicious indicators only
          </label>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={selectedTx ? 'lg:col-span-2' : 'lg:col-span-3'}>
          {loading ? (
            <LoadingState message="Querying transaction ledger..." />
          ) : error ? (
            <ErrorState message={error} onRetry={fetchTransactions} />
          ) : transactions.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="glass-panel rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0B1221] text-xs uppercase text-slate-400">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Sender → Receiver</th>
                      <th className="py-3 px-4">Banks</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Indicators</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {transactions.map((tx) => (
                      <tr
                        key={tx.id || tx.transaction_id}
                        onClick={() => setSelectedTx(tx)}
                        className={`cursor-pointer transition-colors ${
                          selectedTx?.id === tx.id ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                          {new Date(tx.timestamp).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-white">
                          <span className="text-blue-400">{tx.source_account_id || tx.sender_id}</span>
                          <ArrowRight className="inline h-3 w-3 mx-1.5 text-slate-500" />
                          <span className="text-purple-400">{tx.target_account_id || tx.receiver_id}</span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300">
                          {tx.sender_bank || '—'} → {tx.receiver_bank || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-white">
                          ${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4">
                          {tx.is_suspicious || (tx.suspicious_indicators && tx.suspicious_indicators.length > 0) ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-red-500/15 text-red-400 border border-red-500/30">
                              <AlertTriangle className="h-3 w-3" />
                              Flagged
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Normal</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Detail Panel */}
        {selectedTx && (
          <div className="glass-panel rounded-xl p-5 h-fit sticky top-20">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Transaction Detail</h3>
              <button onClick={() => setSelectedTx(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Transaction ID</span>
                <span className="font-mono text-white">{selectedTx.transaction_id || selectedTx.id}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Sender</span>
                <span className="font-mono text-blue-400">
                  {selectedTx.source_account_id || selectedTx.sender_id} ({selectedTx.sender_bank || 'N/A'})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Receiver</span>
                <span className="font-mono text-purple-400">
                  {selectedTx.target_account_id || selectedTx.receiver_id} ({selectedTx.receiver_bank || 'N/A'})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Amount</span>
                <span className="font-mono font-bold text-white">
                  ${selectedTx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-800">
                <span className="text-slate-400">Cross-Bank</span>
                <span className="text-white">{selectedTx.is_cross_bank ? 'Yes' : 'No'}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-1.5">Suspicious Indicators</span>
                {selectedTx.suspicious_indicators && selectedTx.suspicious_indicators.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTx.suspicious_indicators.map((ind, i) => (
                      <span
                        key={i}
                        className="px-2 py-1 rounded bg-red-500/15 text-red-300 border border-red-500/30 text-[11px]"
                      >
                        {ind}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500">None detected</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
