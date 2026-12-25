import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Bell,
  ChevronLeft,
  ChevronRight,
  Command,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Network,
  Search,
  SearchCode,
  Settings2,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { dashboardApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

const navGroups = [
  {
    title: 'Overview',
    items: [{ to: '/', label: 'Intelligence overview', icon: LayoutDashboard }],
  },
  {
    title: 'Investigation',
    items: [
      { to: '/risk', label: 'Risk alerts', icon: ShieldAlert },
      { to: '/network', label: 'Graph explorer', icon: Network },
      { to: '/investigation', label: 'Account investigations', icon: SearchCode },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { to: '/models', label: 'Model laboratory', icon: Activity },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/transactions', label: 'Transactions', icon: Command },
      { to: '/reports', label: 'Reports & audit', icon: FileText },
    ],
  },
];

const routeTitles: Record<string, string> = {
  '/': 'Intelligence overview',
  '/transactions': 'Transaction monitoring',
  '/risk': 'Risk alerts',
  '/network': 'Graph explorer',
  '/investigation': 'Account investigations',
  '/models': 'Model laboratory',
  '/reports': 'Reports & audit',
};

type ActivityItem = {
  id: string | number;
  action: string;
  actor?: string;
  entity_id?: string;
  entity_type?: string;
  created_at?: string;
};

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('muleguard_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const currentTitle = routeTitles[location.pathname] ?? 'Intelligence console';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('muleguard_theme', theme);
  }, [theme]);

  const handleGlobalSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const accountId = query.trim();
    if (!accountId) return;
    navigate(`/investigation?accountId=${encodeURIComponent(accountId)}`);
    setSidebarOpen(false);
    setQuery('');
  };

  const toggleNotifications = async () => {
    const opening = !notificationsOpen;
    setNotificationsOpen(opening);
    if (opening && activity.length === 0) {
      setActivityLoading(true);
      try {
        const summary = (await dashboardApi.getSummary()) as any;
        const items = Array.isArray(summary.recent_activity) ? summary.recent_activity : [];
        setActivity(items.slice(0, 6));
      } catch {
        setActivity([]);
      } finally {
        setActivityLoading(false);
      }
    }
  };

  return (
    <div className="app-shell flex min-h-screen text-slate-100">
      <AnimatePresence>
        {sidebarOpen && (
          <motion.button
            aria-label="Close navigation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/65 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={`app-sidebar fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-800/80 transition-[width,transform] duration-200 lg:static lg:translate-x-0 ${
          sidebarCollapsed ? 'w-[5.25rem]' : 'w-64'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className={`flex h-[72px] items-center border-b border-slate-800/80 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-400/15 bg-slate-950/60 p-0.5">
              <img src="/muleguard-logo.svg" alt="MuleGuard AML logo" className="h-full w-full object-contain" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-white">MuleGuard AML</span>
                <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">Financial intelligence</span>
              </div>
            )}
          </div>
          {!sidebarCollapsed && <button aria-label="Close navigation" onClick={() => setSidebarOpen(false)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-white lg:hidden"><X className="h-4 w-4" /></button>}
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {navGroups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              {!sidebarCollapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{group.title}</p>}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      title={sidebarCollapsed ? item.label : undefined}
                      aria-label={item.label}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) => `group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-[13px] font-medium transition-colors ${sidebarCollapsed ? 'justify-center' : ''} ${isActive ? 'border-blue-400/20 bg-blue-500/10 text-blue-200' : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'}`}
                    >
                      <Icon className="h-[17px] w-[17px] shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          {!sidebarCollapsed && (
            <div className="mb-3 flex items-center gap-3 rounded-lg border border-slate-800/80 bg-slate-900/40 p-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-semibold text-indigo-200">{(user?.username?.[0] ?? 'A').toUpperCase()}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{user?.username || 'Analyst'}</p>
                <p className="mt-0.5 truncate text-[10px] text-slate-500">{user?.role || 'Viewer'}</p>
              </div>
              <button onClick={logout} aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><LogOut className="h-4 w-4" /></button>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            className={`hidden w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-800 hover:text-slate-200 lg:flex ${sidebarCollapsed ? 'justify-center' : ''}`}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /> Collapse navigation</>}
          </button>
          {sidebarCollapsed && <button onClick={logout} aria-label="Sign out" title="Sign out" className="mt-1 flex w-full justify-center rounded-lg p-2.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><LogOut className="h-4 w-4" /></button>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header sticky top-0 z-20 border-b border-slate-800/70 backdrop-blur-xl">
          <div className="flex min-h-[72px] items-center gap-3 px-4 sm:px-6 xl:px-8">
            <button onClick={() => setSidebarOpen(true)} aria-label="Open navigation" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"><Menu className="h-5 w-5" /></button>
            <div className="hidden min-w-0 items-center gap-2 text-xs sm:flex">
              <span className="text-slate-500">FIN06</span><span className="text-slate-700">/</span>
              <span className="truncate font-semibold text-slate-100">{currentTitle}</span>
            </div>
            <form onSubmit={handleGlobalSearch} role="search" className="relative ml-auto w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                aria-label="Search for an account"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search account ID…"
                className="app-search w-full rounded-lg border border-slate-800 bg-slate-900/60 py-2.5 pl-9 pr-12 text-xs text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-400/50 focus:ring-2 focus:ring-blue-500/10"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-500 md:inline-flex">Enter</span>
            </form>
            <div className="relative flex shrink-0 items-center gap-1">
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button onClick={toggleNotifications} aria-label="Recent activity" aria-expanded={notificationsOpen} className="relative rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
                <Bell className="h-4 w-4" />
                {activity.length > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-blue-400" />}
              </button>
              {notificationsOpen && (
                <div className="app-popover absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-slate-700/80 p-3 shadow-2xl shadow-black/30">
                  <div className="mb-2 flex items-center justify-between px-1"><h2 className="text-xs font-semibold text-white">Recent activity</h2><button onClick={() => setNotificationsOpen(false)} aria-label="Close activity" className="rounded p-1 text-slate-500 hover:text-white"><X className="h-3.5 w-3.5" /></button></div>
                  {activityLoading ? <p className="px-1 py-4 text-xs text-slate-500">Loading recent activity…</p> : activity.length === 0 ? <p className="px-1 py-4 text-xs text-slate-500">No recent activity is available.</p> : <div className="max-h-80 space-y-1 overflow-y-auto">{activity.map((item) => <div key={item.id} className="rounded-lg px-2.5 py-2 hover:bg-slate-800/70"><p className="text-xs font-medium text-slate-200">{item.action.replace(/_/g, ' ')}</p><p className="mt-1 text-[10px] text-slate-500">{item.actor || 'System'} · {item.entity_id || item.entity_type || 'event'}</p><p className="mt-0.5 text-[10px] text-slate-600">{item.created_at ? new Date(item.created_at).toLocaleString() : 'Timestamp unavailable'}</p></div>)}</div>}
                  <button onClick={() => { setNotificationsOpen(false); navigate('/reports'); }} className="mt-2 w-full rounded-lg border border-slate-800 px-2 py-2 text-[11px] font-medium text-blue-300 hover:bg-slate-800/70">Open audit center</button>
                </div>
              )}
              <div className="ml-1 hidden items-center gap-2 border-l border-slate-800 pl-3 md:flex">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-400/20 bg-indigo-500/10 text-[11px] font-semibold text-indigo-200">{(user?.username?.[0] ?? 'A').toUpperCase()}</div>
                <div className="hidden max-w-28 xl:block"><p className="truncate text-[11px] font-semibold text-slate-200">{user?.username || 'Analyst'}</p><p className="truncate text-[10px] text-slate-500">{user?.role || 'Viewer'}</p></div>
              </div>
              <button onClick={() => setNotificationsOpen(false)} aria-label="Application settings" title="Application settings" className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-200 xl:inline-flex"><Settings2 className="h-4 w-4" /></button>
            </div>
          </div>
        </header>

        <main className="app-content min-h-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
};
