import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { intelligenceApi, metricsApi, type DriftReport } from '../services/api';
import type { ModelMetricsResponse } from '../types/api';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const ModelPerformancePage: React.FC = () => {
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null);
  const [drift, setDrift] = useState<DriftReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, driftRes] = await Promise.all([
        metricsApi.getMetrics(),
        intelligenceApi.getDrift().catch(() => null),
      ]);
      setMetrics(res);
      setDrift(driftRes);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load model performance metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  if (loading) return <LoadingState message="Evaluating rule-based and ML models..." />;
  if (error) return <ErrorState message={error} onRetry={fetchMetrics} />;
  if (!metrics) return <EmptyState />;

  const raw = metrics as any;
  const mc = raw?.model_comparison ?? {};
  const ruleBased = raw?.rule_based ?? mc?.baseline ?? {};
  const hubAware = raw?.hub_aware ?? mc?.hub_aware ?? {};
  const mlModel = raw?.ml_model ?? mc?.ml_gradient_boosting ?? {};
  const rocCurve = Array.isArray(raw?.roc_curve) ? raw.roc_curve : [];
  const thresholdComparison = Array.isArray(raw?.threshold_comparison) ? raw.threshold_comparison : [];

  const comparisonData = [
    {
      metric: 'Precision',
      RuleBased: Number(ruleBased.precision ?? 0),
      HubAware: Number(hubAware.precision ?? 0),
      ML: Number(mlModel.precision ?? 0),
    },
    {
      metric: 'Recall',
      RuleBased: Number(ruleBased.recall ?? 0),
      HubAware: Number(hubAware.recall ?? 0),
      ML: Number(mlModel.recall ?? 0),
    },
    {
      metric: 'F1 Score',
      RuleBased: Number(ruleBased.f1_score ?? ruleBased.f1 ?? 0),
      HubAware: Number(hubAware.f1_score ?? hubAware.f1 ?? 0),
      ML: Number(mlModel.f1_score ?? mlModel.f1 ?? 0),
    },
  ];

  const cm = mlModel.confusion_matrix ?? { tp: 0, fp: 0, tn: 0, fn: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Model Performance</h1>
        <p className="text-sm text-slate-400">
          Precision, Recall, F1, ROC curve, confusion matrix, and rule-based vs ML comparison
        </p>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-slate-400">ML Precision</p>
          <p className="text-2xl font-bold font-mono text-white mt-1">
            {(Number(mlModel.precision ?? 0) * 100).toFixed(1)}%
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-slate-400">ML Recall</p>
          <p className="text-2xl font-bold font-mono text-white mt-1">
            {(Number(mlModel.recall ?? 0) * 100).toFixed(1)}%
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-slate-400">ML F1 Score</p>
          <p className="text-2xl font-bold font-mono text-blue-400 mt-1">
            {(Number(mlModel.f1_score ?? mlModel.f1 ?? 0) * 100).toFixed(1)}%
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-slate-400">ML ROC-AUC</p>
          <p className="text-2xl font-bold font-mono text-purple-400 mt-1">
            {Number(mlModel.roc_auc ?? 0).toFixed(3)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Rule-Based vs ML Comparison</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="metric" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 1]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Bar dataKey="RuleBased" fill="#64748B" name="Baseline Rule" />
                <Bar dataKey="HubAware" fill="#8B5CF6" name="Hub-Aware Rule" />
                <Bar dataKey="ML" fill="#3B82F6" name="Gradient Boosting ML" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">ROC Curve</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="fpr" stroke="#64748B" fontSize={11} name="FPR" />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 1]} name="TPR" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    borderRadius: '8px',
                  }}
                />
                <Line type="monotone" dataKey="tpr" stroke="#3B82F6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Confusion Matrix & Threshold Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">ML Confusion Matrix</h2>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
              <p className="text-xs text-slate-400">True Positive (TP)</p>
              <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">{cm.tp}</p>
            </div>
            <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30">
              <p className="text-xs text-slate-400">False Positive (FP)</p>
              <p className="text-2xl font-bold font-mono text-red-400 mt-1">{cm.fp}</p>
            </div>
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
              <p className="text-xs text-slate-400">False Negative (FN)</p>
              <p className="text-2xl font-bold font-mono text-amber-400 mt-1">{cm.fn}</p>
            </div>
            <div className="p-4 rounded-lg bg-blue-500/10 border border-blue-500/30">
              <p className="text-xs text-slate-400">True Negative (TN)</p>
              <p className="text-2xl font-bold font-mono text-blue-400 mt-1">{cm.tn}</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 glass-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Threshold Comparison</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2 px-3">Threshold</th>
                  <th className="py-2 px-3">Precision</th>
                  <th className="py-2 px-3">Recall</th>
                  <th className="py-2 px-3">F1 Score</th>
                  <th className="py-2 px-3">FPR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {thresholdComparison.map((row: any) => (
                  <tr key={row.threshold} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 text-blue-400">{row.threshold.toFixed(2)}</td>
                    <td className="py-2 px-3 text-white">{(row.precision * 100).toFixed(1)}%</td>
                    <td className="py-2 px-3 text-white">{(row.recall * 100).toFixed(1)}%</td>
                    <td className="py-2 px-3 text-purple-400">{(row.f1_score * 100).toFixed(1)}%</td>
                    <td className="py-2 px-3 text-slate-300">{(row.fpr * 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Feature Drift Monitoring (PSI) */}
      {drift && (
        <div className="glass-card rounded-xl p-5 border border-slate-800/80">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Feature Drift Monitoring (PSI)</h2>
              <p className="text-xs text-slate-400">
                Baseline run ({drift.baseline_count} accounts) vs current run ({drift.current_count} accounts)
              </p>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/30">
              Experimental
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2 px-3">Feature</th>
                  <th className="py-2 px-3">PSI</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Baseline Mean</th>
                  <th className="py-2 px-3">Current Mean</th>
                  <th className="py-2 px-3">Missing Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {Object.entries(drift.features).map(([name, info]) => {
                  const badge =
                    info.status === 'stable'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : info.status === 'moderate_shift'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-red-500/15 text-red-300 border-red-500/30';
                  return (
                    <tr key={name} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 text-white">{name}</td>
                      <td className="py-2 px-3 text-blue-300">{info.psi.toFixed(4)}</td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] border ${badge}`}>
                          {info.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{info.baseline_mean.toFixed(4)}</td>
                      <td className="py-2 px-3 text-slate-300">{info.current_mean.toFixed(4)}</td>
                      <td className="py-2 px-3 text-slate-400">
                        {(info.current_missing_rate * 100).toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">{drift.disclaimer}</p>
        </div>
      )}
    </div>
  );
};
