import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  SearchCode,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navGroups = [
  {
    title: 'Overview',
    items: [{ to: '/', label: 'Executive Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Monitoring',
    items: [
      { to: '/transactions', label: 'Transactions', icon: Activity },
      { to: '/risk', label: 'Risk Analysis', icon: ShieldAlert },
    ],
  },
  {
    title: 'Network Intelligence',
    items: [{ to: '/network', label: 'Network Explorer', icon: Network }],
  },
  {
    title: 'Investigation',
    items: [{ to: '/investigation', label: 'Investigation Centre', icon: SearchCode }],
  },
  {
    title: 'Model Intelligence',
    items: [{ to: '/models', label: 'Model Performance & Drift', icon: BarChart3 }],
  },
  {
    title: 'Data & Governance',
    items: [{ to: '/reports', label: 'Reports & Audit', icon: FileText }],
  },
];

const routeTitles: Record<string, string> = {
  '/': 'Executive Dashboard',
  '/transactions': 'Transaction Monitoring',
  '/risk': 'Risk Analysis',
  '/network': 'Network Intelligence',
  '/investigation': 'Investigation Centre',
  '/models': 'Model Performance & Drift',
  '/reports': 'Reports & Audit',
};

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const currentTitle = routeTitles[location.pathname] ?? 'Intelligence Console';

  return (
    <div className="min-h-screen bg-[#060B19] text-slate-100 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#0B1221] border-r border-slate-800/80 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-sm tracking-tight text-white block">FIN06 Intelligence X</span>
              <span className="text-[10px] uppercase tracking-widest text-blue-400 font-semibold">
                Cross-Bank AML
              </span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                          isActive
                            ? 'bg-gradient-to-r from-blue-600/25 to-purple-600/15 text-white border border-blue-500/30 shadow-sm'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <div className="glass-card rounded-lg p-3 mb-3">
            <p className="text-xs font-semibold text-white truncate">{user?.username || 'Analyst'}</p>
            <p className="text-[11px] text-purple-400 font-medium mt-0.5">{user?.role || 'Viewer'}</p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-red-500/15 border border-slate-800 hover:border-red-500/30 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-[#0B1221]/80 backdrop-blur-md border-b border-slate-800/80 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 hidden sm:inline">FIN06</span>
                <span className="text-slate-600 hidden sm:inline">/</span>
                <span className="text-slate-100 font-semibold">{currentTitle}</span>
              </div>
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30">
                Simulation
              </span>
            </div>
          </div>
          <div className="text-xs text-slate-400 font-mono hidden sm:block">
            API: http://localhost:8000/api
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-x-hidden">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
};
