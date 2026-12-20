export interface User {
  id: number;
  username: string;
  email?: string;
  role: 'Administrator' | 'Fraud Analyst' | 'Viewer' | string;
  is_active?: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user?: User;
}

export interface DashboardSummary {
  total_accounts: number;
  total_transactions: number;
  suspicious_accounts: number;
  suspicious_clusters: number;
  detection_rate: number;
  false_positive_rate: number;
  total_volume?: number;
  flagged_volume?: number;
  risk_distribution: Array<{
    category: string;
    count: number;
    percentage?: number;
  }>;
  transaction_volume_series: Array<{
    date: string;
    volume: number;
    count: number;
    suspicious_count?: number;
  }>;
  recent_activity: Array<{
    id: string | number;
    timestamp: string;
    action: string;
    account_id?: string;
    risk_score?: number;
    category?: string;
    details?: string;
  }>;
}

export interface Transaction {
  id: string;
  transaction_id?: string;
  source_account_id: string;
  target_account_id: string;
  sender_id?: string;
  receiver_id?: string;
  sender_bank?: string;
  receiver_bank?: string;
  amount: number;
  timestamp: string;
  tx_type?: string;
  chain_id?: string | null;
  is_suspicious?: boolean;
  is_cross_bank?: boolean;
  suspicious_indicators?: string[];
  channel?: string;
  status?: string;
}

export interface Account {
  account_id: string;
  bank_id: string;
  bank_name?: string;
  account_type?: string;
  age_days: number;
  is_mule?: boolean;
  risk_score?: number;
  risk_category?: 'Low' | 'Medium' | 'High' | 'Critical' | string;
  created_at?: string;
}

export interface RiskScoreItem {
  account_id: string;
  bank_id: string;
  bank_name?: string;
  risk_score: number;
  ml_probability?: number;
  category: 'Low' | 'Medium' | 'High' | 'Critical' | string;
  detection_variant: string;
  threshold: number;
  features: {
    rapid_pass: number;
    new_acc: number;
    cross_bank: number;
    n_peers: number;
  };
  reason_codes: string[];
  is_mule_ground_truth?: boolean;
}

export interface AccountExplain {
  account: Account;
  risk_score: RiskScoreItem;
  inbound_summary: {
    total_amount: number;
    tx_count: number;
    unique_senders: number;
  };
  outbound_summary: {
    total_amount: number;
    tx_count: number;
    unique_receivers: number;
  };
  timeline: Array<{
    timestamp: string;
    direction: 'inbound' | 'outbound';
    counterparty_id: string;
    counterparty_bank?: string;
    amount: number;
    transaction_id: string;
  }>;
  connected_accounts: Array<{
    account_id: string;
    bank_id: string;
    relationship: string;
    total_amount: number;
    tx_count: number;
    risk_score?: number;
  }>;
  ai_explanation?: string;
}

export interface GraphNode {
  id: string;
  label?: string;
  bank_id?: string;
  risk_score?: number;
  category?: string;
  is_mule?: boolean;
  cluster_id?: number | string;
}

export interface GraphEdge {
  id?: string;
  source: string;
  target: string;
  amount?: number;
  tx_count?: number;
  is_cross_bank?: boolean;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphCluster {
  cluster_id: number | string;
  size: number;
  accounts: string[];
  banks_involved: string[];
  avg_risk_score: number;
  total_volume: number;
  cross_bank_edges: number;
}

export interface GraphPath {
  account_id: string;
  paths: Array<{
    nodes: string[];
    edges: GraphEdge[];
    total_hops: number;
    total_amount: number;
    banks_traversed: string[];
  }>;
}

export interface ModelVariantMetrics {
  name: string;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc?: number;
  false_positive_rate: number;
  confusion_matrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
}

export interface ModelMetricsResponse {
  rule_based: ModelVariantMetrics;
  hub_aware?: ModelVariantMetrics;
  ml_model: ModelVariantMetrics;
  roc_curve: Array<{
    fpr: number;
    tpr: number;
    threshold?: number;
  }>;
  threshold_comparison: Array<{
    threshold: number;
    precision: number;
    recall: number;
    f1_score: number;
    fpr: number;
  }>;
  false_positive_analysis?: Array<{
    account_id: string;
    account_type: string;
    age_days: number;
    n_peers: number;
    rule_score: number;
    hub_aware_score: number;
    ml_probability: number;
  }>;
}

export interface InvestigationCase {
  id: number;
  account_id: string;
  status: 'Open' | 'In Review' | 'Escalated' | 'Closed - Confirmed Mule' | 'Closed - False Positive' | string;
  assigned_to?: string;
  notes: string;
  updated_at: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  timestamp: string;
  username: string;
  action: string;
  resource?: string;
  details?: string;
}

export interface ReportSummary {
  generated_at: string;
  detection_summary: {
    total_accounts: number;
    total_transactions: number;
    flagged_accounts: number;
    suspicious_clusters: number;
    detection_rate: number;
    false_positive_rate: number;
  };
  investigation_summary: {
    total_cases: number;
    open_cases: number;
    escalated_cases: number;
    closed_cases: number;
  };
  audit_logs: AuditLog[];
  disclaimer: string;
}
