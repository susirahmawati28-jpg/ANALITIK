import { detectColumnMapping, validateAndAnalyzeDataset } from './analyticsEngine';
import { calculateSaw } from './sawEngine';
import {
  createAgentRunLogs,
  replaceCaseAlternatives,
  saveBusinessProfile,
  saveDecisionCase,
  upsertCaseSingleton,
} from './firestoreService';
import type { DecisionAlternative, EvaluationCriterion } from '../types/decisiondesk';

export const SAMPLE_UMKM_ROWS: Record<string, string | number>[] = [
  { Tanggal: '2026-07-05', 'Nama Produk': 'Kopi Susu Aren 250ml', Kategori: 'Minuman Siap Saji', 'Jumlah Terjual': 420, 'Harga Jual': 22000, Pendapatan: 9240000, 'Biaya Produk': 3780000, 'Biaya Operasional': 1400000, 'Biaya Pemasaran': 450000, Persediaan: 180, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-07-18', 'Nama Produk': 'Biji Kopi Arabika Gayo 250g', Kategori: 'Roastery', 'Jumlah Terjual': 155, 'Harga Jual': 85000, Pendapatan: 13175000, 'Biaya Produk': 6975000, 'Biaya Operasional': 1200000, 'Biaya Pemasaran': 600000, Persediaan: 90, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-07-22', 'Nama Produk': 'Matcha Oat Latte 250ml', Kategori: 'Minuman Non-Kopi', 'Jumlah Terjual': 190, 'Harga Jual': 28000, Pendapatan: 5320000, 'Biaya Produk': 2660000, 'Biaya Operasional': 800000, 'Biaya Pemasaran': 350000, Persediaan: 65, Cabang: 'Jakarta Selatan' },
  { Tanggal: '2026-07-29', 'Nama Produk': 'Croissant Mentega Klasik', Kategori: 'Pastry', 'Jumlah Terjual': 110, 'Harga Jual': 24000, Pendapatan: 2640000, 'Biaya Produk': 1430000, 'Biaya Operasional': 650000, 'Biaya Pemasaran': 250000, Persediaan: 30, Cabang: 'Jakarta Selatan' },
  { Tanggal: '2026-08-06', 'Nama Produk': 'Kopi Susu Aren 250ml', Kategori: 'Minuman Siap Saji', 'Jumlah Terjual': 380, 'Harga Jual': 22000, Pendapatan: 8360000, 'Biaya Produk': 3420000, 'Biaya Operasional': 1450000, 'Biaya Pemasaran': 520000, Persediaan: 140, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-08-14', 'Nama Produk': 'Biji Kopi Arabika Gayo 250g', Kategori: 'Roastery', 'Jumlah Terjual': 140, 'Harga Jual': 85000, Pendapatan: 11900000, 'Biaya Produk': 6300000, 'Biaya Operasional': 1200000, 'Biaya Pemasaran': 700000, Persediaan: 75, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-08-21', 'Nama Produk': 'Matcha Oat Latte 250ml', Kategori: 'Minuman Non-Kopi', 'Jumlah Terjual': 160, 'Harga Jual': 28000, Pendapatan: 4480000, 'Biaya Produk': 2240000, 'Biaya Operasional': 820000, 'Biaya Pemasaran': 400000, Persediaan: 55, Cabang: 'Jakarta Selatan' },
  { Tanggal: '2026-08-27', 'Nama Produk': 'Cold Brew Botol 500ml', Kategori: 'Minuman Siap Saji', 'Jumlah Terjual': 75, 'Harga Jual': 42000, Pendapatan: 3150000, 'Biaya Produk': 1800000, 'Biaya Operasional': 600000, 'Biaya Pemasaran': 450000, Persediaan: 95, Cabang: 'Jakarta Selatan' },
  { Tanggal: '2026-09-05', 'Nama Produk': 'Kopi Susu Aren 250ml', Kategori: 'Minuman Siap Saji', 'Jumlah Terjual': 355, 'Harga Jual': 22000, Pendapatan: 7810000, 'Biaya Produk': 3195000, 'Biaya Operasional': 1500000, 'Biaya Pemasaran': 650000, Persediaan: 160, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-09-12', 'Nama Produk': 'Biji Kopi Arabika Gayo 250g', Kategori: 'Roastery', 'Jumlah Terjual': 132, 'Harga Jual': 85000, Pendapatan: 11220000, 'Biaya Produk': 5940000, 'Biaya Operasional': 1250000, 'Biaya Pemasaran': 780000, Persediaan: 82, Cabang: 'Bandung Dago' },
  { Tanggal: '2026-09-19', 'Nama Produk': 'Paket Hampers Kopi & Gelas', Kategori: 'Merchandise', 'Jumlah Terjual': 28, 'Harga Jual': 165000, Pendapatan: 4620000, 'Biaya Produk': 3220000, 'Biaya Operasional': 700000, 'Biaya Pemasaran': 680000, Persediaan: 48, Cabang: 'Jakarta Selatan' },
  { Tanggal: '2026-09-25', 'Nama Produk': 'Croissant Mentega Klasik', Kategori: 'Pastry', 'Jumlah Terjual': 82, 'Harga Jual': 24000, Pendapatan: 1968000, 'Biaya Produk': 1066000, 'Biaya Operasional': 680000, 'Biaya Pemasaran': 320000, Persediaan: 45, Cabang: 'Jakarta Selatan' },
];

export const SAMPLE_HEADERS = Object.keys(SAMPLE_UMKM_ROWS[0]);

export async function seedSampleDecisionWorkspace(uid: string): Promise<{
  businessProfileId: string;
  caseId: string;
}> {
  const businessProfileId = await saveBusinessProfile(uid, {
    businessName: 'Kopi & Roastery Nusantara (Data Contoh)',
    industry: 'Makanan, Minuman & Roastery',
    scale: 'Kecil',
    productsOrServices: 'Kopi Susu Aren, Biji Kopi Arabika Gayo, Matcha Oat Latte, Pastry, Merchandise',
    targetMarket: 'Pekerja profesional usia 22-40 tahun di Bandung & Jakarta Selatan',
    businessGoals: 'Membalikkan tren penurunan penjualan kuartal III dan menjaga margin laba bersih di atas 25%',
    budget: 25000000,
    constraints: 'Anggaran promosi terbatas Rp 25 juta per kuartal dan kapasitas produksi pastry terbatas di cabang Jakarta Selatan',
  });

  const businessContext = {
    businessName: 'Kopi & Roastery Nusantara (Data Contoh)',
    industry: 'Makanan, Minuman & Roastery',
    scale: 'Kecil' as const,
    productsOrServices: 'Kopi Susu Aren, Biji Kopi Arabika Gayo, Matcha Oat Latte, Pastry, Merchandise',
    targetMarket: 'Pekerja profesional usia 22-40 tahun di Bandung & Jakarta Selatan',
    businessGoals: 'Meningkatkan pendapatan 15% sekaligus menurunkan rasio biaya pemasaran yang membengkak',
    budget: 25000000,
    constraints: 'Anggaran promosi maksimal Rp 25 juta dan stok Cold Brew / Merchandise masih menumpuk',
  };

  const problemDescription = {
    problemSummary:
      'Pendapatan bulanan menurun dari Juli ke September sementara biaya pemasaran meningkat, terutama pada produk Cold Brew Botol dan Paket Hampers yang perputarannya lambat.',
    expectedOutcome: 'Menentukan strategi prioritas kuartal berikutnya dengan risiko arus kas terukur.',
    timeframe: '3 Bulan (Kuartal IV)',
    urgency: 'Tinggi' as const,
  };

  const caseId = await saveDecisionCase(uid, {
    businessProfileId,
    title: 'Pemulihan Penjualan & Optimasi Margin Kuartal IV',
    category: 'Penjualan dan Pertumbuhan Bisnis',
    priority: 'Tinggi',
    impactScore: 86,
    recommendedAction: 'Bundling Kopi Susu Aren + Pastry & efisiensi iklan produk lambat',
    status: 'waiting_approval',
    currentStep: 9,
    businessContext,
    problemDescription,
  });

  const mapping = detectColumnMapping(SAMPLE_HEADERS);
  const { qualitySummary, warnings, validationStatus, analysis } = validateAndAnalyzeDataset(
    SAMPLE_UMKM_ROWS,
    SAMPLE_HEADERS,
    mapping,
  );

  await upsertCaseSingleton('uploaded_files', `${caseId}_file`, uid, caseId, {
    fileName: 'contoh_transaksi_kopi_nusantara_q3.csv',
    fileType: 'sample',
    rowCount: SAMPLE_UMKM_ROWS.length,
    detectedColumns: SAMPLE_HEADERS,
    columnMapping: mapping,
    qualitySummary,
    warnings,
    validationStatus,
    previewRows: SAMPLE_UMKM_ROWS.slice(0, 12),
  });

  await upsertCaseSingleton('data_analysis_results', `${caseId}_analysis`, uid, caseId, analysis);

  await upsertCaseSingleton('diagnosis_results', `${caseId}_diagnosis`, uid, caseId, {
    problemSummary:
      'Data penjualan Juli–September 2026 menunjukkan penurunan volume pada Kopi Susu Aren (-15,5%) dan Arabika Gayo (-14,8%), sementara biaya pemasaran meningkat +57% tanpa menghasilkan konversi proporsional pada SKU lambat (Cold Brew & Hampers).',
    rootCauses: [
      {
        cause: 'Alokasi anggaran pemasaran tidak selaras dengan produk bermargin tinggi',
        likelihood: 'Tinggi',
        explanation:
          'Biaya pemasaran naik dari Rp 1,65 juta (Juli) menjadi Rp 2,43 juta (September), sebagian besar terserap produk dengan volume rendah seperti Paket Hampers dan Cold Brew.',
      },
      {
        cause: 'Penurunan frekuensi pembelian ulang pada produk inti',
        likelihood: 'Sedang',
        explanation:
          'Kopi Susu Aren dan Biji Kopi Arabika Gayo menyumbang mayoritas pendapatan, sehingga penurunan 15% pada dua produk ini langsung menekan total omzet.',
      },
      {
        cause: 'Perputaran stok lambat pada kategori Pastry dan Merchandise di Jakarta Selatan',
        likelihood: 'Sedang',
        explanation:
          'Persediaan Cold Brew dan Hampers relatif tinggi dibanding tingkat penjualan bulanannya.',
      },
    ],
    supportingEvidence: [
      'Pendapatan bulanan turun dari Rp 30.375.000 (Juli) menjadi Rp 25.618.000 (September).',
      'Biji Kopi Arabika Gayo 250g & Kopi Susu Aren menyumbang >70% total pendapatan.',
      'Paket Hampers memiliki margin kotor rendah setelah memperhitungkan biaya operasional dan pemasaran.',
    ],
    facts: [
      'Total 12 catatan transaksi dari 2 cabang (Bandung Dago dan Jakarta Selatan).',
      'Kopi Susu Aren 250ml terjual 1.155 unit (terlaris berdasarkan volume).',
      'Biji Kopi Arabika Gayo 250g menghasilkan pendapatan tertinggi Rp 36.295.000.',
    ],
    hypotheses: [
      'Menggabungkan produk unggulan dengan pastry/cold brew dalam paket sarapan atau kantor dapat mempercepat perputaran stok tanpa diskon besar.',
      'Mengalihkan anggaran iklan dari SKU berkonversi rendah ke retensi pelanggan roastery dapat menaikkan margin bersih.',
    ],
    missingInformation: [
      'Data tingkat retensi pelanggan (pelanggan baru vs berulang).',
      'Rincian biaya iklan per saluran digital (Instagram vs marketplace).',
    ],
    confidenceLevel: 'Tinggi',
    confidenceScore: 84,
    limitations: [
      'Data contoh mencakup 12 agregasi periode mingguan/produk; korelasi kenaikan biaya iklan dan penurunan penjualan belum membuktikan kausalitas tunggal (faktor musiman atau kompetitor belum tercatat).',
    ],
  });

  const criteria: EvaluationCriterion[] = [
    { id: 'c1', name: 'Dampak Pendapatan', type: 'benefit', weight: 30, description: 'Potensi pemulihan omzet kuartal IV' },
    { id: 'c2', name: 'Perbaikan Margin Laba', type: 'benefit', weight: 25, description: 'Kontribusi terhadap laba bersih' },
    { id: 'c3', name: 'Kebutuhan Biaya (Juta Rp)', type: 'cost', weight: 20, description: 'Biaya implementasi langsung (lebih kecil lebih baik)' },
    { id: 'c4', name: 'Kecepatan Eksekusi', type: 'benefit', weight: 15, description: 'Skala kesiapan tim 1-10' },
    { id: 'c5', name: 'Tingkat Risiko (Skala 1-10)', type: 'cost', weight: 10, description: 'Risiko operasional & arus kas (lebih kecil lebih baik)' },
  ];

  await upsertCaseSingleton('evaluation_criteria', `${caseId}_criteria`, uid, caseId, {
    criteria,
    totalWeight: 100,
  });

  const rawAlts: Omit<DecisionAlternative, 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>[] = [
    {
      title: 'Strategi Bundling Produk Inti & Program Langganan Kantor',
      description:
        'Membundel Kopi Susu Aren / Arabika Gayo dengan Croissant atau Cold Brew untuk pembelian berulang kantor serta mengalihkan 60% iklan ke penawaran retensi pelanggan eksisting.',
      pros: ['Menjaga margin kotor produk inti', 'Mempercepat perputaran stok Cold Brew & Pastry', 'Biaya implementasi hemat (Rp 8 juta)'],
      cons: ['Membutuhkan koordinasi pengemasan paket antar cabang'],
      resourceNeeds: 'Rp 8.000.000 untuk desain paket, insentif kasir, dan kampanye pelanggan eksisting',
      complexity: 'Rendah',
      risks: 'Ketidakcocokan isi paket jika preferensi cabang Bandung dan Jakarta berbeda.',
      successConditions: 'Harga bundling tetap memberikan margin minimal 32% setelah potongan.',
      criteriaScores: { c1: 8.8, c2: 8.6, c3: 8, c4: 9, c5: 3 },
    },
    {
      title: 'Pemangkasan Biaya Iklan SKU Lambat & Penyesuaian Harga Arabika',
      description:
        'Menghentikan iklan berbayar untuk Paket Hampers & Cold Brew, menaikkan harga Biji Kopi Arabika Gayo 5% dengan kemasan baru, dan memfokuskan cabang Jakarta pada minuman kopi.',
      pros: ['Penghematan kas langsung', 'Peningkatan margin pada produk Roastery'],
      cons: ['Risiko sensitivitas harga pelanggan roastery', 'Potensi pertumbuhan volume baru terbatas'],
      resourceNeeds: 'Rp 5.000.000 untuk pembaruan label & materi komunikasi nilai',
      complexity: 'Sedang',
      risks: 'Pelanggan setia beralih ke kompetitor jika kenaikan harga tidak disertai nilai tambah.',
      successConditions: 'Uji coba harga dilakukan di 1 saluran terlebih dahulu selama 14 hari.',
      criteriaScores: { c1: 6.5, c2: 9.2, c3: 5, c4: 7.5, c5: 5 },
    },
    {
      title: 'Kampanye Iklan Digital Agresif & Diskon 20% Semua Menu',
      description:
        'Menggunakan seluruh sisa anggaran pemasaran Rp 22 juta untuk iklan berbayar guna mengejar transaksi baru melalui promo diskon 20% di aplikasi pesan-antar.',
      pros: ['Potensi lonjakan jumlah pesanan dalam waktu singkat'],
      cons: ['Menekan margin laba secara tajam', 'Risiko ketergantungan promo dan arus kas ketat'],
      resourceNeeds: 'Rp 22.000.000 anggaran iklan & subsidi diskon',
      complexity: 'Tinggi',
      risks: 'Kerugian bersih apabila pelanggan hanya membeli saat diskon berlangsung.',
      successConditions: 'Tingkat pembelian ulang tanpa promo di bulan kedua harus mencapai > 35%.',
      criteriaScores: { c1: 9.1, c2: 4.5, c3: 22, c4: 6, c5: 8 },
    },
  ];

  const savedAlts = await replaceCaseAlternatives(uid, caseId, rawAlts);
  const sawResult = calculateSaw(savedAlts, criteria);
  await upsertCaseSingleton('evaluation_results', `${caseId}_eval`, uid, caseId, sawResult);

  await upsertCaseSingleton('risk_assessments', `${caseId}_risk`, uid, caseId, {
    riskItems: [
      {
        title: 'Margin Tertekan oleh Subsidi Diskon',
        category: 'Keuangan',
        probability: 'Tinggi',
        impact: 'Tinggi',
        mitigation: 'Hindari diskon menyeluruh; gunakan paket nilai tambah (kopi + pastry) dengan margin terkontrol.',
      },
      {
        title: 'Kekosongan Bahan Baku Biji Kopi Gayo',
        category: 'Persediaan',
        probability: 'Sedang',
        impact: 'Tinggi',
        mitigation: 'Kunci stok pengaman 3 minggu bersama pemasok sebelum promosi langganan kantor dimulai.',
      },
    ],
    scenarios: {
      conservative: {
        name: 'Konservatif',
        assumptions: ['Pertumbuhan transaksi +6%', 'Fokus hanya pada pelanggan eksisting', 'Anggaran terpakai Rp 6 juta'],
        projectedRevenueChange: '+6% s.d. +9%',
        projectedMarginImpact: '+1,5 poin persentase',
        consequences: 'Arus kas tetap aman dan stok lambat berkurang bertahap dalam 8 minggu.',
        recommendedGuardrail: 'Evaluasi margin mingguan di kedua cabang.',
      },
      moderate: {
        name: 'Moderat',
        assumptions: ['Bundling diadopsi 15% pembeli minuman', '5 klien kantor berlangganan mingguan', 'Anggaran Rp 8 juta'],
        projectedRevenueChange: '+14% s.d. +19%',
        projectedMarginImpact: '+3,2 poin persentase',
        consequences: 'Pendapatan kembali ke level puncak Juli dengan profitabilitas lebih sehat.',
        recommendedGuardrail: 'Pantau kapasitas produksi pastry Jakarta Selatan setiap pekan.',
      },
      optimistic: {
        name: 'Optimistis',
        assumptions: ['Adopsi paket >25% dan 12 klien kantor aktif', 'Perputaran Cold Brew naik 2x lipat'],
        projectedRevenueChange: '+26% s.d. +32%',
        projectedMarginImpact: '+4,5 poin persentase',
        consequences: 'Membutuhkan tambahan jam lembur barista dan pengadaan kemasan lebih awal.',
        recommendedGuardrail: 'Siapkan pemasok cadangan dan batas kuota pesanan harian.',
      },
    },
  });

  const winner = sawResult.rankedAlternatives[0];
  await upsertCaseSingleton('recommendations', `${caseId}_rec`, uid, caseId, {
    primaryStrategy: winner?.alternativeTitle || rawAlts[0].title,
    rationale:
      'Strategi Bundling Produk Inti & Program Langganan Kantor memperoleh skor SAW tertinggi karena memadukan biaya implementasi rendah (Rp 8 juta), risiko terendah, serta kemampuan langsung mengangkat perputaran produk lambat tanpa mengorbankan margin produk inti.',
    supportingEvidence: [
      'Kopi Susu Aren & Arabika Gayo merupakan penyumbang >70% pendapatan aktual.',
      'Skor SAW tertinggi dengan keseimbangan kriteria Benefit (55%) dan Cost (30%).',
      'Sesuai dengan batas anggaran Rp 25 juta (hanya menggunakan 32% anggaran).',
    ],
    decisionScore: winner?.finalScore ?? 0.86,
    assumptions: [
      'Pelanggan eksisting di Bandung & Jakarta merespons positif penawaran paket hemat kopi + pastry.',
      'Kapasitas produksi pastry di Jakarta Selatan mampu memenuhi tambahan permintaan.',
    ],
    risks: [
      'Jika harga paket ditetapkan terlalu rendah, margin per transaksi dapat menurun.',
    ],
    expectedImpact: 'Proyeksi pemulihan pendapatan +14% s.d. +19% dalam skenario moderat dan perbaikan margin +3,2 poin persentase.',
    backupAlternative: rawAlts[1].title,
    successConditions: [
      'Penetapan harga paket tetap menjaga margin kotor >= 32%.',
      'Persetujuan pemilik usaha sebelum penyesuaian harga menu di sistem kasir.',
    ],
    approvalStatus: 'pending',
    approvalNote: '',
  });

  await upsertCaseSingleton('action_plans', `${caseId}_plan`, uid, caseId, {
    items: [
      {
        id: 'act_1',
        priority: 'Tinggi',
        activity: 'Menetapkan 2 paket bundling (Pagi Hemat: Kopi Susu + Croissant; Paket Kantor: 4 Cold Brew / 2 Arabika)',
        timeline: 'Minggu 1',
        resources: 'Data HPP & tim kasir',
        owner: 'Pemilik Bisnis & Kepala Cabang',
        successIndicator: 'Menu paket aktif dengan margin kotor terverifikasi >= 32%',
        completed: false,
      },
      {
        id: 'act_2',
        priority: 'Tinggi',
        activity: 'Menghentikan iklan berbayar untuk Paket Hampers dan mengalihkan Rp 8 juta ke penawaran langganan kantor lokal',
        timeline: 'Minggu 2 - 4',
        resources: 'Anggaran pemasaran Rp 8.000.000',
        owner: 'Koordinator Pemasaran',
        successIndicator: 'Minimal 5 pesanan langganan kantor aktif dalam 3 minggu',
        completed: false,
      },
      {
        id: 'act_3',
        priority: 'Sedang',
        activity: 'Tinjauan kinerja mingguan omzet, stok Cold Brew, dan margin bersih antar cabang',
        timeline: 'Setiap Jumat (Minggu 1 - 12)',
        resources: 'Ekspor POS mingguan ke DecisionDesk',
        owner: 'Pemilik Bisnis',
        successIndicator: 'Tren penjualan kembali tumbuh positif dan stok lambat berkurang >= 40%',
        completed: false,
      },
    ],
  });

  await createAgentRunLogs(uid, caseId, [
    {
      agentName: 'Orchestrator Agent',
      role: 'Koordinator alur keputusan & validasi bukti',
      status: 'completed',
      findings: ['Berhasil mengoordinasikan 5 agen spesialis pada data contoh Kopi & Roastery Nusantara.'],
      evidence: ['12 baris transaksi tervalidasi dengan kelengkapan data 100%.'],
      assumptions: ['Eksekusi perubahan menu dan alokasi anggaran tetap menunggu persetujuan pemilik bisnis.'],
      limitations: ['Data merupakan ilustrasi contoh untuk simulasi DecisionDesk.'],
      confidence: 'Tinggi (84%)',
      nextSteps: ['Tinjau rekomendasi akhir dan klik Setujui / Revisi'],
      executionMode: 'rule_based',
      durationMs: 42,
    },
  ]);

  return { businessProfileId, caseId };
}
