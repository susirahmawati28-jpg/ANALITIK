import { jsPDF } from 'jspdf';
import type {
  ActionPlanRecord,
  DataAnalysisResult,
  DecisionCase,
  DiagnosisResult,
  EvaluationResult,
  RecommendationRecord,
  RiskAssessment,
} from '../types/decisiondesk';
import { formatDateID, formatPercentID, formatRupiah, getStatusLabelID } from './formatters';

export function exportDecisionPdf(params: {
  decisionCase: DecisionCase;
  analysis: DataAnalysisResult | null;
  diagnosis: DiagnosisResult | null;
  evaluation: EvaluationResult | null;
  riskAssessment: RiskAssessment | null;
  recommendation: RecommendationRecord | null;
  actionPlan: ActionPlanRecord | null;
}) {
  const {
    decisionCase,
    analysis,
    diagnosis,
    evaluation,
    riskAssessment,
    recommendation,
    actionPlan,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const maxLineWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 278) {
      doc.addPage();
      y = 18;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(text, margin, y);
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  const addParagraph = (text: string, boldPrefix?: string) => {
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const full = boldPrefix ? `${boldPrefix}: ${text}` : text;
    const lines = doc.splitTextToSize(full, maxLineWidth) as string[];
    ensureSpace(lines.length * 4.8 + 2);
    doc.setFont('helvetica', 'normal');
    for (const line of lines) {
      doc.text(line, margin, y);
      y += 4.6;
    }
    y += 1.5;
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('DecisionDesk — Laporan Keputusan Bisnis', margin, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Dicetak: ${formatDateID(new Date())} · Status: ${getStatusLabelID(decisionCase.status)}`,
    margin,
    19,
  );
  y = 35;

  // 1. Ringkasan Kasus
  addHeading('1. Konteks & Kasus Keputusan');
  addParagraph(decisionCase.title, 'Judul Kasus');
  addParagraph(decisionCase.businessContext?.businessName || '-', 'Nama Bisnis');
  addParagraph(
    `${decisionCase.businessContext?.industry || '-'} (Skala ${decisionCase.businessContext?.scale || '-'})`,
    'Industri & Skala',
  );
  addParagraph(formatRupiah(decisionCase.businessContext?.budget ?? 0), 'Anggaran Tersedia');
  addParagraph(decisionCase.category, 'Kategori Keputusan');
  addParagraph(decisionCase.problemDescription?.problemSummary || '-', 'Masalah Utama');
  addParagraph(decisionCase.problemDescription?.expectedOutcome || '-', 'Hasil yang Diharapkan');

  // 2. Ringkasan Analitik Data
  if (analysis) {
    addHeading('2. Ringkasan Analitik Data Bisnis');
    addParagraph(formatRupiah(analysis.metrics.totalRevenue), 'Total Pendapatan');
    addParagraph(
      analysis.metrics.totalUnitsSold !== null
        ? `${analysis.metrics.totalUnitsSold.toLocaleString('id-ID')} unit`
        : 'Tidak tersedia',
      'Total Produk Terjual',
    );
    addParagraph(formatRupiah(analysis.metrics.totalCost), 'Total Biaya Terhitung');
    addParagraph(
      analysis.metrics.totalProfit !== null
        ? `${formatRupiah(analysis.metrics.totalProfit)} (Margin ${formatPercentID(analysis.metrics.profitMarginPercent)})`
        : 'Tidak dapat dihitung (komponen biaya belum tersedia)',
      'Laba & Margin',
    );
    if (analysis.limitations.length > 0) {
      addParagraph(analysis.limitations.join(' '), 'Keterbatasan Data');
    }
  }

  // 3. Diagnosis Masalah
  if (diagnosis) {
    addHeading('3. Diagnosis Masalah & Akar Penyebab');
    addParagraph(diagnosis.problemSummary, 'Ringkasan Diagnosis');
    addParagraph(`${diagnosis.confidenceLevel} (${diagnosis.confidenceScore}%)`, 'Tingkat Keyakinan');
    diagnosis.rootCauses.forEach((rc, idx) => {
      addParagraph(`${rc.cause} [${rc.likelihood}] — ${rc.explanation}`, `Akar Masalah ${idx + 1}`);
    });
    if (diagnosis.limitations.length > 0) {
      addParagraph(diagnosis.limitations.join(' '), 'Batasan Analisis');
    }
  }

  // 4. Evaluasi SAW
  if (evaluation && evaluation.rankedAlternatives.length > 0) {
    addHeading('4. Perbandingan Alternatif Strategi (Metode SAW)');
    evaluation.rankedAlternatives.forEach((alt) => {
      addParagraph(
        `Skor Akhir Vi = ${alt.finalScore.toFixed(4)}`,
        `Peringkat #${alt.rank} — ${alt.alternativeTitle}`,
      );
    });
    addParagraph(evaluation.explanation, 'Penjelasan Hasil');
  }

  // 5. Risiko & Skenario
  if (riskAssessment) {
    addHeading('5. Analisis Risiko & Perbandingan Skenario');
    const s = riskAssessment.scenarios;
    addParagraph(
      `Pendapatan ${s.conservative.projectedRevenueChange}, Margin ${s.conservative.projectedMarginImpact}. ${s.conservative.consequences}`,
      'Skenario Konservatif',
    );
    addParagraph(
      `Pendapatan ${s.moderate.projectedRevenueChange}, Margin ${s.moderate.projectedMarginImpact}. ${s.moderate.consequences}`,
      'Skenario Moderat',
    );
    addParagraph(
      `Pendapatan ${s.optimistic.projectedRevenueChange}, Margin ${s.optimistic.projectedMarginImpact}. ${s.optimistic.consequences}`,
      'Skenario Optimistis',
    );
  }

  // 6. Rekomendasi Akhir
  if (recommendation) {
    addHeading('6. Rekomendasi Utama & Persetujuan');
    addParagraph(recommendation.primaryStrategy, 'Strategi Utama');
    addParagraph(recommendation.rationale, 'Alasan Pemilihan');
    addParagraph(recommendation.expectedImpact, 'Dampak yang Diharapkan');
    addParagraph(recommendation.backupAlternative, 'Alternatif Cadangan');
    addParagraph(
      `${getStatusLabelID(recommendation.approvalStatus)}${recommendation.approvalNote ? ` — Catatan: ${recommendation.approvalNote}` : ''}`,
      'Status Persetujuan Pemilik Bisnis',
    );
  }

  // 7. Rencana Aksi
  if (actionPlan && actionPlan.items.length > 0) {
    addHeading('7. Rencana Aksi Implementasi');
    actionPlan.items.forEach((item, idx) => {
      addParagraph(
        `[${item.priority}] ${item.activity} | Jadwal: ${item.timeline} | PJ: ${item.owner} | Indikator: ${item.successIndicator}`,
        `Langkah ${idx + 1}`,
      );
    });
  }

  const safeSlug = decisionCase.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 40);
  doc.save(`Laporan_DecisionDesk_${safeSlug || 'keputusan'}.pdf`);
}
