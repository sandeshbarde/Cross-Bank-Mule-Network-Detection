import React, { useEffect, useMemo, useRef, useState } from 'react';
import CytoscapeComponent from 'react-cytoscapejs';
import type cytoscape from 'cytoscape';
import {
  Activity, Building2, Crosshair, GitBranch,
  Maximize2, Network, RotateCcw, Search, ShieldAlert, ZoomIn, ZoomOut,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { graphApi } from '../services/api';
import type { GraphCluster, GraphData, GraphNode, GraphPath } from '../types/api';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

type BankFilter = 'all' | string;
type FlowFilter = 'all' | 'cross-bank' | 'incoming' | 'outgoing';
const riskColor = (score: number) => score >= 0.7 ? '#ef4444' : score >= 0.5 ? '#f97316' : score >= 0.3 ? '#f59e0b' : '#3b82f6';

export const NetworkPage: React.FC = () => {
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [clusters, setClusters] = useState<GraphCluster[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [tracedPath, setTracedPath] = useState<GraphPath | null>(null);
  const [searchId, setSearchId] = useState('');
  const [bank, setBank] = useState<BankFilter>('all');
  const [flow, setFlow] = useState<FlowFilter>('all');
  const [panel, setPanel] = useState<'account' | 'clusters'>('account');
  const [focusMessage, setFocusMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const loadGraph = async () => {
    setLoading(true); setError('');
    try {
      const [g, c] = await Promise.all([graphApi.getGraph({ limit: 250 }), graphApi.getClusters()]);
      setGraphData(g); setClusters(c);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Could not load the network graph.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void loadGraph(); }, []);

  const banks = useMemo(() => [...new Set((graphData?.nodes ?? []).map((n) => n.bank_id).filter((v): v is string => Boolean(v)))].sort(), [graphData]);
  const filtered = useMemo(() => {
    if (!graphData) return { nodes: [], edges: [] };
    const visible = new Set(graphData.nodes.filter((n) => bank === 'all' || n.bank_id === bank).map((n) => n.id));
    let edges = graphData.edges.filter((e) => visible.has(e.source) && visible.has(e.target));
    if (flow === 'cross-bank') edges = edges.filter((e) => e.is_cross_bank);
    if (flow === 'incoming' && selectedNode) edges = edges.filter((e) => e.target === selectedNode.id);
    if (flow === 'outgoing' && selectedNode) edges = edges.filter((e) => e.source === selectedNode.id);
    return { nodes: graphData.nodes.filter((n) => visible.has(n.id)), edges };
  }, [graphData, bank, flow, selectedNode]);

  const elements = useMemo(() => [
    ...filtered.nodes.map((n) => ({ data: { id: n.id, label: n.label || n.id, bank_id: n.bank_id, risk_score: n.risk_score ?? 0, category: n.category || 'Low', cluster_id: n.cluster_id } })),
    ...filtered.edges.map((e, idx) => ({ data: { id: e.id || `edge-${idx}`, source: e.source, target: e.target, amount: e.amount, tx_count: e.tx_count, is_cross_bank: e.is_cross_bank } })),
  ], [filtered]);

  const stylesheet: any[] = [
    { selector: 'node', style: { 'background-color': (ele: any) => riskColor(Number(ele.data('risk_score') || 0)), label: '', color: '#e2e8f0', 'font-size': 10, 'font-weight': 600, 'text-outline-color': '#0b1220', 'text-outline-width': 2, width: 15, height: 15, 'border-width': 1.5, 'border-color': '#0b1220', 'min-zoomed-font-size': 8, 'transition-property': 'width height border-width', 'transition-duration': 130 } },
    { selector: 'node:selected, node.is-hovered', style: { label: 'data(label)', 'border-color': '#c4b5fd', 'border-width': 3, width: 24, height: 24, 'z-index': 10 } },
    { selector: 'edge', style: { width: 1.2, 'line-color': (ele: any) => ele.data('is_cross_bank') ? '#8b5cf6' : '#334155', 'target-arrow-color': (ele: any) => ele.data('is_cross_bank') ? '#8b5cf6' : '#475569', 'target-arrow-shape': 'triangle', 'arrow-scale': 0.75, 'curve-style': 'bezier', opacity: 0.5 } },
  ];

  const focusAccount = (id: string) => {
    const target = id.trim();
    if (!target || !cyRef.current) return;
    const node = cyRef.current.getElementById(target);
    if (!node.length) { setFocusMessage(`Account ${target} is not in the visible graph. Clear filters or check the ID.`); return; }
    setFocusMessage('');
    cyRef.current.elements().unselect();
    node.select();
    cyRef.current.animate({ center: { eles: node }, zoom: 1.8 }, { duration: 380 });
    const data = node.data();
    setSelectedNode({ id: data.id, label: data.label, bank_id: data.bank_id, risk_score: data.risk_score, category: data.category, cluster_id: data.cluster_id });
    setPanel('account');
    void graphApi.getPath(target).then(setTracedPath).catch(() => setTracedPath(null));
  };
  const handleSearch = (event: React.FormEvent) => { event.preventDefault(); focusAccount(searchId); };
  const resetView = () => { setBank('all'); setFlow('all'); setFocusMessage(''); cyRef.current?.elements().unselect(); setSelectedNode(null); setTracedPath(null); cyRef.current?.fit(undefined, 44); };

  if (loading) return <LoadingState message="Building cross-bank transaction graph…" />;
  if (error) return <ErrorState message={error} onRetry={loadGraph} />;
  if (!graphData || graphData.nodes.length === 0) return <EmptyState title="No network data yet" description="Generate or load transaction data to explore account relationships." />;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-blue-300"><Network className="h-3.5 w-3.5" /> Network intelligence</div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">Graph explorer</h1>
          <p className="mt-1 text-sm text-slate-400">Trace account relationships and cross-bank fund movement.</p>
        </div>
        <form onSubmit={handleSearch} className="flex w-full gap-2 sm:max-w-md">
          <label className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input aria-label="Find account in graph" value={searchId} onChange={(e) => setSearchId(e.target.value)} placeholder="Find an account ID" className="w-full rounded-lg border border-slate-700 bg-slate-900/70 py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15" />
          </label>
          <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"><Crosshair className="h-3.5 w-3.5" /><span>Focus</span></button>
        </form>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card flex items-center gap-3 rounded-xl px-4 py-3"><span className="rounded-lg bg-blue-500/10 p-2 text-blue-300"><Network className="h-4 w-4" /></span><div><p className="text-lg font-semibold text-white">{filtered.nodes.length.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wider text-slate-500">Visible accounts</p></div></div>
        <div className="glass-card flex items-center gap-3 rounded-xl px-4 py-3"><span className="rounded-lg bg-purple-500/10 p-2 text-purple-300"><GitBranch className="h-4 w-4" /></span><div><p className="text-lg font-semibold text-white">{filtered.edges.length.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wider text-slate-500">Relationships</p></div></div>
        <div className="glass-card flex items-center gap-3 rounded-xl px-4 py-3"><span className="rounded-lg bg-rose-500/10 p-2 text-rose-300"><ShieldAlert className="h-4 w-4" /></span><div><p className="text-lg font-semibold text-white">{clusters.length.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wider text-slate-500">Detected clusters</p></div></div>
        <div className="glass-card flex items-center gap-3 rounded-xl px-4 py-3"><span className="rounded-lg bg-emerald-500/10 p-2 text-emerald-300"><Building2 className="h-4 w-4" /></span><div><p className="text-lg font-semibold text-white">{banks.length.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wider text-slate-500">Banks represented</p></div></div>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-[#0a1120] shadow-xl shadow-black/10">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-900/45 px-3 py-3 sm:px-4">
            <div className="mr-auto flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-200"><Activity className="h-4 w-4 shrink-0 text-blue-400" /><span>Relationship map</span><span className="hidden font-normal text-slate-500 sm:inline">· Hover a node for its ID</span></div>
            <label className="sr-only" htmlFor="bank-filter">Filter graph by bank</label>
            <select id="bank-filter" value={bank} onChange={(e) => setBank(e.target.value)} className="rounded-md border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-blue-500"><option value="all">All banks</option>{banks.map((b) => <option key={b} value={b}>{b}</option>)}</select>
            <label className="sr-only" htmlFor="flow-filter">Filter graph by transaction direction</label>
            <select id="flow-filter" value={flow} onChange={(e) => setFlow(e.target.value as FlowFilter)} className="rounded-md border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-[11px] text-slate-200 outline-none focus:border-blue-500"><option value="all">All flows</option><option value="cross-bank">Cross-bank only</option><option value="incoming" disabled={!selectedNode}>Incoming to selection</option><option value="outgoing" disabled={!selectedNode}>Outgoing from selection</option></select>
            {(bank !== 'all' || flow !== 'all') && <button type="button" onClick={() => { setBank('all'); setFlow('all'); }} className="rounded-md px-2 py-2 text-[11px] font-medium text-blue-300 hover:bg-blue-500/10">Clear filters</button>}
            <span className="mx-1 hidden h-5 w-px bg-slate-700 sm:block" />
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => { const cy = cyRef.current; if (cy) cy.zoom({ level: Math.min(3, cy.zoom() * 1.2), renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }); }} className="rounded-md border border-slate-700 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><ZoomIn className="h-4 w-4" /></button>
              <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => { const cy = cyRef.current; if (cy) cy.zoom({ level: Math.max(0.2, cy.zoom() / 1.2), renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }); }} className="rounded-md border border-slate-700 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><ZoomOut className="h-4 w-4" /></button>
              <button type="button" aria-label="Fit graph to view" title="Fit graph to view" onClick={() => cyRef.current?.fit(undefined, 42)} className="rounded-md border border-slate-700 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><Maximize2 className="h-4 w-4" /></button>
              <button type="button" aria-label="Reset graph filters and selection" title="Reset graph" onClick={resetView} className="rounded-md border border-slate-700 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><RotateCcw className="h-4 w-4" /></button>
            </div>
          </div>
          {focusMessage && <p role="status" className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-200">{focusMessage}</p>}
          <div className="h-[min(68vh,760px)] min-h-[460px] w-full cursor-grab active:cursor-grabbing sm:min-h-[520px]">
            {filtered.nodes.length === 0 ? <div className="flex h-full items-center justify-center"><EmptyState title="No accounts match this bank" description="Choose another bank or reset the filters." /></div> : <CytoscapeComponent
              elements={elements}
              style={{ width: '100%', height: '100%', background: '#0a1120' }}
              stylesheet={stylesheet}
              layout={{ name: 'cose', animate: false, fit: true, padding: 42, nodeRepulsion: 7200, idealEdgeLength: 58, edgeElasticity: 80, gravity: 0.22, numIter: 700 }}
              cy={(cy: cytoscape.Core) => {
                cyRef.current = cy;
                cy.off('tap', 'node');
                cy.off('mouseover', 'node');
                cy.off('mouseout', 'node');
                cy.on('tap', 'node', (evt: cytoscape.EventObject) => {
                  const d = evt.target.data();
                  setSelectedNode({ id: d.id, label: d.label, bank_id: d.bank_id, risk_score: d.risk_score, category: d.category, cluster_id: d.cluster_id });
                  setPanel('account'); setFocusMessage('');
                  void graphApi.getPath(d.id).then(setTracedPath).catch(() => setTracedPath(null));
                });
                cy.on('mouseover', 'node', (evt: cytoscape.EventObject) => evt.target.addClass('is-hovered'));
                cy.on('mouseout', 'node', (evt: cytoscape.EventObject) => evt.target.removeClass('is-hovered'));
              }}
            />}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800 bg-slate-900/35 px-4 py-3 text-[10px] text-slate-400">
            <span className="font-semibold uppercase tracking-wider text-slate-500">Risk</span>
            {[['Low', '#3b82f6'], ['Medium', '#f59e0b'], ['High', '#f97316'], ['Critical', '#ef4444']].map(([label, color]) => <span key={label} className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />{label}</span>)}
            <span className="ml-auto inline-flex items-center gap-1.5"><i className="h-[2px] w-4 bg-purple-400" />Cross-bank</span><span className="inline-flex items-center gap-1.5"><i className="h-[2px] w-4 bg-slate-500" />Within-bank</span>
          </div>
        </section>

        <aside className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/35">
          <div className="grid grid-cols-2 border-b border-slate-800 p-1.5" role="tablist" aria-label="Network details">
            <button type="button" role="tab" aria-selected={panel === 'account'} onClick={() => setPanel('account')} className={`rounded-md px-3 py-2 text-xs font-medium ${panel === 'account' ? 'bg-blue-500/10 text-blue-200' : 'text-slate-400 hover:text-white'}`}>Account details</button>
            <button type="button" role="tab" aria-selected={panel === 'clusters'} onClick={() => setPanel('clusters')} className={`rounded-md px-3 py-2 text-xs font-medium ${panel === 'clusters' ? 'bg-blue-500/10 text-blue-200' : 'text-slate-400 hover:text-white'}`}>Clusters <span className="ml-1 text-slate-500">{clusters.length}</span></button>
          </div>
          {panel === 'account' ? <div className="flex-1 p-4">
            {selectedNode ? <div className="space-y-4">
              <div><div className="mb-2 flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: riskColor(Number(selectedNode.risk_score || 0)) }} /><span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Selected account</span></div><h2 className="break-all font-mono text-lg font-semibold text-white">{selectedNode.id}</h2><p className="mt-1 text-xs text-slate-400">{selectedNode.bank_id || 'Bank unavailable'}{selectedNode.cluster_id != null ? ` · Cluster ${selectedNode.cluster_id}` : ''}</p></div>
              <div className="grid grid-cols-2 gap-2"><div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3"><p className="text-[10px] uppercase tracking-wide text-slate-500">Risk score</p><p className="mt-1 text-xl font-semibold text-white">{Number(selectedNode.risk_score || 0).toFixed(2)}</p><div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, Number(selectedNode.risk_score || 0) * 100))}%`, backgroundColor: riskColor(Number(selectedNode.risk_score || 0)) }} /></div></div><div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3"><p className="text-[10px] uppercase tracking-wide text-slate-500">Category</p><p className="mt-1 text-sm font-semibold" style={{ color: riskColor(Number(selectedNode.risk_score || 0)) }}>{selectedNode.category || 'Unknown'}</p></div></div>
              <button type="button" onClick={() => navigate(`/investigation?accountId=${encodeURIComponent(selectedNode.id)}`)} className="w-full rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/15">Open investigation dossier</button>
              <div className="border-t border-slate-800 pt-3"><h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-200"><GitBranch className="h-3.5 w-3.5 text-purple-300" />Fund flow trace</h3>{!tracedPath ? <p className="text-xs text-slate-500">Loading connected path…</p> : tracedPath.paths.length === 0 ? <p className="text-xs text-slate-500">No traced flow is available for this account.</p> : <div className="space-y-2">{tracedPath.paths.slice(0, 3).map((path, idx) => <div key={`${path.nodes.join('-')}-${idx}`} className="rounded-lg border border-slate-800 bg-slate-950/35 p-3"><div className="mb-1 flex items-center justify-between text-[10px] text-slate-500"><span>{path.total_hops} hops</span><span>{path.banks_traversed.length} banks</span></div><p className="break-words font-mono text-[10px] leading-5 text-purple-200">{path.nodes.join(' → ')}</p><p className="mt-1 text-[10px] text-slate-500">Observed path volume: <span className="text-slate-300">${Number(path.total_amount || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></p></div>)}</div>}</div>
            </div> : <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center"><Crosshair className="mb-3 h-7 w-7 text-slate-600" /><h2 className="text-sm font-semibold text-slate-300">Select an account</h2><p className="mt-1 text-xs leading-5 text-slate-500">Choose a node in the map or search by account ID to inspect its bank, risk, and fund flow.</p></div>}
          </div> : <div className="max-h-[68vh] flex-1 space-y-2 overflow-y-auto p-3">
            {clusters.length === 0 ? <p className="px-2 py-8 text-center text-xs text-slate-500">No clusters are available.</p> : clusters.map((c) => <button type="button" key={c.cluster_id} onClick={() => { const id = c.accounts?.[0]; if (id) { setBank('all'); setFlow('all'); setSearchId(id); window.setTimeout(() => focusAccount(id), 30); } }} className="w-full rounded-lg border border-slate-800 bg-slate-950/35 p-3 text-left transition hover:border-blue-500/40 hover:bg-slate-900/70 focus:outline-none focus:ring-2 focus:ring-blue-500/30"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-100">Cluster {c.cluster_id}</span><span className="rounded-full bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-300">{c.size} accounts</span></div><p className="mt-2 line-clamp-2 text-[10px] leading-4 text-slate-400">Banks: {c.banks_involved.join(', ') || '—'}</p><div className="mt-2 flex items-center justify-between text-[10px] text-slate-500"><span>Avg risk <strong className="text-slate-300">{c.avg_risk_score.toFixed(2)}</strong></span><span>{c.cross_bank_edges} cross-bank links</span></div></button>)}
          </div>}
        </aside>
      </div>
    </div>
  );
};
