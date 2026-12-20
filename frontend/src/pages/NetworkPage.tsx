import React, { useEffect, useRef, useState } from 'react';
import CytoscapeComponent from 'react-cytoscapejs';
import type cytoscape from 'cytoscape';
import { GitBranch, Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { graphApi } from '../services/api';
import type { GraphCluster, GraphData, GraphPath } from '../types/api';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';

export const NetworkPage: React.FC = () => {
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [clusters, setClusters] = useState<GraphCluster[]>([]);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [tracedPath, setTracedPath] = useState<GraphPath | null>(null);
  const [searchId, setSearchId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGraph = async () => {
    setLoading(true);
    setError('');
    try {
      const [g, c] = await Promise.all([graphApi.getGraph({ limit: 250 }), graphApi.getClusters()]);
      setGraphData(g);
      setClusters(c);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load network graph.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, []);

  const handleSearchFocus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cyRef.current || !searchId.trim()) return;
    const node = cyRef.current.getElementById(searchId.trim());
    if (node && node.length > 0) {
      cyRef.current.animate({ center: { eles: node }, zoom: 2 }, { duration: 400 });
      node.select();
      setSelectedNode(node.data());
    }
  };

  const handleTracePath = async (accountId: string) => {
    try {
      const res = await graphApi.getPath(accountId);
      setTracedPath(res);
    } catch {
      setTracedPath(null);
    }
  };

  if (loading) return <LoadingState message="Building cross-bank transaction graph..." />;
  if (error) return <ErrorState message={error} onRetry={loadGraph} />;
  if (!graphData || graphData.nodes.length === 0) return <EmptyState />;

  const elements = [
    ...graphData.nodes.map((n) => ({
      data: {
        id: n.id,
        label: n.label || n.id,
        bank_id: n.bank_id,
        risk_score: n.risk_score ?? 0,
        category: n.category || 'Low',
      },
    })),
    ...graphData.edges.map((e, idx) => ({
      data: {
        id: e.id || `e-${idx}`,
        source: e.source,
        target: e.target,
        amount: e.amount,
        is_cross_bank: e.is_cross_bank,
      },
    })),
  ];

  const stylesheet: any[] = [
    {
      selector: 'node',
      style: {
        'background-color': (ele: any) => {
          const score = ele.data('risk_score') || 0;
          if (score >= 0.7) return '#EF4444';
          if (score >= 0.5) return '#F97316';
          if (score >= 0.3) return '#F59E0B';
          return '#3B82F6';
        },
        label: 'data(label)',
        color: '#E2E8F0',
        'font-size': '9px',
        width: 24,
        height: 24,
        'border-width': 2,
        'border-color': '#0F172A',
      },
    },
    {
      selector: 'node:selected',
      style: {
        'border-color': '#A855F7',
        'border-width': 3,
        width: 32,
        height: 32,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.5,
        'line-color': (ele: any) => (ele.data('is_cross_bank') ? '#8B5CF6' : '#334155'),
        'target-arrow-color': (ele: any) => (ele.data('is_cross_bank') ? '#8B5CF6' : '#334155'),
        'target-arrow-shape': 'triangle',
        'curve-style': 'bezier',
        opacity: 0.75,
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Network Intelligence</h1>
          <p className="text-sm text-slate-400">
            Interactive Cytoscape.js graph of cross-bank mule clusters and fund flows
          </p>
        </div>

        <form onSubmit={handleSearchFocus} className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="Focus Account ID..."
              className="bg-[#0B1221] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Focus
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 glass-panel rounded-xl overflow-hidden relative h-[560px]">
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <button
              onClick={() => cyRef.current?.zoom((cyRef.current.zoom() || 1) * 1.2)}
              className="p-2 rounded-lg bg-[#0B1221]/90 border border-slate-700 text-slate-300 hover:text-white"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() => cyRef.current?.zoom((cyRef.current.zoom() || 1) * 0.8)}
              className="p-2 rounded-lg bg-[#0B1221]/90 border border-slate-700 text-slate-300 hover:text-white"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => cyRef.current?.fit()}
              className="p-2 rounded-lg bg-[#0B1221]/90 border border-slate-700 text-slate-300 hover:text-white"
              title="Fit Graph"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>

          <CytoscapeComponent
            elements={elements}
            style={{ width: '100%', height: '100%', background: '#060B19' }}
            stylesheet={stylesheet}
            layout={{ name: 'cose', animate: false }}
            cy={(cy: cytoscape.Core) => {
              cyRef.current = cy;
              cy.on('tap', 'node', (evt: cytoscape.EventObject) => {
                const d = evt.target.data();
                setSelectedNode(d);
                handleTracePath(d.id);
              });
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="glass-panel rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-3">Selected Node</h3>
            {selectedNode ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Account ID</span>
                  <span className="font-mono text-blue-400">{selectedNode.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Bank</span>
                  <span className="text-white">{selectedNode.bank_id || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Risk Score</span>
                  <span className="font-mono font-bold text-white">
                    {Number(selectedNode.risk_score || 0).toFixed(2)}
                  </span>
                </div>
                {tracedPath && tracedPath.paths.length > 0 && (
                  <div className="pt-2 border-t border-slate-800">
                    <p className="text-slate-400 mb-1 flex items-center gap-1">
                      <GitBranch className="h-3.5 w-3.5 text-purple-400" />
                      Traced Chain ({tracedPath.paths[0].total_hops} hops)
                    </p>
                    <p className="font-mono text-[11px] text-purple-300 break-all">
                      {tracedPath.paths[0].nodes.join(' → ')}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Click any node in the graph to inspect &amp; trace.</p>
            )}
          </div>

          <div className="glass-panel rounded-xl p-4 max-h-80 overflow-y-auto">
            <h3 className="text-sm font-semibold text-white mb-3">
              Suspicious Clusters ({clusters.length})
            </h3>
            <div className="space-y-2">
              {clusters.map((c) => (
                <div
                  key={c.cluster_id}
                  className="p-2.5 rounded-lg bg-[#060B19]/70 border border-slate-800 text-xs"
                >
                  <div className="flex justify-between font-semibold text-white">
                    <span>Cluster #{c.cluster_id}</span>
                    <span className="text-red-400">{c.size} accts</span>
                  </div>
                  <p className="text-slate-400 mt-1">
                    Banks: {c.banks_involved.join(', ')} • Avg Risk: {c.avg_risk_score.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
