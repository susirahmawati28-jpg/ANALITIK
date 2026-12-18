import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AiAgentsView } from './components/AiAgentsView';
import { BusinessAnalyticsView } from './components/BusinessAnalyticsView';
import { BusinessProfileView } from './components/BusinessProfileView';
import { DashboardView } from './components/DashboardView';
import { DecisionHistoryView } from './components/DecisionHistoryView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { NewDecisionWorkflow } from './components/NewDecisionWorkflow';
import { SettingsView } from './components/SettingsView';
import { SidebarLayout } from './components/SidebarLayout';
import { auth, logOut } from './lib/firebase';
import {
  createAgentRunLogs,
  deleteAllUserData,
  deleteDecisionCase,
  ensureUserProfile,
  exportAllUserData,
  listAllAgentRuns,
  listAllAnalyses,
  listAllRecommendations,
  listBusinessProfiles,
  listDecisionCases,
  loadCaseBundle,
  replaceCaseAlternatives,
  saveBusinessProfile,
  saveDecisionCase,
  updateUserProfile,
  upsertCaseSingleton,
} from './lib/firestoreService';
import { exportDecisionPdf } from './lib/pdfExport';
import { seedSampleDecisionWorkspace } from './lib/sampleData';
import type {
  ActionPlanItem,
  ActionPlanRecord,
  AgentRunRecord,
  AppRoute,
  BusinessProfile,
  DataAnalysisResult,
  DecisionAlternative,
  DecisionCase,
  DiagnosisResult,
  EvaluationCriteriaSet,
  EvaluationCriterion,
  EvaluationResult,
  RecommendationRecord,
  RiskAssessment,
  UploadedFileRecord,
  UserProfile,
} from './types/decisiondesk';

function DecisionDeskApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeRoute, setActiveRoute] = useState<AppRoute>('dashboard');

  const [loadingData, setLoadingData] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businessProfiles, setBusinessProfiles] = useState<BusinessProfile[]>([]);
  const [cases, setCases] = useState<DecisionCase[]>([]);
  const [analyses, setAnalyses] = useState<DataAnalysisResult[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationRecord[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRunRecord[]>([]);

  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [activeBundle, setActiveBundle] = useState<{
    uploadedFile: UploadedFileRecord | null;
    analysis: DataAnalysisResult | null;
    diagnosis: DiagnosisResult | null;
    alternatives: DecisionAlternative[];
    riskAssessment: RiskAssessment | null;
    criteriaSet: EvaluationCriteriaSet | null;
    evaluation: EvaluationResult | null;
    recommendation: RecommendationRecord | null;
    actionPlan: ActionPlanRecord | null;
    agentRuns: AgentRunRecord[];
  }>({
    uploadedFile: null,
    analysis: null,
    diagnosis: null,
    alternatives: [],
    riskAssessment: null,
    criteriaSet: null,
    evaluation: null,
    recommendation: null,
    actionPlan: null,
    agentRuns: [],
  });

  const [aiEngineStatus, setAiEngineStatus] = useState<{
    aiConfigured: boolean;
    engine: 'gemini_ai' | 'rule_based';
  }>({ aiConfigured: false, engine: 'rule_based' });

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.aiConfigured === 'boolean') {
          setAiEngineStatus({ aiConfigured: d.aiConfigured, engine: d.engine });
        }
      })
      .catch(() => {
        // Keep safe default
      });
  }, []);

  const refreshWorkspace = useCallback(async (uid: string, preferredCaseId?: string | null) => {
    setLoadingData(true);
    try {
      const [bps, caseList, analysisList, recList, runList] = await Promise.all([
        listBusinessProfiles(uid),
        listDecisionCases(uid),
        listAllAnalyses(uid),
        listAllRecommendations(uid),
        listAllAgentRuns(uid),
      ]);
      setBusinessProfiles(bps);
      setCases(caseList);
      setAnalyses(analysisList);
      setRecommendations(recList);
      setAgentRuns(runList);

      const targetId =
        preferredCaseId !== undefined
          ? preferredCaseId
          : caseList[0]?.id || null;
      setActiveCaseId(targetId);

      if (targetId) {
        const bundle = await loadCaseBundle(uid, targetId);
        setActiveBundle(bundle);
      } else {
        setActiveBundle({
          uploadedFile: null,
          analysis: null,
          diagnosis: null,
          alternatives: [],
          riskAssessment: null,
          criteriaSet: null,
          evaluation: null,
          recommendation: null,
          actionPlan: null,
          agentRuns: [],
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        const profile = await ensureUserProfile(
          firebaseUser.uid,
          firebaseUser.email || '',
          firebaseUser.displayName || 'Pengguna DecisionDesk',
        );
        setUserProfile(profile);
        await refreshWorkspace(firebaseUser.uid);
      } else {
        setUserProfile(null);
        setBusinessProfiles([]);
        setCases([]);
        setAnalyses([]);
        setRecommendations([]);
        setAgentRuns([]);
        setActiveCaseId(null);
      }
    });
    return unsub;
  }, [refreshWorkspace]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-600">Memuat DecisionDesk...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const activeCase = cases.find((c) => c.id === activeCaseId) || null;

  const handleOpenCase = async (caseId: string) => {
    setActiveCaseId(caseId);
    const bundle = await loadCaseBundle(user.uid, caseId);
    setActiveBundle(bundle);
    setActiveRoute('new_decision');
  };

  const handleStartNewDecision = () => {
    setActiveCaseId(null);
    setActiveBundle({
      uploadedFile: null,
      analysis: null,
      diagnosis: null,
      alternatives: [],
      riskAssessment: null,
      criteriaSet: null,
      evaluation: null,
      recommendation: null,
      actionPlan: null,
      agentRuns: [],
    });
    setActiveRoute('new_decision');
  };

  const handleSeedSampleWorkspace = async () => {
    const { caseId } = await seedSampleDecisionWorkspace(user.uid);
    await refreshWorkspace(user.uid, caseId);
  };

  const handleSaveBusinessProfile = async (
    data: Omit<BusinessProfile, 'ownerUid' | 'createdAt' | 'updatedAt'>,
  ) => {
    await saveBusinessProfile(user.uid, data);
    await refreshWorkspace(user.uid, activeCaseId);
  };

  const handleSaveCase = async (
    caseData: Omit<DecisionCase, 'ownerUid' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> => {
    const id = await saveDecisionCase(user.uid, caseData);
    await refreshWorkspace(user.uid, id);
    return id;
  };

  const handleSaveDatasetAndAnalysis = async (
    targetCaseId: string,
    fileMeta: Omit<UploadedFileRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
    analysisData: Omit<DataAnalysisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
  ) => {
    await upsertCaseSingleton('uploaded_files', `${targetCaseId}_file`, user.uid, targetCaseId, {
      fileName: fileMeta.fileName,
      fileType: fileMeta.fileType,
      rowCount: fileMeta.rowCount,
      detectedColumns: fileMeta.detectedColumns,
      columnMapping: fileMeta.columnMapping,
      qualitySummary: fileMeta.qualitySummary,
      warnings: fileMeta.warnings,
      validationStatus: fileMeta.validationStatus,
      previewRows: fileMeta.previewRows,
    });
    await upsertCaseSingleton(
      'data_analysis_results',
      `${targetCaseId}_analysis`,
      user.uid,
      targetCaseId,
      analysisData as Record<string, unknown>,
    );
    await refreshWorkspace(user.uid, targetCaseId);
  };

  const handleSaveWorkflowArtifacts = async (
    targetCaseId: string,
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
  ) => {
    if (bundle.diagnosis) {
      await upsertCaseSingleton('diagnosis_results', `${targetCaseId}_diagnosis`, user.uid, targetCaseId, {
        problemSummary: bundle.diagnosis.problemSummary,
        rootCauses: bundle.diagnosis.rootCauses,
        supportingEvidence: bundle.diagnosis.supportingEvidence,
        facts: bundle.diagnosis.facts,
        hypotheses: bundle.diagnosis.hypotheses,
        missingInformation: bundle.diagnosis.missingInformation,
        confidenceLevel: bundle.diagnosis.confidenceLevel,
        confidenceScore: bundle.diagnosis.confidenceScore,
        limitations: bundle.diagnosis.limitations,
      });
    }
    if (bundle.alternatives) {
      await replaceCaseAlternatives(user.uid, targetCaseId, bundle.alternatives);
    }
    if (bundle.riskAssessment) {
      await upsertCaseSingleton('risk_assessments', `${targetCaseId}_risk`, user.uid, targetCaseId, {
        riskItems: bundle.riskAssessment.riskItems,
        scenarios: bundle.riskAssessment.scenarios,
      });
    }
    if (bundle.criteria) {
      const totalWeight = bundle.criteria.reduce((s, c) => s + (Number(c.weight) || 0), 0);
      await upsertCaseSingleton('evaluation_criteria', `${targetCaseId}_criteria`, user.uid, targetCaseId, {
        criteria: bundle.criteria,
        totalWeight,
      });
    }
    if (bundle.evaluation) {
      await upsertCaseSingleton('evaluation_results', `${targetCaseId}_eval`, user.uid, targetCaseId, {
        decisionMatrix: bundle.evaluation.decisionMatrix,
        normalizedMatrix: bundle.evaluation.normalizedMatrix,
        rankedAlternatives: bundle.evaluation.rankedAlternatives,
        explanation: bundle.evaluation.explanation,
        isValid: bundle.evaluation.isValid,
        validationErrors: bundle.evaluation.validationErrors,
      });
    }
    if (bundle.recommendation) {
      await upsertCaseSingleton('recommendations', `${targetCaseId}_rec`, user.uid, targetCaseId, {
        primaryStrategy: bundle.recommendation.primaryStrategy,
        rationale: bundle.recommendation.rationale,
        supportingEvidence: bundle.recommendation.supportingEvidence,
        decisionScore: bundle.recommendation.decisionScore,
        assumptions: bundle.recommendation.assumptions,
        risks: bundle.recommendation.risks,
        expectedImpact: bundle.recommendation.expectedImpact,
        backupAlternative: bundle.recommendation.backupAlternative,
        successConditions: bundle.recommendation.successConditions,
        approvalStatus: bundle.recommendation.approvalStatus,
        approvalNote: bundle.recommendation.approvalNote,
      });
    }
    if (bundle.actionPlanItems) {
      await upsertCaseSingleton('action_plans', `${targetCaseId}_plan`, user.uid, targetCaseId, {
        items: bundle.actionPlanItems,
      });
    }
    if (bundle.agentRuns && bundle.agentRuns.length > 0) {
      await createAgentRunLogs(user.uid, targetCaseId, bundle.agentRuns);
    }
    await refreshWorkspace(user.uid, targetCaseId);
  };

  const handleDeleteCase = async (targetCaseId: string) => {
    await deleteDecisionCase(user.uid, targetCaseId);
    const nextId = activeCaseId === targetCaseId ? null : activeCaseId;
    await refreshWorkspace(user.uid, nextId);
  };

  const handleExportCasePdf = async (targetCaseId: string) => {
    const c = cases.find((item) => item.id === targetCaseId);
    if (!c) return;
    const bundle = await loadCaseBundle(user.uid, targetCaseId);
    exportDecisionPdf({
      decisionCase: c,
      analysis: bundle.analysis,
      diagnosis: bundle.diagnosis,
      evaluation: bundle.evaluation,
      riskAssessment: bundle.riskAssessment,
      recommendation: bundle.recommendation,
      actionPlan: bundle.actionPlan,
    });
  };

  const handleExportAllData = async () => {
    const data = await exportAllUserData(user.uid);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decisiondesk_ekspor_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAllData = async () => {
    await deleteAllUserData(user.uid);
    const refreshedProfile = await ensureUserProfile(
      user.uid,
      user.email || '',
      user.displayName || 'Pengguna DecisionDesk',
    );
    setUserProfile(refreshedProfile);
    await refreshWorkspace(user.uid, null);
  };

  return (
    <SidebarLayout
      activeRoute={activeRoute}
      onNavigate={setActiveRoute}
      onStartNewDecision={handleStartNewDecision}
      userEmail={user.email || ''}
      userDisplayName={userProfile?.displayName || user.displayName || 'Pengguna DecisionDesk'}
      onSignOut={logOut}
    >
      {loadingData && cases.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Memuat ruang kerja DecisionDesk Anda...
        </div>
      ) : (
        <>
          {activeRoute === 'dashboard' && (
            <DashboardView
              cases={cases}
              businessProfiles={businessProfiles}
              analyses={analyses}
              recommendations={recommendations}
              agentRuns={agentRuns}
              activeCase={activeCase}
              activeAnalysis={activeBundle.analysis}
              activeDiagnosis={activeBundle.diagnosis}
              activeEvaluation={activeBundle.evaluation}
              activeRisk={activeBundle.riskAssessment}
              aiEngineStatus={aiEngineStatus}
              onOpenCase={handleOpenCase}
              onStartNewDecision={handleStartNewDecision}
              onSeedSampleWorkspace={handleSeedSampleWorkspace}
              onNavigate={setActiveRoute}
            />
          )}

          {activeRoute === 'new_decision' && (
            <NewDecisionWorkflow
              uid={user.uid}
              businessProfiles={businessProfiles}
              initialCase={activeCase}
              initialUploadedFile={activeBundle.uploadedFile}
              initialAnalysis={activeBundle.analysis}
              initialDiagnosis={activeBundle.diagnosis}
              initialAlternatives={activeBundle.alternatives}
              initialRisk={activeBundle.riskAssessment}
              initialCriteriaSet={activeBundle.criteriaSet}
              initialEvaluation={activeBundle.evaluation}
              initialRecommendation={activeBundle.recommendation}
              initialActionPlan={activeBundle.actionPlan}
              onSaveCase={handleSaveCase}
              onSaveDatasetAndAnalysis={handleSaveDatasetAndAnalysis}
              onSaveWorkflowArtifacts={handleSaveWorkflowArtifacts}
            />
          )}

          {activeRoute === 'history' && (
            <DecisionHistoryView
              cases={cases}
              onOpenCase={handleOpenCase}
              onDeleteCase={handleDeleteCase}
              onExportCasePdf={handleExportCasePdf}
              onStartNewDecision={handleStartNewDecision}
            />
          )}

          {activeRoute === 'analytics' && (
            <BusinessAnalyticsView
              activeCase={activeCase}
              uploadedFile={activeBundle.uploadedFile}
              analysis={activeBundle.analysis}
              onSaveDatasetAndAnalysis={async (fileMeta, analysisData) => {
                if (activeCase?.id) {
                  await handleSaveDatasetAndAnalysis(activeCase.id, fileMeta, analysisData);
                }
              }}
              onStartNewDecision={handleStartNewDecision}
            />
          )}

          {activeRoute === 'ai_agents' && (
            <AiAgentsView agentRuns={agentRuns} aiEngineStatus={aiEngineStatus} />
          )}

          {activeRoute === 'business_profile' && (
            <BusinessProfileView
              profiles={businessProfiles}
              onSaveProfile={handleSaveBusinessProfile}
            />
          )}

          {activeRoute === 'settings' && (
            <SettingsView
              userProfile={userProfile}
              onUpdateProfile={async (updates) => {
                await updateUserProfile(user.uid, updates);
                setUserProfile((prev) => (prev ? { ...prev, ...updates } : prev));
              }}
              onExportAllData={handleExportAllData}
              onDeleteAllData={handleDeleteAllData}
            />
          )}
        </>
      )}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DecisionDeskApp />
    </ErrorBoundary>
  );
}
