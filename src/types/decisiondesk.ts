export type DecisionStatus =
  | 'draft'
  | 'in_progress'
  | 'waiting_approval'
  | 'approved'
  | 'rejected'
  | 'revised';

export type PriorityLevel = 'Tinggi' | 'Sedang' | 'Rendah';
export type BusinessScale = 'Mikro' | 'Kecil' | 'Menengah' | 'Korporasi';
export type ConfidenceLevel = 'Tinggi' | 'Sedang' | 'Rendah';
export type ComplexityLevel = 'Rendah' | 'Sedang' | 'Tinggi';
export type CriterionType = 'benefit' | 'cost';
export type ExecutionMode = 'gemini_ai' | 'rule_based';

export interface UserProfile {
  id?: string;
  uid: string;
  displayName: string;
  email: string;
  businessRole: string;
  privacyConsent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessProfile {
  id?: string;
  ownerUid: string;
  businessName: string;
  industry: string;
  scale: BusinessScale;
  productsOrServices: string;
  targetMarket: string;
  businessGoals: string;
  budget: number;
  constraints: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessContextInput {
  businessName: string;
  industry: string;
  scale: BusinessScale;
  productsOrServices: string;
  targetMarket: string;
  businessGoals: string;
  budget: number;
  constraints: string;
}

export interface ProblemDescriptionInput {
  problemSummary: string;
  expectedOutcome: string;
  timeframe: string;
  urgency: PriorityLevel;
}

export interface DecisionCase {
  id?: string;
  ownerUid: string;
  businessProfileId: string;
  title: string;
  category: string;
  priority: PriorityLevel;
  impactScore: number;
  recommendedAction: string;
  status: DecisionStatus;
  currentStep: number;
  businessContext: BusinessContextInput;
  problemDescription: ProblemDescriptionInput;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CanonicalColumnKey =
  | 'tanggal'
  | 'nama_produk'
  | 'kategori'
  | 'jumlah_terjual'
  | 'harga_jual'
  | 'pendapatan'
  | 'biaya_produk'
  | 'biaya_operasional'
  | 'biaya_pemasaran'
  | 'persediaan'
  | 'cabang';

export type ColumnMapping = Partial<Record<CanonicalColumnKey, string>>;

export interface QualityWarning {
  severity: 'error' | 'warning' | 'info';
  field: string;
  message: string;
}

export interface QualitySummary {
  totalRows: number;
  validRows: number;
  emptyCellCount: number;
  duplicateRowCount: number;
  completenessPercent: number;
  inconsistencyCount: number;
  mappedColumnCount: number;
}

export interface UploadedFileRecord {
  id?: string;
  ownerUid: string;
  caseId: string;
  fileName: string;
  fileType: 'csv' | 'xlsx' | 'sample';
  rowCount: number;
  detectedColumns: string[];
  columnMapping: ColumnMapping;
  qualitySummary: QualitySummary;
  warnings: QualityWarning[];
  validationStatus: 'valid' | 'warning' | 'invalid';
  previewRows: Record<string, string | number>[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesTrendPoint {
  period: string;
  revenue: number | null;
  unitsSold: number | null;
  cost: number | null;
  profit: number | null;
}

export interface ProductPerformanceItem {
  productName: string;
  category: string;
  unitsSold: number | null;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  marginPercent: number | null;
  stock: number | null;
}

export interface BusinessMetricsSummary {
  totalRevenue: number | null;
  revenueSource: 'direct' | 'derived_price_x_qty' | 'unavailable';
  totalUnitsSold: number | null;
  totalCost: number | null;
  costBreakdownAvailable: string[];
  totalProfit: number | null;
  profitMarginPercent: number | null;
  averageOrderValue: number | null;
  uniqueProducts: number;
  uniqueBranches: number;
}

export interface BusinessInsightItem {
  domain: 'Keuangan' | 'Penjualan' | 'Produk' | 'Pemasaran' | 'Operasional';
  title: string;
  summary: string;
  evidenceBasis: 'data_aktual' | 'keterbatasan_data';
}

export interface DataAnalysisResult {
  id?: string;
  ownerUid: string;
  caseId: string;
  metrics: BusinessMetricsSummary;
  salesTrend: SalesTrendPoint[];
  productPerformance: ProductPerformanceItem[];
  missingMetrics: string[];
  limitations: string[];
  insights: BusinessInsightItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiagnosisResult {
  id?: string;
  ownerUid: string;
  caseId: string;
  problemSummary: string;
  rootCauses: {
    cause: string;
    likelihood: 'Tinggi' | 'Sedang' | 'Rendah';
    explanation: string;
  }[];
  supportingEvidence: string[];
  facts: string[];
  hypotheses: string[];
  missingInformation: string[];
  confidenceLevel: ConfidenceLevel;
  confidenceScore: number;
  limitations: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DecisionAlternative {
  id?: string;
  ownerUid: string;
  caseId: string;
  title: string;
  description: string;
  pros: string[];
  cons: string[];
  resourceNeeds: string;
  complexity: ComplexityLevel;
  risks: string;
  successConditions: string;
  criteriaScores: Record<string, number | null>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RiskItem {
  title: string;
  category: string;
  probability: 'Tinggi' | 'Sedang' | 'Rendah';
  impact: 'Tinggi' | 'Sedang' | 'Rendah';
  mitigation: string;
}

export interface ScenarioDetail {
  name: 'Konservatif' | 'Moderat' | 'Optimistis';
  assumptions: string[];
  projectedRevenueChange: string;
  projectedMarginImpact: string;
  consequences: string;
  recommendedGuardrail: string;
}

export interface RiskAssessment {
  id?: string;
  ownerUid: string;
  caseId: string;
  riskItems: RiskItem[];
  scenarios: {
    conservative: ScenarioDetail;
    moderate: ScenarioDetail;
    optimistic: ScenarioDetail;
  };
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EvaluationCriterion {
  id: string;
  name: string;
  type: CriterionType;
  weight: number;
  description: string;
}

export interface EvaluationCriteriaSet {
  id?: string;
  ownerUid: string;
  caseId: string;
  criteria: EvaluationCriterion[];
  totalWeight: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SawMatrixRow {
  alternativeId: string;
  alternativeTitle: string;
  values: Record<string, number | null>;
}

export interface SawRankedAlternative {
  rank: number;
  alternativeId: string;
  alternativeTitle: string;
  finalScore: number;
  weightedContributions: Record<string, number>;
}

export interface EvaluationResult {
  id?: string;
  ownerUid: string;
  caseId: string;
  decisionMatrix: SawMatrixRow[];
  normalizedMatrix: SawMatrixRow[];
  rankedAlternatives: SawRankedAlternative[];
  explanation: string;
  isValid: boolean;
  validationErrors: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecommendationRecord {
  id?: string;
  ownerUid: string;
  caseId: string;
  primaryStrategy: string;
  rationale: string;
  supportingEvidence: string[];
  decisionScore: number;
  assumptions: string[];
  risks: string[];
  expectedImpact: string;
  backupAlternative: string;
  successConditions: string[];
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'revised';
  approvalNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActionPlanItem {
  id: string;
  priority: PriorityLevel;
  activity: string;
  timeline: string;
  resources: string;
  owner: string;
  successIndicator: string;
  completed: boolean;
}

export interface ActionPlanRecord {
  id?: string;
  ownerUid: string;
  caseId: string;
  items: ActionPlanItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentRunRecord {
  id?: string;
  ownerUid: string;
  caseId: string;
  agentName: string;
  role: string;
  status: 'completed' | 'needs_info' | 'warning' | 'failed';
  findings: string[];
  evidence: string[];
  assumptions: string[];
  limitations: string[];
  confidence: string;
  nextSteps: string[];
  executionMode: ExecutionMode;
  durationMs: number;
  createdAt?: unknown;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  evidenceUsed?: string[];
  executionMode?: ExecutionMode;
  timestamp: string;
}

export type AppRoute =
  | 'dashboard'
  | 'new_decision'
  | 'history'
  | 'analytics'
  | 'ai_agents'
  | 'business_profile'
  | 'settings';
