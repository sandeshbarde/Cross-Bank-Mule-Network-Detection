import axios from 'axios';
import type {
  Account,
  AccountExplain,
  DashboardSummary,
  GraphCluster,
  GraphData,
  GraphPath,
  InvestigationCase,
  LoginResponse,
  ModelMetricsResponse,
  ReportSummary,
  RiskScoreItem,
  Transaction,
  User,
} from '../types/api';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const rawBaseUrl =
  import.meta.env.VITE_API_URL ||
  (isLocalHost
    ? 'http://localhost:8000/api'
    : 'https://cross-bank-mule-network-detection.onrender.com/api');

const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
const API_BASE_URL = normalizedBaseUrl.endsWith('/api')
  ? normalizedBaseUrl
  : `${normalizedBaseUrl}/api`;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 45000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('aml_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('aml_token');
      localStorage.removeItem('aml_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: async (username: string, password: string): Promise<LoginResponse> => {
    const { data } = await apiClient.post<LoginResponse>('/auth/login', {
      username,
      password,
    });
    return data;
  },
  me: async (): Promise<User> => {
    const { data } = await apiClient.get<User>('/auth/me');
    return data;
  },
};

export const dashboardApi = {
  getSummary: async (): Promise<DashboardSummary> => {
    const { data } = await apiClient.get<DashboardSummary>('/dashboard/summary');
    return data;
  },
  runDetection: async (
    threshold = 0.7,
    mode: 'baseline' | 'hub_aware' | 'ml' = 'hub_aware'
  ): Promise<{ run_id?: string; mode?: string; threshold?: number; total_accounts?: number; flagged_count?: number; metrics?: Record<string, unknown> }> => {
    const { data } = await apiClient.post('/detection/run', { mode, threshold });
    return data;
  },
  generateDataset: async (
    seed = 42,
    runDetection = true
  ): Promise<{ seed?: number; accounts_count?: number; transactions_count?: number }> => {
    const { data } = await apiClient.post('/dataset/generate', {
      seed,
      run_detection: runDetection,
    });
    return data;
  },
};

export const transactionsApi = {
  list: async (params?: {
    search?: string;
    bank?: string;
    bank_id?: string;
    min_amount?: number;
    max_amount?: number;
    start_date?: string;
    end_date?: string;
    suspicious_only?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ items: Transaction[]; total: number } | Transaction[]> => {
    const queryParams = params
      ? {
          search: params.search,
          bank_id: params.bank_id ?? params.bank,
          min_amount: params.min_amount,
          suspicious_only: params.suspicious_only,
          limit: params.limit,
          offset: params.offset,
        }
      : undefined;
    const { data } = await apiClient.get('/transactions', { params: queryParams });
    return data;
  },
};

const normalizeRiskItem = (raw: any): RiskScoreItem => {
  const score = Number(raw?.risk_score ?? raw?.score ?? 0);
  const features = raw?.features ?? {
    rapid_pass: Number(raw?.rapid_pass ?? 0),
    new_acc: Number(raw?.new_acc ?? 0),
    cross_bank: Number(raw?.cross_bank ?? 0),
    n_peers: Number(raw?.n_peers ?? 0),
  };
  return {
    account_id: String(raw?.account_id ?? raw?.id ?? ''),
    bank_id: String(raw?.bank_id ?? ''),
    bank_name: raw?.bank_name,
    risk_score: score,
    ml_probability: raw?.ml_probability,
    category: raw?.category ?? 'Low',
    detection_variant: String(raw?.detection_variant ?? raw?.mode ?? 'hub_aware'),
    threshold: Number(raw?.threshold ?? 0.7),
    features: {
      rapid_pass: Number(features.rapid_pass ?? 0),
      new_acc: Number(features.new_acc ?? 0),
      cross_bank: Number(features.cross_bank ?? 0),
      n_peers: Number(features.n_peers ?? 0),
    },
    reason_codes: Array.isArray(raw?.reason_codes) ? raw.reason_codes : [],
    is_mule_ground_truth: raw?.is_mule_ground_truth ?? raw?.is_mule,
  };
};

export const accountsApi = {
  list: async (params?: { search?: string; bank?: string; bank_id?: string; limit?: number }): Promise<Account[]> => {
    const queryParams = params
      ? { bank_id: params.bank_id ?? params.bank, limit: params.limit }
      : undefined;
    const { data } = await apiClient.get<any>('/accounts', { params: queryParams });
    const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
    return items.map((a: any) => ({
      ...a,
      account_id: String(a?.account_id ?? a?.id ?? ''),
    }));
  },
  getRisk: async (params?: {
    variant?: string;
    threshold?: number;
    category?: string;
    bank?: string;
    limit?: number;
    offset?: number;
  }): Promise<RiskScoreItem[]> => {
    const { data } = await apiClient.get<any>('/accounts/risk', { params });
    const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
    return items.map(normalizeRiskItem);
  },
  getExplain: async (accountId: string): Promise<AccountExplain> => {
    const { data } = await apiClient.get<AccountExplain>(`/accounts/${accountId}/explain`);
    return data;
  },
};

export const graphApi = {
  getGraph: async (params?: { min_risk?: number; limit?: number }): Promise<GraphData> => {
    const { data } = await apiClient.get<any>('/graph', {
      params: params ? { limit_nodes: params.limit } : undefined,
    });
    const nodes = Array.isArray(data?.nodes)
      ? data.nodes.map((n: any) => ({ ...n, risk_score: Number(n?.risk_score ?? n?.score ?? 0) }))
      : [];
    const edges = Array.isArray(data?.edges) ? data.edges : [];
    return { nodes, edges };
  },
  getClusters: async (): Promise<GraphCluster[]> => {
    const { data } = await apiClient.get<any>('/graph/clusters');
    const items = Array.isArray(data)
      ? data
      : Array.isArray(data?.clusters)
        ? data.clusters
        : [];
    return items.map((c: any, idx: number) => ({
      cluster_id: c?.cluster_id ?? idx + 1,
      size: Number(c?.size ?? (Array.isArray(c?.accounts) ? c.accounts.length : 0)),
      accounts: Array.isArray(c?.accounts) ? c.accounts : [],
      banks_involved: Array.isArray(c?.banks_involved)
        ? c.banks_involved
        : Array.isArray(c?.banks)
          ? c.banks
          : [],
      avg_risk_score: Number(c?.avg_risk_score ?? c?.avg_score ?? 0),
      total_volume: Number(c?.total_volume ?? 0),
      cross_bank_edges: Number(c?.cross_bank_edges ?? 0),
    }));
  },
  getPath: async (accountId: string): Promise<GraphPath> => {
    const { data } = await apiClient.get<any>(`/graph/path/${accountId}`);
    const rawPaths = Array.isArray(data?.paths) ? data.paths : [];
    const paths = rawPaths.map((p: any) => {
      if (Array.isArray(p)) {
        return {
          nodes: p.map(String),
          edges: [],
          total_hops: Math.max(0, p.length - 1),
          total_amount: 0,
          banks_traversed: [],
        };
      }
      return {
        nodes: Array.isArray(p?.nodes) ? p.nodes : [],
        edges: Array.isArray(p?.edges) ? p.edges : [],
        total_hops: Number(p?.total_hops ?? Math.max(0, (p?.nodes?.length ?? 1) - 1)),
        total_amount: Number(p?.total_amount ?? 0),
        banks_traversed: Array.isArray(p?.banks_traversed) ? p.banks_traversed : [],
      };
    });
    return { account_id: String(data?.account_id ?? accountId), paths };
  },
};

export const metricsApi = {
  getMetrics: async (): Promise<ModelMetricsResponse> => {
    const { data } = await apiClient.get<ModelMetricsResponse>('/metrics');
    return data;
  },
};

export const casesApi = {
  list: async (accountId?: string): Promise<InvestigationCase[]> => {
    const { data } = await apiClient.get<InvestigationCase[]>('/cases', {
      params: accountId ? { account_id: accountId } : undefined,
    });
    return data;
  },
  upsert: async (payload: {
    account_id: string;
    status: string;
    notes: string;
  }): Promise<InvestigationCase> => {
    const { data } = await apiClient.post<InvestigationCase>('/cases', payload);
    return data;
  },
};

export const reportsApi = {
  getSummary: async (): Promise<ReportSummary> => {
    const { data } = await apiClient.get<ReportSummary>('/reports/summary');
    return data;
  },
  downloadCsv: async (): Promise<Blob> => {
    const { data } = await apiClient.get('/reports/csv', { responseType: 'blob' });
    return data;
  },
};

export interface TemporalProfile {
  account_id: string;
  total_transactions: number;
  inflow_count: number;
  outflow_count: number;
  total_inflow_amount: number;
  total_outflow_amount: number;
  inflow_outflow_ratio: number;
  velocity_per_day: number;
  active_span_days: number;
  avg_inflow_outflow_lag_minutes: number | null;
  min_inflow_outflow_lag_minutes: number | null;
  dormant_gaps: Array<{ start: string; end: string; gap_days: number }>;
  daily_activity: Array<{ date: string; count: number }>;
  amount_stats: { min: number; max: number; mean: number; median: number; std: number };
  note: string;
}

export interface DriftFeatureReport {
  psi: number;
  status: 'stable' | 'moderate_shift' | 'significant_shift';
  baseline_mean: number;
  current_mean: number;
  baseline_missing_rate: number;
  current_missing_rate: number;
}

export interface DriftReport {
  generated_at: string;
  baseline_count: number;
  current_count: number;
  baseline_run_id?: string;
  current_run_id?: string;
  features: Record<string, DriftFeatureReport>;
  disclaimer: string;
}

export const intelligenceApi = {
  getTemporal: async (accountId: string): Promise<TemporalProfile> => {
    const { data } = await apiClient.get<TemporalProfile>(`/accounts/${accountId}/temporal`);
    return data;
  },
  getDrift: async (): Promise<DriftReport> => {
    const { data } = await apiClient.get<DriftReport>('/monitoring/drift');
    return data;
  },
};
