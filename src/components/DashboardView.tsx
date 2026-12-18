import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch, parseJsonResponse } from '../lib/firebase';
import { formatDateID, formatNumberID, getStatusLabelID } from '../lib/formatters';
import type {
  AgentRunRecord,
  AppRoute,
  AssistantMessage,
  BusinessProfile,
  DataAnalysisResult,
  DecisionCase,
  DiagnosisResult,
  EvaluationResult,
  RecommendationRecord,
  RiskAssessment,
} from '../types/decisiondesk';

interface DashboardViewProps {
  cases: DecisionCase[];
  businessProfiles: BusinessProfile[];
  analyses: DataAnalysisResult[];
  recommendations: RecommendationRecord[];
  agentRuns: AgentRunRecord[];
  activeCase: DecisionCase | null;
  activeAnalysis: DataAnalysisResult | null;
  activeDiagnosis: DiagnosisResult | null;
  activeEvaluation: EvaluationResult | null;
  activeRisk: RiskAssessment | null;
  aiEngineStatus: { aiConfigured: boolean; engine: 'gemini_ai' | 'rule_based' };
  onOpenCase: (caseId: string) => void;
  onStartNewDecision: () => void;
  onSeedSampleWorkspace: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

const QUICK_QUESTIONS = [
  'Mengapa penjualan bisnis saya menurun?',
  'Produk mana yang memiliki performa terbaik?',
  'Produk mana yang paling menguntungkan?',
  'Apakah saya perlu mengubah harga atau strategi pemasaran?',
  'Strategi mana yang memiliki risiko paling rendah?',
];

export function DashboardView({
  cases,
  businessProfiles,
  analyses,
  recommendations,
  agentRuns,
  activeCase,
  activeAnalysis,
  activeDiagnosis,
  activeEvaluation,
  activeRisk,
  aiEngineStatus,
  onOpenCase,
  onStartNewDecision,
  onSeedSampleWorkspace,
  onNavigate,
}: DashboardViewProps) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Halo! Saya Asisten Bisnis DecisionDesk. Ajukan pertanyaan mengenai data penjualan, kinerja produk, diagnosis masalah, atau strategi SAW Anda. Saya hanya menjawab berdasarkan data dan bukti yang tersedia.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [asking, setAsking] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const kpis = useMemo(() => {
    const activeCount = cases.filter(
      (c) => c.status === 'draft' || c.status === 'in_progress' || c.status === 'revised',
    ).length;
    const completedAnalyses = analyses.length;
    const recsCount = recommendations.length;
    const waitingApproval = cases.filter((c) => c.status === 'waiting_approval').length;
    return { activeCount, completedAnalyses, recsCount, waitingApproval };
  }, [cases, analyses, recommendations]);

  const prioritizedQueue = useMemo(() => {
    const priorityWeight: Record<string, number> = { Tinggi: 3, Sedang: 2, Rendah: 1 };
    return [...cases]
      .sort((a, b) => {
        const diffP = (priorityWeight[b.priority] ?? 0) - (priorityWeight[a.priority] ?? 0);
        if (diffP !== 0) return diffP;
        return (b.impactScore ?? 0) - (a.impactScore ?? 0);
      })
      .slice(0, 6);
  }, [cases]);

  const performanceTrendData = useMemo(() => {
    const monthBuckets = new Map<
      string,
      { periode: string; kasus: number; analisis: number; rekomendasi: number; disetujui: number }
    >();

    const toMonthKey = (val: unknown) => {
      if (!val) return 'Periode Kini';
      let d: Date | null = null;
      if (val instanceof Date) d = val;
      else if (typeof val === 'string' || typeof val === 'number') d = new Date(val);
      else if (typeof val === 'object' && val !== null && 'toDate' in val) {
        d = (val as { toDate: () => Date }).toDate();
      }
      if (!d || Number.isNaN(d.getTime())) return 'Periode Kini';
      return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(d);
    };

    for (const c of cases) {
      const k = toMonthKey(c.createdAt);
      const b = monthBuckets.get(k) ?? {
        periode: k,
        kasus: 0,
        analisis: 0,
        rekomendasi: 0,
        disetujui: 0,
      };
      b.kasus += 1;
      if (c.status === 'approved') b.disetujui += 1;
      monthBuckets.set(k, b);
    }

    for (const a of analyses) {
      const k = toMonthKey(a.createdAt);
      const b = monthBuckets.get(k) ?? {
        periode: k,
        kasus: 0,
        analisis: 0,
        rekomendasi: 0,
        disetujui: 0,
      };
      b.analisis += 1;
      monthBuckets.set(k, b);
    }

    for (const r of recommendations) {
      const k = toMonthKey(r.createdAt);
      const b = monthBuckets.get(k) ?? {
        periode: k,
        kasus: 0,
        analisis: 0,
        rekomendasi: 0,
        disetujui: 0,
      };
      b.rekomendasi += 1;
      monthBuckets.set(k, b);
    }

    return Array.from(monthBuckets.values());
  }, [cases, analyses, recommendations]);

  const handleAskAssistant = async (promptText?: string) => {
    const queryText = (promptText ?? question).trim();
    if (!queryText || asking) return;
    setQuestion('');
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: queryText,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setAsking(true);

    try {
      const res = await authFetch('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          question: queryText,
          businessContext: activeCase?.businessContext || businessProfiles[0] || null,
          activeCase: activeCase
            ? {
                title: activeCase.title,
                category: activeCase.category,
                status: activeCase.status,
                problemDescription: activeCase.problemDescription,
              }
            : null,
          analysisSummary: activeAnalysis
            ? {
                metrics: activeAnalysis.metrics,
                productPerformance: activeAnalysis.productPerformance.slice(0, 10),
                limitations: activeAnalysis.limitations,
              }
            : null,
          diagnosis: activeDiagnosis ?? null,
          evaluation: activeEvaluation
            ? {
                rankedAlternatives: activeEvaluation.rankedAlternatives,
                explanation: activeEvaluation.explanation,
              }
            : null,
        }),
      });
      const data = await parseJsonResponse<{
        answer: string;
        evidenceUsed?: string[];
        executionMode?: 'gemini_ai' | 'rule_based';
      }>(res, 'Asisten AI (/api/ai/assistant)');
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          evidenceUsed: data.evidenceUsed,
          executionMode: data.executionMode,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Terjadi gangguan saat memproses pertanyaan Anda.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedSampleWorkspace();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Empty / Onboarding Banner when user has no cases */}
      {cases.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Selamat Datang di DecisionDesk
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mulai kasus keputusan pertama Anda untuk mengunggah data penjualan CSV/XLSX dan menjalankan diagnosis terstruktur, atau muat ruang kerja contoh UMKM (Kopi &amp; Roastery Nusantara) untuk melihat cara kerja lengkapnya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleSeedClick}
              disabled={seeding}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              {seeding ? 'Memuat Data Contoh...' : 'Muat Data Contoh UMKM'}
            </button>
            <button
              type="button"
              onClick={onStartNewDecision}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Mulai Keputusan Baru</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* A. KPI Overview */}
      <section aria-label="Ringkasan KPI Keputusan" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Keputusan Aktif</p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">
            {formatNumberID(kpis.activeCount)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sedang disusun atau dianalisis</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Analisis Selesai</p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">
            {formatNumberID(kpis.completedAnalyses)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Dataset tervalidasi &amp; terhitung</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rekomendasi Dihasilkan</p>
          <p className="font-mono-tabular text-3xl font-bold text-slate-900 mt-2">
            {formatNumberID(kpis.recsCount)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Berbasis matriks SAW &amp; bukti</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Persetujuan</p>
          <p className="font-mono-tabular text-3xl font-bold text-blue-700 mt-2">
            {formatNumberID(kpis.waitingApproval)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Memerlukan tinjauan pemilik bisnis</p>
        </div>
      </section>

      {/* B. Antrean Keputusan Prioritas AI + C. Asisten AI Bisnis */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* B. Queue */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Antrean Keputusan Prioritas AI
              </h2>
              <p className="text-xs text-slate-500">
                Diurutkan berdasarkan tingkat urgensi dan skor dampak bisnis
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </div>

          {prioritizedQueue.length === 0 ? (
            <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700">Antrean keputusan masih kosong</p>
              <p className="text-xs text-slate-500 mt-1">
                Buat kasus keputusan baru atau muat data contoh UMKM di atas.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">Prioritas</th>
                    <th className="text-left font-medium px-4 py-3">Kasus Keputusan</th>
                    <th className="text-left font-medium px-4 py-3">Kategori</th>
                    <th className="text-right font-medium px-4 py-3">Dampak</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prioritizedQueue.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => c.id && onOpenCase(c.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            c.priority === 'Tinggi'
                              ? 'text-red-700'
                              : c.priority === 'Sedang'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {c.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 text-xs sm:text-sm">{c.title}</p>
                        <p className="text-xs text-slate-500 truncate max-w-[260px]">
                          {c.recommendedAction || 'Menunggu evaluasi alternatif SAW'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{c.category}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-xs font-semibold text-slate-900">
                        {formatNumberID(c.impactScore)}/100
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {getStatusLabelID(c.status)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* C. Integrated Business AI Assistant */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Asisten AI Bisnis Terintegrasi
              </h2>
              <p className="text-xs text-slate-500">
                {activeCase
                  ? `Konteks aktif: ${activeCase.title}`
                  : 'Terhubung ke profil & data analisis aktif'}
              </p>
            </div>
            <span className="text-xs font-medium text-teal-800 whitespace-nowrap">
              {aiEngineStatus.aiConfigured ? 'Gemini AI Aktif' : 'Mode Aturan'}
            </span>
          </div>

          <div className="p-4 space-y-3 flex-1 max-h-[340px] overflow-y-auto bg-slate-50/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-3.5 rounded-lg text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-blue-700 text-white ml-8'
                    : 'bg-white border border-slate-200 text-slate-800 mr-4'
                }`}
              >
                <p className="whitespace-pre-line">{m.content}</p>
                {m.evidenceUsed && m.evidenceUsed.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    Bukti rujukan: {m.evidenceUsed.join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAskAssistant(q)}
                  disabled={asking}
                  className="text-left text-[11px] px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskAssistant();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Tanyakan soal produk, margin, atau risiko..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Kirim pertanyaan"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* D. Business Insights (5 Domains) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Wawasan Bisnis Terstruktur</h2>
            <p className="text-xs text-slate-500">
              Dihitung secara transparan dari data bisnis aktual yang tersedia beserta catatan keterbatasannya
            </p>
          </div>
          {activeCase && (
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
            >
              Buka Analitik Lengkap →
            </button>
          )}
        </div>

        {activeAnalysis?.insights && activeAnalysis.insights.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {activeAnalysis.insights.map((ins) => (
              <div key={ins.domain} className="border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{ins.domain}</span>
                  <span
                    className={
                      ins.evidenceBasis === 'data_aktual' ? 'text-teal-700' : 'text-amber-700'
                    }
                  >
                    {ins.evidenceBasis === 'data_aktual' ? 'Data Aktual' : 'Data Terbatas'}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-900">{ins.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{ins.summary}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
            Unggah dataset CSV/XLSX pada alur Keputusan Baru atau Analitik Bisnis untuk melihat wawasan Keuangan, Penjualan, Produk, Pemasaran, dan Operasional.
          </div>
        )}
      </section>

      {/* E. Scenario Comparison + F. Decision Performance Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* E. Scenario Comparison */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Perbandingan Skenario Keputusan</h2>
            <p className="text-xs text-slate-500">
              Proyeksi asumsi dan konsekuensi untuk kasus aktif ({activeCase?.title || 'Belum dipilih'})
            </p>
          </div>

          {activeRisk ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                activeRisk.scenarios.conservative,
                activeRisk.scenarios.moderate,
                activeRisk.scenarios.optimistic,
              ].map((sc) => (
                <div key={sc.name} className="border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">{sc.name}</h3>
                    <span className="font-mono-tabular text-xs font-semibold text-teal-800">
                      {sc.projectedRevenueChange}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Margin: <span className="font-medium text-slate-800">{sc.projectedMarginImpact}</span>
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">{sc.consequences}</p>
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-medium text-slate-700 mb-1">Asumsi Utama:</p>
                    <ul className="space-y-1 text-[11px] text-slate-500 list-disc list-inside">
                      {sc.assumptions.slice(0, 2).map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
              Selesaikan langkah Analisis Risiko &amp; Skenario pada kasus aktif untuk membandingkan skenario Konservatif, Moderat, dan Optimistis.
            </div>
          )}
        </section>

        {/* F. Decision Performance Trends */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Tren Kinerja Keputusan</h2>
            <p className="text-xs text-slate-500">
              Jumlah kasus, analisis selesai, rekomendasi, dan keputusan disetujui
            </p>
          </div>
          {performanceTrendData.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={performanceTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="periode" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="kasus" name="Kasus" fill="#1e293b" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="rekomendasi" name="Rekomendasi" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="disetujui" name="Disetujui" fill="#0f766e" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500 text-center p-4">
              Grafik tren keputusan akan muncul setelah Anda membuat kasus keputusan pertama.
            </div>
          )}
        </section>
      </div>

      {/* G. AI Agent & Security Status */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Status Implementasi AI Agent &amp; Keamanan Data
            </h2>
            <p className="text-xs text-slate-500">
              Status aktual arsitektur Orchestrator, agen spesialis, autentikasi, dan isolasi data
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {agentRuns.length > 0
              ? `Terakhir dijalankan: ${formatDateID(agentRuns[0].createdAt)}`
              : 'Belum ada eksekusi agen tercatat'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Sparkles className="w-4 h-4 text-blue-700" />
              <span>Orchestrator &amp; 5 Agen</span>
            </div>
            <p className="text-slate-600">
              {aiEngineStatus.aiConfigured
                ? 'Terhubung ke Gemini AI di server (/api/ai/*).'
                : 'Mode Berbasis Aturan (Rule-Based) aktif — kunci AI belum dikonfigurasi.'}
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Lock className="w-4 h-4 text-teal-700" />
              <span>Autentikasi &amp; Verifikasi</span>
            </div>
            <p className="text-slate-600">
              Firebase Auth aktif dengan verifikasi token ID pada rute server terlindungi.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Database className="w-4 h-4 text-slate-700" />
              <span>Isolasi Kepemilikan Data</span>
            </div>
            <p className="text-slate-600">
              Aturan Firestore membatasi akses baca/tulis hanya untuk pemilik UID yang sah.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Otonomi Hibrida</span>
            </div>
            <p className="text-slate-600">
              Tidak ada perubahan harga, belanja, atau tindakan eksternal tanpa persetujuan Anda.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
