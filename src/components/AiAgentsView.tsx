import { Bot, CheckCircle2, Clock, Info, ShieldAlert } from 'lucide-react';
import { formatDateTimeID } from '../lib/formatters';
import type { AgentRunRecord } from '../types/decisiondesk';

interface AiAgentsViewProps {
  agentRuns: AgentRunRecord[];
  aiEngineStatus: { aiConfigured: boolean; engine: 'gemini_ai' | 'rule_based' };
}

const AGENT_ARCHITECTURE = [
  {
    name: 'Orchestrator Agent',
    duty: 'Mengoordinasikan 5 agen spesialis, memeriksa kelengkapan bukti, mendeteksi kontradiksi, dan mengonsolidasi rekomendasi.',
  },
  {
    name: 'Problem Diagnosis Agent',
    duty: 'Menganalisis akar penyebab masalah bisnis serta memisahkan fakta terukur dari hipotesis.',
  },
  {
    name: 'Business Data Analyst Agent',
    duty: 'Memvalidasi kualitas dataset CSV/XLSX, menghitung metrik yang didukung data, dan mencatat keterbatasan.',
  },
  {
    name: 'Strategic Alternatives Agent',
    duty: 'Menyusun alternatif strategi yang berbeda secara substansial beserta profil biaya, kompleksitas, dan syarat keberhasilan.',
  },
  {
    name: 'Risk & Scenario Agent',
    duty: 'Mengevaluasi risiko operasional/keuangan dan membandingkan skenario Konservatif, Moderat, serta Optimistis.',
  },
  {
    name: 'Decision Evaluation Agent',
    duty: 'Menjalankan perhitungan matriks SAW (Benefit & Cost, bobot 100%) dan menyusun peringkat alternatif.',
  },
];

export function AiAgentsView({ agentRuns, aiEngineStatus }: AiAgentsViewProps) {
  return (
    <div className="space-y-6">
      {/* Architecture & Hybrid Autonomy Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Arsitektur Agen Spesialis DecisionDesk
              </h2>
              <p className="text-xs text-slate-500">
                Mode eksekusi saat ini:{' '}
                <span className="font-medium text-slate-900">
                  {aiEngineStatus.aiConfigured
                    ? 'Gemini AI (Server-Side Interactions API)'
                    : 'Pemrosesan Berbasis Aturan (Rule-Based)'}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {AGENT_ARCHITECTURE.map((agent) => (
              <div key={agent.name} className="border border-slate-200 rounded-lg p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Bot className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>{agent.name}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{agent.duty}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">Aturan Otonomi Hibrida</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            DecisionDesk dirancang untuk menjaga kendali penuh di tangan pemilik bisnis dan manajer:
          </p>
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="font-semibold text-slate-900 mb-1">Dapat Dijalankan Mandiri oleh Agen:</p>
              <p className="text-slate-600">
                Validasi kualitas data, penghitungan metrik, diagnosis akar masalah, penyusunan alternatif SAW, analisis skenario, dan draf rencana aksi.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
              <p className="font-semibold text-amber-900 mb-1">Wajib Persetujuan Eksplisit Pengguna:</p>
              <p className="text-amber-900/90">
                Mengubah harga jual, membelanjakan anggaran iklan, memesan persediaan stok, menerbitkan kampanye, atau memodifikasi sistem bisnis eksternal.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Execution Logs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Riwayat Eksekusi Terstruktur Agen</h2>
          <p className="text-xs text-slate-500">
            Menampilkan temuan, bukti, asumsi, keterbatasan, dan tingkat keyakinan setiap agen
          </p>
        </div>

        {agentRuns.length === 0 ? (
          <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
            Belum ada log eksekusi agen. Jalankan analisis pada alur Keputusan Baru untuk merekam log Orchestrator dan 5 agen spesialis.
          </div>
        ) : (
          <div className="space-y-4">
            {agentRuns.map((run) => (
              <div key={run.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{run.agentName}</span>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="text-xs text-slate-600">{run.role}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
                      {formatDateTimeID(run.createdAt)} · Durasi {run.durationMs} md · Keyakinan: {run.confidence} ·{' '}
                      {run.executionMode === 'gemini_ai' ? 'Gemini AI' : 'Berbasis Aturan'}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium shrink-0">
                    {run.status === 'completed' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Selesai</span>
                      </>
                    ) : run.status === 'needs_info' ? (
                      <>
                        <Info className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-700">Butuh Data Tambahan</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-slate-500" />
                        <span className="text-slate-700">{run.status}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Temuan</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {run.findings.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Bukti Pendukung</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {run.evidence.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Asumsi</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {run.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Keterbatasan &amp; Langkah Berikutnya</p>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {run.limitations.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                      {run.nextSteps.map((n, i) => (
                        <li key={`n_${i}`} className="text-blue-700">
                          Saran: {n}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
