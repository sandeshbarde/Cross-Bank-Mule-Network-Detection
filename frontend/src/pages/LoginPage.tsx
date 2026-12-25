import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, User as UserIcon, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const message = Array.isArray(detail)
        ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(', ')
        : typeof detail === 'string'
          ? detail
          : 'Invalid credentials or backend unreachable.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060B19] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel w-full max-w-md rounded-2xl p-8 relative z-10 shadow-2xl"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="h-12 w-12 shrink-0 rounded-xl border border-blue-400/20 bg-slate-950/60 p-0.5 shadow-lg shadow-blue-500/10">
            <img src="/muleguard-logo.svg" alt="MuleGuard AML logo" className="h-full w-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">MuleGuard AML</h1>
            <p className="text-xs text-slate-400">Cross-Bank Mule Network Detection</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Username</label>
            <div className="relative">
              <UserIcon className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin / analyst / viewer"
                className="w-full bg-[#060B19]/80 border border-slate-700/80 rounded-lg pl-10 pr-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#060B19]/80 border border-slate-700/80 rounded-lg pl-10 pr-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? 'Authenticating...' : 'Sign In to Command Center'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800/80">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5 text-center">
            Demo Credentials (Click to Fill)
          </p>
          <div className="grid grid-cols-1 gap-2">
            {[
              { role: 'Administrator', user: 'admin', pass: 'admin123' },
              { role: 'Fraud Analyst', user: 'analyst', pass: 'analyst123' },
              { role: 'Viewer', user: 'viewer', pass: 'viewer123' },
            ].map((cred) => (
              <button
                key={cred.user}
                type="button"
                onClick={() => {
                  setUsername(cred.user);
                  setPassword(cred.pass);
                }}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#060B19]/70 hover:bg-slate-800/70 border border-slate-800 hover:border-blue-500/40 text-xs transition-colors text-left"
              >
                <span className="font-medium text-slate-200">{cred.role}</span>
                <span className="font-mono text-[11px] text-blue-400">
                  {cred.user} / {cred.pass}
                </span>
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 text-center mt-4">
          Authorized FinTech AML Surveillance Environment. All actions are audit-logged.
        </p>
      </motion.div>
    </div>
  );
};
