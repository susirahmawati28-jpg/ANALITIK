import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  Plus,
  Save,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  CANONICAL_FIELDS,
  detectColumnMapping,
  parseBusinessFile,
  validateAndAnalyzeDataset,
} from '../lib/analyticsEngine';
import { authFetch, parseJsonResponse } from '../lib/firebase';
import { formatNumberID, formatPercentID, formatRupiah, getStatusLabelID } from '../lib/formatters';
import { exportDecisionPdf } from '../lib/pdfExport';
import { SAMPLE_HEADERS, SAMPLE_UMKM_ROWS } from '../lib/sampleData';
import { calculateSaw } from '../lib/sawEngine';
import type {
  ActionPlanItem,
  ActionPlanRecord,
  AgentRunRecord,
  BusinessContextInput,
  BusinessProfile,
  BusinessScale,
  CanonicalColumnKey,
  ColumnMapping,
  ComplexityLevel,
  CriterionType,
  DataAnalysisResult,
  DecisionAlternative,
  DecisionCase,
  DiagnosisResult,
  EvaluationCriteriaSet,
  EvaluationCriterion,
  EvaluationResult,
  PriorityLevel,
  ProblemDescriptionInput,
  RecommendationRecord,
  RiskAssessment,
  UploadedFileRecord,
} from '../types/decisiondesk';

const STEPS = [
  { id: 1, label: 'Konteks Bisnis' },
  { id: 2, label: 'Deskripsi Masalah' },
  { id: 3, label: 'Unggah Data' },
  { id: 4, label: 'Validasi Data' },
  { id: 5, label: 'Diagnosis Masalah' },
  { id: 6, label: 'Alternatif Strategi' },
  { id: 7, label: 'Risiko & Skenario' },
  { id: 8, label: 'Perbandingan SAW' },
  { id: 9, label: 'Rekomendasi Akhir' },
  { id: 10, label: 'Rencana Aksi' },
];

const DECISION_CATEGORIES = [
  'Penjualan dan Pertumbuhan Bisnis',
  'Kinerja dan Prioritas Produk',
  'Harga dan Profitabilitas',
  'Strategi Pemasaran',
  'Persediaan dan Operasional',
  'Alokasi Sumber Daya dan Strategi Bisnis',
];

const DEFAULT_CRITERIA: EvaluationCriterion[] = [
  { id: 'c1', name: 'Dampak Pendapatan', type: 'benefit', weight: 30, description: 'Potensi peningkatan omzet' },
  { id: 'c2', name: 'Profitabilitas & Margin', type: 'benefit', weight: 25, description: 'Kontribusi terhadap laba bersih' },
  { id: 'c3', name: 'Kebutuhan Biaya', type: 'cost', weight: 20, description: 'Estimasi biaya implementasi (jutaan Rp)' },
  { id: 'c4', name: 'Kemudahan Eksekusi', type: 'benefit', weight: 15, description: 'Skala kesiapan tim 1-10' },
  { id: 'c5', name: 'Tingkat Risiko', type: 'cost', weight: 10, description: 'Risiko operasional & finansial (1-10)' },
];

interface NewDecisionWorkflowProps {
  uid: string;
  businessProfiles: BusinessProfile[];
  initialCase: DecisionCase | null;
  initialUploadedFile: UploadedFileRecord | null;
  initialAnalysis: DataAnalysisResult | null;
  initialDiagnosis: DiagnosisResult | null;
  initialAlternatives: DecisionAlternative[];
  initialRisk: RiskAssessment | null;
  initialCriteriaSet: EvaluationCriteriaSet | null;
  initialEvaluation: EvaluationResult | null;
  initialRecommendation: RecommendationRecord | null;
  initialActionPlan: ActionPlanRecord | null;
  onSaveCase: (
    caseData: Omit<DecisionCase, 'ownerUid' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  onSaveDatasetAndAnalysis: (
    caseId: string,
    fileMeta: Omit<UploadedFileRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
    analysis: Omit<DataAnalysisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onSaveWorkflowArtifacts: (
    caseId: string,
    bundle: {
      diagnosis?: Omit<DiagnosisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
      alternatives?: Omit<DecisionAlternative, 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>[];
      riskAssessment?: Omit<RiskAssessment, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
      criteria?: EvaluationCriterion[];
      evaluation?: Omit<EvaluationResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
      recommendation?: Omit<RecommendationRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
      actionPlanItems?: ActionPlanItem[];
      agentRuns?: Omit<AgentRunRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt'>[];
    },
  ) => Promise<void>;
}

export function NewDecisionWorkflow({
  uid,
  businessProfiles,
  initialCase,
  initialUploadedFile,
  initialAnalysis,
  initialDiagnosis,
  initialAlternatives,
  initialRisk,
  initialCriteriaSet,
  initialEvaluation,
  initialRecommendation,
  initialActionPlan,
  onSaveCase,
  onSaveDatasetAndAnalysis,
  onSaveWorkflowArtifacts,
}: NewDecisionWorkflowProps) {
  const defaultBp = businessProfiles[0];

  const [caseId, setCaseId] = useState<string | undefined>(initialCase?.id);
  const [step, setStep] = useState<number>(initialCase?.currentStep || 1);
  const [title, setTitle] = useState<string>(initialCase?.title || '');
  const [category, setCategory] = useState<string>(
    initialCase?.category || DECISION_CATEGORIES[0],
  );
  const [priority, setPriority] = useState<PriorityLevel>(initialCase?.priority || 'Tinggi');
  const [businessProfileId, setBusinessProfileId] = useState<string>(
    initialCase?.businessProfileId || defaultBp?.id || '',
  );

  const [businessContext, setBusinessContext] = useState<BusinessContextInput>(
    initialCase?.businessContext || {
      businessName: defaultBp?.businessName || '',
      industry: defaultBp?.industry || '',
      scale: defaultBp?.scale || 'Kecil',
      productsOrServices: defaultBp?.productsOrServices || '',
      targetMarket: defaultBp?.targetMarket || '',
      businessGoals: defaultBp?.businessGoals || '',
      budget: defaultBp?.budget || 0,
      constraints: defaultBp?.constraints || '',
    },
  );

  const [problemDescription, setProblemDescription] = useState<ProblemDescriptionInput>(
    initialCase?.problemDescription || {
      problemSummary: '',
      expectedOutcome: '',
      timeframe: '3 Bulan',
      urgency: 'Tinggi',
    },
  );

  // Dataset state
  const [rawDataset, setRawDataset] = useState<{
    fileName: string;
    fileType: 'csv' | 'xlsx' | 'sample';
    headers: string[];
    rows: Record<string, string | number>[];
    mapping: ColumnMapping;
  } | null>(
    initialUploadedFile
      ? {
          fileName: initialUploadedFile.fileName,
          fileType: initialUploadedFile.fileType,
          headers: initialUploadedFile.detectedColumns,
          rows: initialUploadedFile.previewRows,
          mapping: initialUploadedFile.columnMapping,
        }
      : null,
  );
  const [uploadedFileMeta, setUploadedFileMeta] = useState<UploadedFileRecord | null>(
    initialUploadedFile,
  );
  const [analysis, setAnalysis] = useState<DataAnalysisResult | null>(initialAnalysis);

  // Diagnosis, Alternatives, Risk, SAW, Recommendation, Action Plan
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(initialDiagnosis);
  const [alternatives, setAlternatives] = useState<DecisionAlternative[]>(initialAlternatives);
  const [riskAssessment, setRiskAssessment] = useState<RiskAssessment | null>(initialRisk);
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>(
    initialCriteriaSet?.criteria || DEFAULT_CRITERIA,
  );
  const [recommendation, setRecommendation] = useState<RecommendationRecord | null>(
    initialRecommendation,
  );
  const [actionItems, setActionItems] = useState<ActionPlanItem[]>(
    initialActionPlan?.items || [],
  );

  const [approvalNote, setApprovalNote] = useState<string>(
    initialRecommendation?.approvalNote || '',
  );
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [runningAi, setRunningAi] = useState(false);

  // Sync if user opens a different case from History or Dashboard
  useEffect(() => {
    setCaseId(initialCase?.id);
    setStep(initialCase?.currentStep || 1);
    setTitle(initialCase?.title || '');
    setCategory(initialCase?.category || DECISION_CATEGORIES[0]);
    setPriority(initialCase?.priority || 'Tinggi');
    setBusinessProfileId(initialCase?.businessProfileId || businessProfiles[0]?.id || '');
    if (initialCase?.businessContext) {
      setBusinessContext(initialCase.businessContext);
    }
    if (initialCase?.problemDescription) {
      setProblemDescription(initialCase.problemDescription);
    }
    setUploadedFileMeta(initialUploadedFile);
    setRawDataset(
      initialUploadedFile
        ? {
            fileName: initialUploadedFile.fileName,
            fileType: initialUploadedFile.fileType,
            headers: initialUploadedFile.detectedColumns,
            rows: initialUploadedFile.previewRows,
            mapping: initialUploadedFile.columnMapping,
          }
        : null,
    );
    setAnalysis(initialAnalysis);
    setDiagnosis(initialDiagnosis);
    setAlternatives(initialAlternatives);
    setRiskAssessment(initialRisk);
    setCriteria(initialCriteriaSet?.criteria || DEFAULT_CRITERIA);
    setRecommendation(initialRecommendation);
    setActionItems(initialActionPlan?.items || []);
    setApprovalNote(initialRecommendation?.approvalNote || '');
    setStatusMessage(null);
  }, [
    initialCase,
    initialUploadedFile,
    initialAnalysis,
    initialDiagnosis,
    initialAlternatives,
    initialRisk,
    initialCriteriaSet,
    initialRecommendation,
    initialActionPlan,
    businessProfiles,
  ]);

  const liveSaw = useMemo(() => calculateSaw(alternatives, criteria), [alternatives, criteria]);

  const totalWeight = useMemo(
    () => criteria.reduce((sum, c) => sum + (Number.isFinite(c.weight) ? c.weight : 0), 0),
    [criteria],
  );

  const handleSelectBusinessProfile = (bpId: string) => {
    setBusinessProfileId(bpId);
    const found = businessProfiles.find((b) => b.id === bpId);
    if (found) {
      setBusinessContext({
        businessName: found.businessName,
        industry: found.industry,
        scale: found.scale,
        productsOrServices: found.productsOrServices,
        targetMarket: found.targetMarket,
        businessGoals: found.businessGoals,
        budget: found.budget,
        constraints: found.constraints,
      });
    }
  };

  const ensureSavedCase = async (targetStep = step): Promise<string> => {
    const safeTitle =
      title.trim() ||
      (businessContext.businessName
        ? `Keputusan ${category} — ${businessContext.businessName}`
        : `Kasus ${category}`);
    if (!title.trim()) setTitle(safeTitle);

    const nextStatus =
      recommendation?.approvalStatus === 'approved'
        ? 'approved'
        : recommendation?.approvalStatus === 'rejected'
          ? 'rejected'
          : recommendation?.approvalStatus === 'revised'
            ? 'revised'
            : recommendation
              ? 'waiting_approval'
              : targetStep > 2
                ? 'in_progress'
                : 'draft';

    const impactScore = liveSaw.isValid && liveSaw.rankedAlternatives[0]
      ? Math.round(liveSaw.rankedAlternatives[0].finalScore * 100)
      : initialCase?.impactScore ?? 75;

    const savedId = await onSaveCase({
      id: caseId,
      businessProfileId,
      title: safeTitle,
      category,
      priority,
      impactScore,
      recommendedAction:
        recommendation?.primaryStrategy ||
        liveSaw.rankedAlternatives[0]?.alternativeTitle ||
        initialCase?.recommendedAction ||
        'Sedang dalam analisis terstruktur',
      status: nextStatus,
      currentStep: targetStep,
      businessContext,
      problemDescription,
    });
    setCaseId(savedId);
    return savedId;
  };

  const handleSaveProgress = async (nextStep = step) => {
    if (!businessContext.businessName.trim()) {
      setStatusMessage({ type: 'err', text: 'Nama bisnis wajib diisi pada Langkah 1.' });
      return;
    }
    setSaving(true);
    setStatusMessage(null);
    try {
      const id = await ensureSavedCase(nextStep);
      await onSaveWorkflowArtifacts(id, {
        ...(diagnosis ? { diagnosis } : {}),
        ...(alternatives.length > 0 ? { alternatives } : {}),
        ...(riskAssessment ? { riskAssessment } : {}),
        criteria,
        ...(alternatives.length > 0 ? { evaluation: liveSaw } : {}),
        ...(recommendation ? { recommendation } : {}),
        ...(actionItems.length > 0 ? { actionPlanItems: actionItems } : {}),
      });
      setStatusMessage({ type: 'ok', text: 'Kemajuan kasus keputusan berhasil disimpan.' });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kemajuan kasus.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const parsed = await parseBusinessFile(file);
      const mapping = detectColumnMapping(parsed.headers);
      const evaluated = validateAndAnalyzeDataset(parsed.rows, parsed.headers, mapping);
      setRawDataset({
        fileName: parsed.fileName,
        fileType: parsed.fileType,
        headers: parsed.headers,
        rows: parsed.rows,
        mapping,
      });
      const fileMeta: UploadedFileRecord = {
        ownerUid: uid,
        caseId: caseId || 'temp',
        fileName: parsed.fileName,
        fileType: parsed.fileType,
        rowCount: parsed.rows.length,
        detectedColumns: parsed.headers.slice(0, 60),
        columnMapping: mapping,
        qualitySummary: evaluated.qualitySummary,
        warnings: evaluated.warnings.slice(0, 50),
        validationStatus: evaluated.validationStatus,
        previewRows: parsed.rows.slice(0, 20),
      };
      setUploadedFileMeta(fileMeta);
      const analysisObj: DataAnalysisResult = {
        ownerUid: uid,
        caseId: caseId || 'temp',
        ...evaluated.analysis,
      };
      setAnalysis(analysisObj);

      if (businessContext.businessName.trim()) {
        const activeId = await ensureSavedCase(Math.max(step, 4));
        await onSaveDatasetAndAnalysis(activeId, fileMeta, evaluated.analysis);
      }
      setStatusMessage({
        type: 'ok',
        text: `Berkas "${parsed.fileName}" (${parsed.rows.length} baris) berhasil diunggah dan divalidasi.`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca berkas CSV/XLSX.',
      });
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  };

  const handleLoadSampleDataset = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const mapping = detectColumnMapping(SAMPLE_HEADERS);
      const evaluated = validateAndAnalyzeDataset(SAMPLE_UMKM_ROWS, SAMPLE_HEADERS, mapping);
      setRawDataset({
        fileName: 'contoh_transaksi_kopi_nusantara_q3.csv',
        fileType: 'sample',
        headers: SAMPLE_HEADERS,
        rows: SAMPLE_UMKM_ROWS,
        mapping,
      });
      const fileMeta: UploadedFileRecord = {
        ownerUid: uid,
        caseId: caseId || 'temp',
        fileName: 'contoh_transaksi_kopi_nusantara_q3.csv',
        fileType: 'sample',
        rowCount: SAMPLE_UMKM_ROWS.length,
        detectedColumns: SAMPLE_HEADERS,
        columnMapping: mapping,
        qualitySummary: evaluated.qualitySummary,
        warnings: evaluated.warnings,
        validationStatus: evaluated.validationStatus,
        previewRows: SAMPLE_UMKM_ROWS.slice(0, 20),
      };
      setUploadedFileMeta(fileMeta);
      setAnalysis({
        ownerUid: uid,
        caseId: caseId || 'temp',
        ...evaluated.analysis,
      });
      if (businessContext.businessName.trim()) {
        const activeId = await ensureSavedCase(Math.max(step, 4));
        await onSaveDatasetAndAnalysis(activeId, fileMeta, evaluated.analysis);
      }
      setStatusMessage({
        type: 'ok',
        text: 'Dataset contoh UMKM (12 baris transaksi Kopi & Roastery Nusantara) berhasil dimuat.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemapColumn = async (key: CanonicalColumnKey, colName: string) => {
    if (!rawDataset) return;
    const nextMapping: ColumnMapping = { ...rawDataset.mapping };
    if (!colName) delete nextMapping[key];
    else nextMapping[key] = colName;

    const evaluated = validateAndAnalyzeDataset(rawDataset.rows, rawDataset.headers, nextMapping);
    setRawDataset({ ...rawDataset, mapping: nextMapping });

    const fileMeta: UploadedFileRecord = {
      ownerUid: uid,
      caseId: caseId || 'temp',
      fileName: rawDataset.fileName,
      fileType: rawDataset.fileType,
      rowCount: rawDataset.rows.length,
      detectedColumns: rawDataset.headers.slice(0, 60),
      columnMapping: nextMapping,
      qualitySummary: evaluated.qualitySummary,
      warnings: evaluated.warnings.slice(0, 50),
      validationStatus: evaluated.validationStatus,
      previewRows: rawDataset.rows.slice(0, 20),
    };
    setUploadedFileMeta(fileMeta);
    setAnalysis({
      ownerUid: uid,
      caseId: caseId || 'temp',
      ...evaluated.analysis,
    });

    if (caseId) {
      await onSaveDatasetAndAnalysis(caseId, fileMeta, evaluated.analysis);
    }
  };

  const handleRunOrchestratorAgents = async () => {
    if (!businessContext.businessName.trim() || !problemDescription.problemSummary.trim()) {
      setStatusMessage({
        type: 'err',
        text: 'Lengkapi Nama Bisnis (Langkah 1) dan Deskripsi Masalah (Langkah 2) sebelum menjalankan agen AI.',
      });
      return;
    }

    setRunningAi(true);
    setStatusMessage(null);
    try {
      const activeId = await ensureSavedCase(Math.max(step, 5));
      if (uploadedFileMeta && analysis) {
        await onSaveDatasetAndAnalysis(activeId, uploadedFileMeta, analysis);
      }

      const res = await authFetch('/api/ai/run-decision-workflow', {
        method: 'POST',
        body: JSON.stringify({
          caseTitle: title.trim() || `Keputusan ${category}`,
          category,
          businessContext,
          problemDescription,
          dataSummary: analysis
            ? {
                metrics: analysis.metrics,
                topProducts: analysis.productPerformance.slice(0, 5),
                salesTrend: analysis.salesTrend.slice(-6),
                limitations: analysis.limitations,
              }
            : null,
        }),
      });
      const data = await parseJsonResponse<{
        executionMode?: 'gemini_ai' | 'rule_based';
        diagnosis?: Omit<DiagnosisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
        criteria?: EvaluationCriterion[];
        alternatives?: Omit<DecisionAlternative, 'ownerUid' | 'caseId'>[];
        riskAssessment?: Omit<RiskAssessment, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
        actionPlanItems?: ActionPlanItem[];
        agentRuns?: Omit<AgentRunRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt'>[];
      }>(res, 'Orchestrator AI (/api/ai/run-decision-workflow)');

      if (!data.diagnosis || !data.riskAssessment) {
        throw new Error(
          'Respons backend tidak memuat hasil diagnosis atau penilaian risiko yang lengkap. Silakan coba jalankan ulang.',
        );
      }

      const nextDiagnosis: DiagnosisResult = {
        ownerUid: uid,
        caseId: activeId,
        ...data.diagnosis,
      };
      const nextCriteria: EvaluationCriterion[] =
        Array.isArray(data.criteria) && data.criteria.length > 0 ? data.criteria : DEFAULT_CRITERIA;
      const nextAlternatives: DecisionAlternative[] = (data.alternatives || []).map(
        (alt: Omit<DecisionAlternative, 'ownerUid' | 'caseId'>, idx: number) => ({
          id: `${activeId}_alt_${idx + 1}`,
          ownerUid: uid,
          caseId: activeId,
          ...alt,
        }),
      );
      const nextRisk: RiskAssessment = {
        ownerUid: uid,
        caseId: activeId,
        ...data.riskAssessment,
      };
      const nextSaw = calculateSaw(nextAlternatives, nextCriteria);
      const topRanked = nextSaw.rankedAlternatives[0];
      const runnerUp = nextSaw.rankedAlternatives[1];
      const topAltDetails = nextAlternatives.find((a) => a.title === topRanked?.alternativeTitle);

      const nextRec: RecommendationRecord = {
        ownerUid: uid,
        caseId: activeId,
        primaryStrategy: topRanked?.alternativeTitle || nextAlternatives[0]?.title || 'Strategi Prioritas',
        rationale: nextSaw.explanation,
        supportingEvidence: [
          ...(nextDiagnosis.supportingEvidence || []).slice(0, 2),
          ...(topRanked
            ? [`Skor akhir SAW: ${topRanked.finalScore.toFixed(4)} (Peringkat #1).`]
            : []),
        ],
        decisionScore: topRanked?.finalScore ?? 0,
        assumptions: nextDiagnosis.hypotheses || [],
        risks: nextRisk.riskItems.map((r) => `${r.title}: ${r.mitigation}`),
        expectedImpact: `Skenario Moderat memproyeksikan perubahan pendapatan ${nextRisk.scenarios.moderate.projectedRevenueChange} dan dampak margin ${nextRisk.scenarios.moderate.projectedMarginImpact}.`,
        backupAlternative: runnerUp?.alternativeTitle || nextAlternatives[1]?.title || '-',
        successConditions: topAltDetails?.successConditions
          ? [topAltDetails.successConditions, 'Persetujuan eksplisit pemilik bisnis sebelum eksekusi.']
          : ['Persetujuan eksplisit pemilik bisnis sebelum eksekusi.'],
        approvalStatus: 'pending',
        approvalNote: '',
      };

      const nextActions: ActionPlanItem[] = data.actionPlanItems || [];

      setDiagnosis(nextDiagnosis);
      setCriteria(nextCriteria);
      setAlternatives(nextAlternatives);
      setRiskAssessment(nextRisk);
      setRecommendation(nextRec);
      setActionItems(nextActions);

      await onSaveWorkflowArtifacts(activeId, {
        diagnosis: nextDiagnosis,
        alternatives: nextAlternatives,
        riskAssessment: nextRisk,
        criteria: nextCriteria,
        evaluation: nextSaw,
        recommendation: nextRec,
        actionPlanItems: nextActions,
        agentRuns: data.agentRuns || [],
      });

      setStep(5);
      setStatusMessage({
        type: 'ok',
        text:
          data.executionMode === 'gemini_ai'
            ? 'Orchestrator & 5 Agen AI Gemini selesai menyusun diagnosis, alternatif SAW, risiko, dan rencana aksi.'
            : 'Analisis selesai dalam Mode Berbasis Aturan (Rule-Based) karena kunci LLM belum dikonfigurasi.',
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menjalankan analisis agen.',
      });
    } finally {
      setRunningAi(false);
    }
  };

  const handleRecalculateAndSaveSaw = async () => {
    if (!caseId) {
      const id = await ensureSavedCase(8);
      setCaseId(id);
    }
    const targetCaseId = caseId || (await ensureSavedCase(8));
    if (!liveSaw.isValid) {
      setStatusMessage({
        type: 'err',
        text: liveSaw.validationErrors[0] || 'Periksa kembali bobot (harus 100%) dan nilai matriks SAW.',
      });
      return;
    }

    const winner = liveSaw.rankedAlternatives[0];
    const runnerUp = liveSaw.rankedAlternatives[1];
    const updatedRec: RecommendationRecord = recommendation
      ? {
          ...recommendation,
          primaryStrategy: winner?.alternativeTitle || recommendation.primaryStrategy,
          rationale: liveSaw.explanation,
          decisionScore: winner?.finalScore ?? recommendation.decisionScore,
          backupAlternative: runnerUp?.alternativeTitle || recommendation.backupAlternative,
        }
      : {
          ownerUid: uid,
          caseId: targetCaseId,
          primaryStrategy: winner?.alternativeTitle || 'Strategi Terbaik SAW',
          rationale: liveSaw.explanation,
          supportingEvidence: ['Dihitung dari matriks keputusan SAW dengan total bobot 100%.'],
          decisionScore: winner?.finalScore ?? 0,
          assumptions: ['Bobot kriteria mencerminkan prioritas bisnis pengguna.'],
          risks: riskAssessment?.riskItems.map((r) => `${r.title}: ${r.mitigation}`) || [],
          expectedImpact: 'Berdasarkan simulasi peringkat tertinggi SAW.',
          backupAlternative: runnerUp?.alternativeTitle || '-',
          successConditions: ['Persetujuan pemilik bisnis sebelum eksekusi.'],
          approvalStatus: 'pending',
          approvalNote: '',
        };

    setRecommendation(updatedRec);
    await onSaveWorkflowArtifacts(targetCaseId, {
      alternatives,
      criteria,
      evaluation: liveSaw,
      recommendation: updatedRec,
    });
    setStatusMessage({
      type: 'ok',
      text: `Peringkat SAW diperbarui: "${winner?.alternativeTitle}" unggul dengan skor ${winner?.finalScore.toFixed(4)}.`,
    });
  };

  const handleApprovalAction = async (status: 'approved' | 'rejected' | 'revised') => {
    if (!recommendation) return;
    if ((status === 'rejected' || status === 'revised') && !approvalNote.trim()) {
      setStatusMessage({
        type: 'err',
        text: 'Mohon isi catatan alasan apabila Anda memilih Revisi atau Tolak.',
      });
      return;
    }
    setSaving(true);
    try {
      const targetId = await ensureSavedCase(Math.max(step, 9));
      const updatedRec: RecommendationRecord = {
        ...recommendation,
        approvalStatus: status,
        approvalNote: approvalNote.trim(),
      };
      setRecommendation(updatedRec);
      await onSaveWorkflowArtifacts(targetId, { recommendation: updatedRec });
      await onSaveCase({
        id: targetId,
        businessProfileId,
        title: title.trim() || `Keputusan ${category}`,
        category,
        priority,
        impactScore: Math.round((updatedRec.decisionScore || 0.75) * 100),
        recommendedAction: updatedRec.primaryStrategy,
        status,
        currentStep: Math.max(step, 9),
        businessContext,
        problemDescription,
      });
      setStatusMessage({
        type: 'ok',
        text: `Status rekomendasi diperbarui menjadi: ${getStatusLabelID(status)}.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActionCompleted = async (actionId: string) => {
    const next = actionItems.map((it) =>
      it.id === actionId ? { ...it, completed: !it.completed } : it,
    );
    setActionItems(next);
    if (caseId) {
      await onSaveWorkflowArtifacts(caseId, { actionPlanItems: next });
    }
  };

  const handleAddAlternative = () => {
    const id = `alt_${Date.now()}`;
    const defaultScores: Record<string, number> = {};
    criteria.forEach((c) => {
      defaultScores[c.id] = c.type === 'cost' ? 10 : 7;
    });
    setAlternatives((prev) => [
      ...prev,
      {
        id,
        ownerUid: uid,
        caseId: caseId || 'temp',
        title: `Alternatif Strategi ${prev.length + 1}`,
        description: 'Jelaskan strategi operasional, pemasaran, atau penyesuaian harga.',
        pros: ['Keunggulan utama strategi'],
        cons: ['Tantangan atau keterbatasan'],
        resourceNeeds: 'Anggaran & tim pelaksana',
        complexity: 'Sedang',
        risks: 'Risiko utama yang perlu dimitigasi',
        successConditions: 'Syarat keberhasilan strategi',
        criteriaScores: defaultScores,
      },
    ]);
  };

  const handleAddCriterion = () => {
    const id = `c_${Date.now()}`;
    setCriteria((prev) => [
      ...prev,
      {
        id,
        name: 'Kriteria Baru',
        type: 'benefit',
        weight: 0,
        description: 'Deskripsi kriteria penilaian',
      },
    ]);
  };

  const handleExportCurrentPdf = async () => {
    const tempCase: DecisionCase = {
      id: caseId,
      ownerUid: uid,
      businessProfileId,
      title: title.trim() || `Keputusan ${category}`,
      category,
      priority,
      impactScore: liveSaw.rankedAlternatives[0]
        ? Math.round(liveSaw.rankedAlternatives[0].finalScore * 100)
        : 75,
      recommendedAction: recommendation?.primaryStrategy || '-',
      status: recommendation?.approvalStatus === 'approved' ? 'approved' : 'waiting_approval',
      currentStep: step,
      businessContext,
      problemDescription,
    };
    exportDecisionPdf({
      decisionCase: tempCase,
      analysis,
      diagnosis,
      evaluation: {
        ownerUid: uid,
        caseId: caseId || 'temp',
        ...liveSaw,
      },
      riskAssessment,
      recommendation,
      actionPlan: {
        ownerUid: uid,
        caseId: caseId || 'temp',
        items: actionItems,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Guided Step Progress */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <p className="text-xs text-slate-500">
              Langkah {step} dari 10 · {STEPS[step - 1]?.label}
            </p>
            <h2 className="text-base font-semibold text-slate-900">
              {title.trim() || 'Kasus Keputusan Baru'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSaveProgress(step)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Kemajuan'}</span>
            </button>
            <button
              type="button"
              onClick={handleRunOrchestratorAgents}
              disabled={runningAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{runningAi ? 'Agen Sedang Menganalisis...' : 'Jalankan Analisis 5 Agen AI'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5">
          {STEPS.map((s) => {
            const active = step === s.id;
            const passed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`px-2 py-2 rounded-lg text-left transition-colors cursor-pointer border ${
                  active
                    ? 'bg-blue-700 text-white border-blue-700'
                    : passed
                      ? 'bg-teal-50 text-teal-900 border-teal-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <p className="font-mono-tabular text-[10px] opacity-80">Langkah {s.id}</p>
                <p className="text-[11px] font-medium truncate">{s.label}</p>
              </button>
            );
          })}
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {statusMessage.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Step Content */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        {/* STEP 1: KONTEKS BISNIS */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">1. Konteks Bisnis</h3>
                <p className="text-xs text-slate-500">
                  Isi identitas usaha atau pilih dari Profil Bisnis yang sudah tersimpan.
                </p>
              </div>
              {businessProfiles.length > 0 && (
                <select
                  value={businessProfileId}
                  onChange={(e) => handleSelectBusinessProfile(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
                >
                  <option value="">-- Muat dari Profil Bisnis --</option>
                  {businessProfiles.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.businessName} ({bp.industry})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Judul Kasus Keputusan *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Strategi Pemulihan Penjualan Kuartal IV"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kategori Keputusan</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {DECISION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prioritas</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Tinggi">Tinggi</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Rendah">Rendah</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Bisnis *</label>
                <input
                  type="text"
                  value={businessContext.businessName}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, businessName: e.target.value })
                  }
                  placeholder="Nama usaha Anda"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Industri *</label>
                <input
                  type="text"
                  value={businessContext.industry}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, industry: e.target.value })
                  }
                  placeholder="Contoh: Kuliner, Fashion, Ritel, Jasa"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Skala Usaha</label>
                <select
                  value={businessContext.scale}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, scale: e.target.value as BusinessScale })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Mikro">Mikro</option>
                  <option value="Kecil">Kecil</option>
                  <option value="Menengah">Menengah</option>
                  <option value="Korporasi">Korporasi</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Anggaran Tersedia (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={businessContext.budget}
                  onChange={(e) =>
                    setBusinessContext({
                      ...businessContext,
                      budget: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Produk atau Layanan
                </label>
                <input
                  type="text"
                  value={businessContext.productsOrServices}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, productsOrServices: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target Pasar</label>
                <textarea
                  rows={2}
                  value={businessContext.targetMarket}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, targetMarket: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tujuan Bisnis</label>
                <textarea
                  rows={2}
                  value={businessContext.businessGoals}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, businessGoals: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Kendala Bisnis</label>
                <textarea
                  rows={2}
                  value={businessContext.constraints}
                  onChange={(e) =>
                    setBusinessContext({ ...businessContext, constraints: e.target.value })
                  }
                  placeholder="Batasan modal, tim, stok, atau waktu"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: DESKRIPSI MASALAH */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">2. Deskripsi Masalah Bisnis</h3>
              <p className="text-xs text-slate-500">
                Jelaskan tantangan utama yang sedang dihadapi dan hasil konkret yang ingin dicapai.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deskripsi Masalah Utama *
              </label>
              <textarea
                rows={4}
                value={problemDescription.problemSummary}
                onChange={(e) =>
                  setProblemDescription({ ...problemDescription, problemSummary: e.target.value })
                }
                placeholder="Contoh: Penjualan toko dalam 3 bulan terakhir turun 18% padahal anggaran iklan naik, serta stok produk tertentu menumpuk."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hasil yang Diharapkan *
              </label>
              <textarea
                rows={3}
                value={problemDescription.expectedOutcome}
                onChange={(e) =>
                  setProblemDescription({ ...problemDescription, expectedOutcome: e.target.value })
                }
                placeholder="Contoh: Menentukan strategi harga atau promosi yang dapat memulihkan omzet minimal 15% tanpa mengorbankan margin."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Waktu Penyelesaian
                </label>
                <input
                  type="text"
                  value={problemDescription.timeframe}
                  onChange={(e) =>
                    setProblemDescription({ ...problemDescription, timeframe: e.target.value })
                  }
                  placeholder="Contoh: 3 Bulan"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Urgensi</label>
                <select
                  value={problemDescription.urgency}
                  onChange={(e) =>
                    setProblemDescription({
                      ...problemDescription,
                      urgency: e.target.value as PriorityLevel,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Tinggi">Tinggi</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Rendah">Rendah</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: UNGGAH DATA */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">3. Unggah Dataset Bisnis</h3>
                <p className="text-xs text-slate-500">
                  Mendukung berkas CSV dan XLSX. Kolom tidak harus lengkap; sistem hanya menghitung metrik yang didukung data.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleLoadSampleDataset}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Muat Dataset Contoh UMKM
                </button>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer">
                  <UploadCloud className="w-4 h-4" />
                  <span>Pilih Berkas CSV / XLSX</span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {uploadedFileMeta ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  <div>
                    <span className="font-semibold text-slate-900">{uploadedFileMeta.fileName}</span>
                    <span className="mx-2">·</span>
                    <span>{formatNumberID(uploadedFileMeta.rowCount)} baris</span>
                    <span className="mx-2">·</span>
                    <span>{uploadedFileMeta.detectedColumns.length} kolom terdeteksi</span>
                  </div>
                  <span className="font-medium text-teal-800">
                    {uploadedFileMeta.fileType === 'sample' ? 'Data Contoh Ilustratif' : 'Data Aktual Pengguna'}
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        {uploadedFileMeta.detectedColumns.map((col) => (
                          <th key={col} className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {uploadedFileMeta.previewRows.slice(0, 8).map((row, idx) => (
                        <tr key={idx}>
                          {uploadedFileMeta.detectedColumns.map((col) => (
                            <td key={col} className="px-3 py-2 whitespace-nowrap text-slate-700 font-mono-tabular">
                              {String(row[col] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-10 text-center space-y-2">
                <UploadCloud className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">
                  Belum ada dataset diunggah
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Anda dapat mengunggah CSV/XLSX penjualan atau langsung melanjutkan ke Diagnosis jika hanya menggunakan informasi konteks bisnis (keterbatasan data akan dijelaskan otomatis).
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: VALIDASI DATA */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                4. Pemetaan Kolom &amp; Validasi Kualitas Data
              </h3>
              <p className="text-xs text-slate-500">
                Periksa kesesuaian kolom, data kosong, duplikat, konsistensi, serta metrik yang dapat dihitung.
              </p>
            </div>

            {!uploadedFileMeta || !analysis ? (
              <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Belum ada dataset untuk divalidasi. Kembali ke Langkah 3 untuk mengunggah CSV/XLSX, atau klik "Jalankan Analisis 5 Agen AI" untuk menganalisis dari konteks bisnis saja.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 space-y-3">
                  <p className="text-xs font-semibold text-slate-800">Pemetaan Kolom Terdeteksi</p>
                  <div className="space-y-2 border border-slate-200 rounded-lg p-4">
                    {CANONICAL_FIELDS.map((field) => (
                      <div key={field.key} className="flex items-center justify-between gap-3 text-xs">
                        <label className="text-slate-700 font-medium w-40 shrink-0">{field.label}</label>
                        <select
                          value={
                            (rawDataset?.mapping[field.key] ??
                              uploadedFileMeta.columnMapping[field.key]) ||
                            ''
                          }
                          onChange={(e) => handleRemapColumn(field.key, e.target.value)}
                          disabled={!rawDataset}
                          className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="">-- Tidak tersedia --</option>
                          {uploadedFileMeta.detectedColumns.map((col) => (
                            <option key={col} value={col}>
                              {col}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <p className="text-xs font-semibold text-slate-800">Ringkasan Kualitas &amp; Metrik Terhitung</p>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="border border-slate-200 rounded-lg p-3">
                      <p className="text-slate-500">Kelengkapan Data</p>
                      <p className="font-mono-tabular text-lg font-bold text-slate-900">
                        {formatPercentID(uploadedFileMeta.qualitySummary.completenessPercent)}
                      </p>
                    </div>
                    <div className="border border-slate-200 rounded-lg p-3">
                      <p className="text-slate-500">Duplikat / Inkonsistensi</p>
                      <p className="font-mono-tabular text-lg font-bold text-slate-900">
                        {uploadedFileMeta.qualitySummary.duplicateRowCount} /{' '}
                        {uploadedFileMeta.qualitySummary.inconsistencyCount}
                      </p>
                    </div>
                    <div className="border border-slate-200 rounded-lg p-3">
                      <p className="text-slate-500">Total Pendapatan</p>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatRupiah(analysis.metrics.totalRevenue)}
                      </p>
                    </div>
                    <div className="border border-slate-200 rounded-lg p-3">
                      <p className="text-slate-500">Laba Bersih</p>
                      <p className="font-mono-tabular text-sm font-bold text-slate-900">
                        {formatRupiah(analysis.metrics.totalProfit)}
                      </p>
                    </div>
                  </div>

                  {uploadedFileMeta.warnings.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-amber-800">Peringatan Data:</p>
                      {uploadedFileMeta.warnings.map((w, i) => (
                        <div key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                          {w.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {analysis.missingMetrics.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700">Informasi yang Masih Dibutuhkan:</p>
                      {analysis.missingMetrics.map((m, i) => (
                        <div key={i} className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          {m}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: DIAGNOSIS MASALAH */}
        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">5. Diagnosis Masalah Bisnis</h3>
                <p className="text-xs text-slate-500">
                  Memisahkan fakta terukur dari hipotesis; korelasi tidak disajikan sebagai kausalitas mutlak.
                </p>
              </div>
              {diagnosis && (
                <span className="font-mono-tabular text-xs font-semibold text-blue-800">
                  Keyakinan: {diagnosis.confidenceLevel} ({diagnosis.confidenceScore}%)
                </span>
              )}
            </div>

            {!diagnosis ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center space-y-3">
                <p className="text-sm font-medium text-slate-800">Diagnosis Belum Dihasilkan</p>
                <p className="text-xs text-slate-500">
                  Klik tombol di bawah untuk menjalankan Orchestrator &amp; 5 Agen Spesialis berdasarkan konteks masalah dan data Anda.
                </p>
                <button
                  type="button"
                  onClick={handleRunOrchestratorAgents}
                  disabled={runningAi}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>{runningAi ? 'Memproses...' : 'Jalankan Diagnosis & Agen AI'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-700 mb-1">Ringkasan Masalah</p>
                  <p className="text-sm text-slate-900 leading-relaxed">{diagnosis.problemSummary}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-800 mb-2">Kemungkinan Akar Penyebab</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {diagnosis.rootCauses.map((rc, idx) => (
                      <div key={idx} className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">Indikasi {idx + 1}</span>
                          <span className="text-amber-800 font-medium">Kemungkinan {rc.likelihood}</span>
                        </div>
                        <p className="text-xs font-medium text-slate-900">{rc.cause}</p>
                        <p className="text-xs text-slate-600 leading-relaxed">{rc.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-slate-900">Fakta &amp; Bukti Pendukung</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {[...diagnosis.facts, ...diagnosis.supportingEvidence].map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-slate-900">Hipotesis &amp; Informasi yang Dibutuhkan</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {diagnosis.hypotheses.map((h, i) => (
                        <li key={`h_${i}`}>Hipotesis: {h}</li>
                      ))}
                      {diagnosis.missingInformation.map((m, i) => (
                        <li key={`m_${i}`} className="text-amber-800">
                          Data dibutuhkan: {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {diagnosis.limitations.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-1">
                    <p className="font-semibold">Keterbatasan Analisis:</p>
                    {diagnosis.limitations.map((lim, i) => (
                      <p key={i}>• {lim}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 6: ALTERNATIF STRATEGI */}
        {step === 6 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">6. Alternatif Strategi Bisnis</h3>
                <p className="text-xs text-slate-500">
                  Bandingkan pilihan strategi yang berbeda secara substansial sebelum dinilai dengan metode SAW.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAlternative}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Alternatif</span>
              </button>
            </div>

            {alternatives.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Belum ada alternatif strategi. Klik "Jalankan Analisis 5 Agen AI" atau "Tambah Alternatif".
              </div>
            ) : (
              <div className="space-y-4">
                {alternatives.map((alt, idx) => (
                  <div key={alt.id || idx} className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <input
                        type="text"
                        value={alt.title}
                        onChange={(e) => {
                          const next = [...alternatives];
                          next[idx] = { ...alt, title: e.target.value };
                          setAlternatives(next);
                        }}
                        className="flex-1 text-sm font-semibold text-slate-900 border-b border-transparent focus:border-blue-600 focus:outline-none pb-0.5"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={alt.complexity}
                          onChange={(e) => {
                            const next = [...alternatives];
                            next[idx] = { ...alt, complexity: e.target.value as ComplexityLevel };
                            setAlternatives(next);
                          }}
                          className="text-xs border border-slate-200 rounded-md px-2 py-1 bg-white"
                        >
                          <option value="Rendah">Kompleksitas: Rendah</option>
                          <option value="Sedang">Kompleksitas: Sedang</option>
                          <option value="Tinggi">Kompleksitas: Tinggi</option>
                        </select>
                        {alternatives.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAlternatives((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            aria-label="Hapus alternatif"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={alt.description}
                      onChange={(e) => {
                        const next = [...alternatives];
                        next[idx] = { ...alt, description: e.target.value };
                        setAlternatives(next);
                      }}
                      className="w-full text-xs text-slate-700 border border-slate-200 rounded-lg p-2.5"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="bg-slate-50 p-3 rounded-lg">
                        <p className="font-semibold text-emerald-800 mb-1">Keunggulan</p>
                        <ul className="space-y-1 text-slate-600 list-disc list-inside">
                          {alt.pros.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg">
                        <p className="font-semibold text-amber-800 mb-1">Kekurangan</p>
                        <ul className="space-y-1 text-slate-600 list-disc list-inside">
                          {alt.cons.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg">
                        <p className="font-semibold text-slate-800 mb-1">Kebutuhan Sumber Daya &amp; Risiko</p>
                        <p className="text-slate-600">{alt.resourceNeeds}</p>
                        <p className="text-red-800 mt-1">Risiko: {alt.risks}</p>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-lg">
                        <p className="font-semibold text-blue-800 mb-1">Kondisi Keberhasilan</p>
                        <p className="text-slate-600">{alt.successConditions}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 7: ANALISIS RISIKO & SKENARIO */}
        {step === 7 && (
          <div className="space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">7. Analisis Risiko &amp; Skenario</h3>
              <p className="text-xs text-slate-500">
                Identifikasi risiko utama beserta mitigasi serta perbandingan skenario Konservatif, Moderat, dan Optimistis.
              </p>
            </div>

            {!riskAssessment ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Analisis risiko belum tersedia. Klik "Jalankan Analisis 5 Agen AI" untuk membuatnya otomatis.
              </div>
            ) : (
              <div className="space-y-6">
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="text-left font-medium px-4 py-3">Risiko</th>
                        <th className="text-left font-medium px-4 py-3">Kategori</th>
                        <th className="text-left font-medium px-4 py-3">Probabilitas</th>
                        <th className="text-left font-medium px-4 py-3">Dampak</th>
                        <th className="text-left font-medium px-4 py-3">Langkah Mitigasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {riskAssessment.riskItems.map((r, i) => (
                        <tr key={i}>
                          <td className="px-4 py-3 font-medium text-slate-900">{r.title}</td>
                          <td className="px-4 py-3 text-slate-600">{r.category}</td>
                          <td className="px-4 py-3 text-slate-700">{r.probability}</td>
                          <td className="px-4 py-3 font-medium text-red-700">{r.impact}</td>
                          <td className="px-4 py-3 text-slate-600">{r.mitigation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    riskAssessment.scenarios.conservative,
                    riskAssessment.scenarios.moderate,
                    riskAssessment.scenarios.optimistic,
                  ].map((sc) => (
                    <div key={sc.name} className="border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">Skenario {sc.name}</span>
                        <span className="font-mono-tabular font-semibold text-teal-800">
                          {sc.projectedRevenueChange}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        Dampak Margin: <strong className="text-slate-900">{sc.projectedMarginImpact}</strong>
                      </p>
                      <p className="text-slate-600 leading-relaxed">{sc.consequences}</p>
                      <div className="pt-2 border-t border-slate-100">
                        <p className="font-semibold text-slate-800 mb-1">Asumsi:</p>
                        <ul className="space-y-1 text-slate-600 list-disc list-inside">
                          {sc.assumptions.map((a, idx) => (
                            <li key={idx}>{a}</li>
                          ))}
                        </ul>
                        <p className="text-blue-800 mt-2">Pagar Pengaman: {sc.recommendedGuardrail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 8: PERBANDINGAN KEPUTUSAN (SAW) */}
        {step === 8 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  8. Perbandingan Keputusan — Simple Additive Weighting (SAW)
                </h3>
                <p className="text-xs text-slate-500">
                  Benefit: rij = xij / max(xij) · Cost: rij = min(xij) / xij · Skor Akhir: Vi = Σ(wj × rij). Total bobot wajib 100%.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddCriterion}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Kriteria</span>
                </button>
                <button
                  type="button"
                  onClick={handleRecalculateAndSaveSaw}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer"
                >
                  Simpan &amp; Kunci Peringkat SAW
                </button>
              </div>
            </div>

            {/* Criteria Weights */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">Pengaturan Kriteria &amp; Bobot</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    Math.abs(totalWeight - 100) <= 0.01 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  Total Bobot: {totalWeight.toFixed(1)}% (Target: 100%)
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-3 py-2.5">Nama Kriteria</th>
                      <th className="text-left font-medium px-3 py-2.5">Jenis</th>
                      <th className="text-right font-medium px-3 py-2.5">Bobot (%)</th>
                      <th className="text-left font-medium px-3 py-2.5">Keterangan</th>
                      <th className="text-right font-medium px-3 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {criteria.map((c, idx) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={c.name}
                            onChange={(e) => {
                              const next = [...criteria];
                              next[idx] = { ...c, name: e.target.value };
                              setCriteria(next);
                            }}
                            className="w-full border border-slate-200 rounded px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={c.type}
                            onChange={(e) => {
                              const next = [...criteria];
                              next[idx] = { ...c, type: e.target.value as CriterionType };
                              setCriteria(next);
                            }}
                            className="border border-slate-200 rounded px-2 py-1 text-xs bg-white"
                          >
                            <option value="benefit">Benefit (Lebih besar lebih baik)</option>
                            <option value="cost">Cost (Lebih kecil lebih baik)</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="1"
                            value={c.weight}
                            onChange={(e) => {
                              const next = [...criteria];
                              next[idx] = { ...c, weight: Number(e.target.value) };
                              setCriteria(next);
                            }}
                            className="w-20 text-right font-mono-tabular border border-slate-200 rounded px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-500">{c.description}</td>
                        <td className="px-3 py-2 text-right">
                          {criteria.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCriteria((prev) => prev.filter((item) => item.id !== c.id))
                              }
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Editable Decision Matrix */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Matriks Keputusan Awal (xij) — Ubah nilai untuk menghitung ulang peringkat otomatis
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-3 py-2.5">Alternatif Strategi</th>
                      {criteria.map((c) => (
                        <th key={c.id} className="text-right font-medium px-3 py-2.5">
                          {c.name} ({c.type === 'benefit' ? 'Benefit' : 'Cost'})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {alternatives.map((alt, aIdx) => (
                      <tr key={alt.id || aIdx}>
                        <td className="px-3 py-2 font-medium text-slate-900">{alt.title}</td>
                        {criteria.map((c) => {
                          const val = alt.criteriaScores?.[c.id];
                          return (
                            <td key={c.id} className="px-3 py-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                value={val === null || val === undefined ? '' : val}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  const next = [...alternatives];
                                  next[aIdx] = {
                                    ...alt,
                                    criteriaScores: {
                                      ...alt.criteriaScores,
                                      [c.id]: rawVal === '' ? null : Number(rawVal),
                                    },
                                  };
                                  setAlternatives(next);
                                }}
                                placeholder="Kosong"
                                className={`w-24 text-right font-mono-tabular border rounded px-2 py-1 text-xs ${
                                  val === null || val === undefined || (c.type === 'cost' && val <= 0)
                                    ? 'border-red-400 bg-red-50'
                                    : 'border-slate-200'
                                }`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Validation Errors OR Normalized Matrix & Ranking */}
            {!liveSaw.isValid ? (
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-1 text-xs text-red-900">
                <p className="font-semibold">Validasi Perhitungan SAW Belum Terpenuhi:</p>
                {liveSaw.validationErrors.map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-2">
                  <p className="text-xs font-semibold text-slate-800">Matriks Ternormalisasi (rij)</p>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">Alternatif</th>
                          {criteria.map((c) => (
                            <th key={c.id} className="text-right font-medium px-3 py-2">
                              {c.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {liveSaw.normalizedMatrix.map((row) => (
                          <tr key={row.alternativeId}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.alternativeTitle}
                            </td>
                            {criteria.map((c) => (
                              <td key={c.id} className="px-3 py-2 text-right font-mono-tabular text-slate-700">
                                {(row.values[c.id] ?? 0).toFixed(4)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-2">
                  <p className="text-xs font-semibold text-slate-800">Skor Akhir &amp; Peringkat (Vi)</p>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {liveSaw.rankedAlternatives.map((item) => (
                      <div key={item.alternativeId} className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900">
                            Peringkat #{item.rank} · {item.alternativeTitle}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-sm font-bold text-blue-700 shrink-0">
                          {item.finalScore.toFixed(4)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">{liveSaw.explanation}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 9: REKOMENDASI AKHIR */}
        {step === 9 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">9. Rekomendasi Akhir &amp; Persetujuan</h3>
                <p className="text-xs text-slate-500">
                  Tinjau bukti pendukung dan berikan persetujuan eksplisit sebelum eksekusi rencana aksi.
                </p>
              </div>
              {recommendation && (
                <span className="text-xs font-semibold text-slate-800">
                  Status: {getStatusLabelID(recommendation.approvalStatus)}
                </span>
              )}
            </div>

            {!recommendation ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Rekomendasi akhir belum tersedia. Selesaikan perhitungan SAW di Langkah 8 atau jalankan Analisis 5 Agen AI.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-xs font-semibold text-blue-800">Rekomendasi Strategi Utama</p>
                    <span className="font-mono-tabular text-sm font-bold text-slate-900">
                      Skor Keputusan SAW: {recommendation.decisionScore.toFixed(4)}
                    </span>
                  </div>
                  <h4 className="text-lg font-semibold text-slate-900">
                    {recommendation.primaryStrategy}
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed">{recommendation.rationale}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-slate-900">Bukti Pendukung &amp; Dampak yang Diharapkan</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {recommendation.supportingEvidence.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                    <p className="text-teal-800 font-medium pt-1">{recommendation.expectedImpact}</p>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-slate-900">Asumsi, Risiko &amp; Alternatif Cadangan</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {recommendation.assumptions.map((a, i) => (
                        <li key={`a_${i}`}>Asumsi: {a}</li>
                      ))}
                      {recommendation.risks.map((r, i) => (
                        <li key={`r_${i}`} className="text-red-800">
                          Risiko: {r}
                        </li>
                      ))}
                    </ul>
                    <p className="text-slate-800 pt-1">
                      <strong>Alternatif Cadangan:</strong> {recommendation.backupAlternative}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                  <p className="font-semibold text-slate-900">Kondisi Keberhasilan</p>
                  <ul className="space-y-1 text-slate-600 list-disc list-inside">
                    {recommendation.successConditions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                {/* Human-in-the-loop Approval Panel */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-3 bg-white">
                  <p className="text-xs font-semibold text-slate-900">
                    Keputusan Pemilik Bisnis (Wajib Persetujuan Manusia)
                  </p>
                  <textarea
                    rows={2}
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Tambahkan catatan persetujuan, alasan revisi, atau alasan penolakan..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleApprovalAction('approved')}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Setujui Rekomendasi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApprovalAction('revised')}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-medium cursor-pointer"
                    >
                      <span>Minta Revisi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApprovalAction('rejected')}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-medium cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 10: RENCANA AKSI */}
        {step === 10 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">10. Rencana Aksi &amp; Laporan PDF</h3>
                <p className="text-xs text-slate-500">
                  Tandai progres pelaksanaan langkah dan ekspor seluruh ringkasan keputusan ke dokumen PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCurrentPdf}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Ekspor Laporan PDF</span>
              </button>
            </div>

            {actionItems.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Rencana aksi belum tersedia. Jalankan "Jalankan Analisis 5 Agen AI" untuk menyusun langkah implementasi terstruktur.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-center font-medium px-3 py-3">Selesai</th>
                      <th className="text-left font-medium px-3 py-3">Prioritas</th>
                      <th className="text-left font-medium px-3 py-3">Aktivitas</th>
                      <th className="text-left font-medium px-3 py-3">Timeline</th>
                      <th className="text-left font-medium px-3 py-3">Sumber Daya</th>
                      <th className="text-left font-medium px-3 py-3">Penanggung Jawab</th>
                      <th className="text-left font-medium px-3 py-3">Indikator Keberhasilan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {actionItems.map((item) => (
                      <tr key={item.id} className={item.completed ? 'bg-slate-50/70' : ''}>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={() => handleToggleActionCompleted(item.id)}
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-800">{item.priority}</td>
                        <td
                          className={`px-3 py-3 font-medium ${
                            item.completed ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {item.activity}
                        </td>
                        <td className="px-3 py-3 text-slate-600 whitespace-nowrap">{item.timeline}</td>
                        <td className="px-3 py-3 text-slate-600">{item.resources}</td>
                        <td className="px-3 py-3 text-slate-700">{item.owner}</td>
                        <td className="px-3 py-3 text-slate-600">{item.successIndicator}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Step Footer Controls */}
        <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Langkah Sebelumnya</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const next = Math.min(10, step + 1);
              setStep(next);
              if (businessContext.businessName.trim()) {
                await ensureSavedCase(next);
              }
            }}
            disabled={step === 10}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            <span>Langkah Berikutnya</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
