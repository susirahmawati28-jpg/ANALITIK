import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createSafeDocId } from './formatters';
import type {
  ActionPlanRecord,
  AgentRunRecord,
  BusinessProfile,
  DataAnalysisResult,
  DecisionAlternative,
  DecisionCase,
  DiagnosisResult,
  EvaluationCriteriaSet,
  EvaluationResult,
  RecommendationRecord,
  RiskAssessment,
  UploadedFileRecord,
  UserProfile,
} from '../types/decisiondesk';

async function listByOwner<T>(colName: string, uid: string, maxRows = 50): Promise<T[]> {
  try {
    const q = query(
      collection(db, colName),
      where('ownerUid', '==', uid),
      limit(maxRows),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

async function listByCaseAndOwner<T>(
  colName: string,
  uid: string,
  caseId: string,
  maxRows = 30,
): Promise<T[]> {
  try {
    const q = query(
      collection(db, colName),
      where('ownerUid', '==', uid),
      where('caseId', '==', caseId),
      limit(maxRows),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

// User Profile
export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<UserProfile> {
  const path = `profiles/${uid}`;
  try {
    const ref = doc(db, 'profiles', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as UserProfile;
    }
    const payload: UserProfile = {
      uid,
      displayName: (displayName || email.split('@')[0] || 'Pengguna DecisionDesk').slice(0, 120),
      email: email.slice(0, 180),
      businessRole: 'Pemilik Bisnis / Pengambil Keputusan',
      privacyConsent: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; businessRole: string; privacyConsent: boolean },
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    const ref = doc(db, 'profiles', uid);
    await updateDoc(ref, {
      displayName: updates.displayName.slice(0, 120),
      businessRole: updates.businessRole.slice(0, 80),
      privacyConsent: updates.privacyConsent,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Business Profiles
export const listBusinessProfiles = (uid: string) =>
  listByOwner<BusinessProfile>('business_profiles', uid, 20);

export async function saveBusinessProfile(
  uid: string,
  data: Omit<BusinessProfile, 'ownerUid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = data.id || createSafeDocId('bp');
  const path = `business_profiles/${id}`;
  try {
    const ref = doc(db, 'business_profiles', id);
    const existing = data.id ? await getDoc(ref) : null;
    if (existing?.exists()) {
      await updateDoc(ref, {
        businessName: data.businessName.slice(0, 160),
        industry: data.industry.slice(0, 100),
        scale: data.scale,
        productsOrServices: data.productsOrServices.slice(0, 1000),
        targetMarket: data.targetMarket.slice(0, 500),
        businessGoals: data.businessGoals.slice(0, 1000),
        budget: Number(data.budget) || 0,
        constraints: data.constraints.slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        businessName: data.businessName.slice(0, 160),
        industry: data.industry.slice(0, 100),
        scale: data.scale,
        productsOrServices: data.productsOrServices.slice(0, 1000),
        targetMarket: data.targetMarket.slice(0, 500),
        businessGoals: data.businessGoals.slice(0, 1000),
        budget: Number(data.budget) || 0,
        constraints: data.constraints.slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Decision Cases
export const listDecisionCases = (uid: string) =>
  listByOwner<DecisionCase>('decision_cases', uid, 50);

export async function saveDecisionCase(
  uid: string,
  data: Omit<DecisionCase, 'ownerUid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = data.id || createSafeDocId('case');
  const path = `decision_cases/${id}`;
  try {
    const ref = doc(db, 'decision_cases', id);
    const existing = data.id ? await getDoc(ref) : null;
    const cleanPayload = {
      businessProfileId: (data.businessProfileId || '').slice(0, 128),
      title: data.title.slice(0, 200),
      category: data.category.slice(0, 80),
      priority: data.priority,
      impactScore: Math.max(0, Math.min(100, Number(data.impactScore) || 0)),
      recommendedAction: (data.recommendedAction || '').slice(0, 400),
      status: data.status,
      currentStep: Math.max(1, Math.min(10, Math.round(data.currentStep))),
      businessContext: data.businessContext,
      problemDescription: data.problemDescription,
    };
    if (existing?.exists()) {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDecisionCase(uid: string, caseId: string): Promise<void> {
  const childCollections = [
    'uploaded_files',
    'data_analysis_results',
    'diagnosis_results',
    'decision_alternatives',
    'risk_assessments',
    'evaluation_criteria',
    'evaluation_results',
    'recommendations',
    'action_plans',
    'agent_runs',
  ];
  for (const col of childCollections) {
    const rows = await listByCaseAndOwner<{ id?: string }>(col, uid, caseId, 50);
    for (const r of rows) {
      if (r.id) {
        try {
          await deleteDoc(doc(db, col, r.id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `${col}/${r.id}`);
        }
      }
    }
  }
  try {
    await deleteDoc(doc(db, 'decision_cases', caseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `decision_cases/${caseId}`);
  }
}

// Generic Upsert Helper for Case Sub-artifacts (1 doc per case or multiple)
export async function upsertCaseSingleton<T extends Record<string, unknown>>(
  colName: string,
  docId: string,
  uid: string,
  caseId: string,
  payload: T,
): Promise<string> {
  const path = `${colName}/${docId}`;
  const sanitizedPayload = { ...payload };
  delete sanitizedPayload.id;
  delete sanitizedPayload.ownerUid;
  delete sanitizedPayload.caseId;
  delete sanitizedPayload.createdAt;
  delete sanitizedPayload.updatedAt;

  try {
    const ref = doc(db, colName, docId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...sanitizedPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        caseId,
        ...sanitizedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function replaceCaseAlternatives(
  uid: string,
  caseId: string,
  alternatives: Omit<DecisionAlternative, 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>[],
): Promise<DecisionAlternative[]> {
  const existing = await listByCaseAndOwner<DecisionAlternative>('decision_alternatives', uid, caseId);
  for (const item of existing) {
    if (item.id) {
      try {
        await deleteDoc(doc(db, 'decision_alternatives', item.id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `decision_alternatives/${item.id}`);
      }
    }
  }
  const saved: DecisionAlternative[] = [];
  for (let i = 0; i < alternatives.length; i++) {
    const alt = alternatives[i];
    const id = alt.id || `${caseId}_alt_${i + 1}`;
    const docData = {
      ownerUid: uid,
      caseId,
      title: alt.title.slice(0, 200),
      description: alt.description.slice(0, 2500),
      pros: alt.pros.slice(0, 15),
      cons: alt.cons.slice(0, 15),
      resourceNeeds: alt.resourceNeeds.slice(0, 800),
      complexity: alt.complexity,
      risks: alt.risks.slice(0, 1000),
      successConditions: alt.successConditions.slice(0, 1000),
      criteriaScores: alt.criteriaScores,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'decision_alternatives', id), docData);
      saved.push({ id, ...alt, ownerUid: uid, caseId });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `decision_alternatives/${id}`);
    }
  }
  return saved;
}

export async function createAgentRunLogs(
  uid: string,
  caseId: string,
  runs: Omit<AgentRunRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt'>[],
): Promise<void> {
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    const id = createSafeDocId(`run_${i}`);
    try {
      await setDoc(doc(db, 'agent_runs', id), {
        ownerUid: uid,
        caseId,
        agentName: run.agentName.slice(0, 120),
        role: run.role.slice(0, 200),
        status: run.status,
        findings: run.findings.slice(0, 20),
        evidence: run.evidence.slice(0, 20),
        assumptions: run.assumptions.slice(0, 20),
        limitations: run.limitations.slice(0, 20),
        confidence: run.confidence.slice(0, 40),
        nextSteps: run.nextSteps.slice(0, 20),
        executionMode: run.executionMode,
        durationMs: Math.max(0, Math.round(run.durationMs)),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `agent_runs/${id}`);
    }
  }
}

export async function loadCaseBundle(uid: string, caseId: string) {
  const [
    uploadedFiles,
    analyses,
    diagnoses,
    alternatives,
    risks,
    criteriaSets,
    evaluations,
    recommendations,
    actionPlans,
    agentRuns,
  ] = await Promise.all([
    listByCaseAndOwner<UploadedFileRecord>('uploaded_files', uid, caseId, 10),
    listByCaseAndOwner<DataAnalysisResult>('data_analysis_results', uid, caseId, 5),
    listByCaseAndOwner<DiagnosisResult>('diagnosis_results', uid, caseId, 5),
    listByCaseAndOwner<DecisionAlternative>('decision_alternatives', uid, caseId, 15),
    listByCaseAndOwner<RiskAssessment>('risk_assessments', uid, caseId, 5),
    listByCaseAndOwner<EvaluationCriteriaSet>('evaluation_criteria', uid, caseId, 5),
    listByCaseAndOwner<EvaluationResult>('evaluation_results', uid, caseId, 5),
    listByCaseAndOwner<RecommendationRecord>('recommendations', uid, caseId, 5),
    listByCaseAndOwner<ActionPlanRecord>('action_plans', uid, caseId, 5),
    listByCaseAndOwner<AgentRunRecord>('agent_runs', uid, caseId, 30),
  ]);

  return {
    uploadedFile: uploadedFiles[0] ?? null,
    analysis: analyses[0] ?? null,
    diagnosis: diagnoses[0] ?? null,
    alternatives,
    riskAssessment: risks[0] ?? null,
    criteriaSet: criteriaSets[0] ?? null,
    evaluation: evaluations[0] ?? null,
    recommendation: recommendations[0] ?? null,
    actionPlan: actionPlans[0] ?? null,
    agentRuns,
  };
}

export const listAllAnalyses = (uid: string) =>
  listByOwner<DataAnalysisResult>('data_analysis_results', uid, 30);

export const listAllRecommendations = (uid: string) =>
  listByOwner<RecommendationRecord>('recommendations', uid, 30);

export const listAllAgentRuns = (uid: string) =>
  listByOwner<AgentRunRecord>('agent_runs', uid, 50);

export const listAllUploadedFiles = (uid: string) =>
  listByOwner<UploadedFileRecord>('uploaded_files', uid, 30);

export async function exportAllUserData(uid: string) {
  const collections = [
    'business_profiles',
    'decision_cases',
    'uploaded_files',
    'data_analysis_results',
    'diagnosis_results',
    'decision_alternatives',
    'risk_assessments',
    'evaluation_criteria',
    'evaluation_results',
    'recommendations',
    'action_plans',
    'agent_runs',
  ];
  const exported: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    uid,
  };
  try {
    const profileSnap = await getDoc(doc(db, 'profiles', uid));
    exported.profile = profileSnap.exists() ? profileSnap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
  }
  for (const col of collections) {
    exported[col] = await listByOwner(col, uid, 50);
  }
  return exported;
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const collections = [
    'agent_runs',
    'action_plans',
    'recommendations',
    'evaluation_results',
    'evaluation_criteria',
    'risk_assessments',
    'decision_alternatives',
    'diagnosis_results',
    'data_analysis_results',
    'uploaded_files',
    'decision_cases',
    'business_profiles',
  ];
  for (const col of collections) {
    const rows = await listByOwner<{ id?: string }>(col, uid, 50);
    for (const r of rows) {
      if (r.id) {
        try {
          await deleteDoc(doc(db, col, r.id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `${col}/${r.id}`);
        }
      }
    }
  }
  try {
    await deleteDoc(doc(db, 'profiles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `profiles/${uid}`);
  }
}
