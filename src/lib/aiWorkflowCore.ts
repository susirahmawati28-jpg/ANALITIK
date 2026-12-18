export interface GeminiInteractionsClient {
  interactions: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    create: (params: any) => Promise<unknown>;
  };
}

export class ApiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
  }
}

export function isGeminiKeyConfigured(apiKey?: string | null): boolean {
  const key = apiKey?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function extractInteractionText(interaction: unknown): string | undefined {
  if (!interaction || typeof interaction !== 'object') return undefined;
  const obj = interaction as {
    output_text?: unknown;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  if (Array.isArray(obj.steps)) {
    const chunks: string[] = [];
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === 'text' && typeof item.text === 'string') {
            chunks.push(item.text);
          }
        }
      }
    }
    const joined = chunks.join('').trim();
    if (joined) return joined;
  }
  return undefined;
}

export function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = stripCodeFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export function formatGeminiApiError(error: unknown): { status: number; message: string } {
  if (error instanceof ApiHttpError) {
    return { status: error.status, message: error.message };
  }
  const rawMessage = error instanceof Error ? error.message : String(error || 'Kesalahan tidak diketahui.');
  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const numericStatus =
    (error && typeof error === 'object' && 'status' in error && typeof (error as { status: unknown }).status === 'number'
      ? (error as { status: number }).status
      : null) || (statusMatch ? Number(statusMatch[1]) : 500);

  if (numericStatus === 401 || numericStatus === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 502,
      message:
        'Kunci Gemini API tidak valid atau tidak memiliki izin akses. Periksa konfigurasi secret GEMINI_API_KEY pada server atau Cloudflare Worker.',
    };
  }
  if (numericStatus === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Kuota permintaan Gemini API telah mencapai batas. Silakan tunggu beberapa saat atau tingkatkan paket API key Anda.',
    };
  }
  if (numericStatus === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'Model Gemini AI yang dikonfigurasi tidak ditemukan atau tidak tersedia untuk kunci API ini.',
    };
  }
  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 500,
    message: rawMessage,
  };
}

export interface WorkflowPayload {
  caseTitle: string;
  category: string;
  businessContext: Record<string, unknown>;
  problemDescription: Record<string, unknown>;
  dataSummary: Record<string, unknown> | null;
}

export function buildRuleBasedWorkflow(payload: WorkflowPayload) {
  const start = Date.now();
  const businessName = String(payload.businessContext?.businessName || 'Usaha Anda');
  const budget = Number(payload.businessContext?.budget || 0);
  const constraints = String(payload.businessContext?.constraints || 'Keterbatasan anggaran dan sumber daya');
  const problemSummary = String(
    payload.problemDescription?.problemSummary || 'Penurunan kinerja atau perlunya optimasi keputusan bisnis',
  );
  const expectedOutcome = String(
    payload.problemDescription?.expectedOutcome || 'Pertumbuhan pendapatan dan efisiensi operasional',
  );

  const hasData = Boolean(payload.dataSummary && (payload.dataSummary as { metrics?: unknown }).metrics);
  const metrics = (payload.dataSummary as { metrics?: Record<string, unknown> } | null)?.metrics ?? null;
  const limitationsFromData = (payload.dataSummary as { limitations?: string[] } | null)?.limitations ?? [
    'Dataset penjualan atau biaya belum diunggah secara lengkap.',
  ];

  const totalRev = metrics?.totalRevenue ? Number(metrics.totalRevenue) : null;
  const totalProfit = metrics?.totalProfit ? Number(metrics.totalProfit) : null;
  const marginPct = metrics?.profitMarginPercent ? Number(metrics.profitMarginPercent) : null;

  const evidenceList: string[] = [];
  if (totalRev !== null) evidenceList.push(`Total pendapatan tercatat pada dataset sebesar Rp ${totalRev.toLocaleString('id-ID')}.`);
  if (totalProfit !== null && marginPct !== null) {
    evidenceList.push(`Laba tercatat Rp ${totalProfit.toLocaleString('id-ID')} dengan margin ${marginPct}%.`);
  }
  if (evidenceList.length === 0) {
    evidenceList.push('Analisis bersumber dari konteks bisnis dan deskripsi masalah pengguna (dataset kuantitatif belum tersedia).');
  }

  const criteria = [
    { id: 'c1', name: 'Dampak Pendapatan', type: 'benefit', weight: 30, description: 'Potensi peningkatan omzet dalam 3-6 bulan' },
    { id: 'c2', name: 'Profitabilitas & Margin', type: 'benefit', weight: 25, description: 'Kontribusi terhadap perbaikan laba bersih' },
    { id: 'c3', name: 'Kebutuhan Biaya (Cost)', type: 'cost', weight: 20, description: 'Estimasi biaya implementasi dalam jutaan Rupiah (lebih kecil lebih baik)' },
    { id: 'c4', name: 'Kemudahan Eksekusi', type: 'benefit', weight: 15, description: 'Kesiapan tim dan kecepatan implementasi (skala 1-10)' },
    { id: 'c5', name: 'Tingkat Risiko (Cost)', type: 'cost', weight: 10, description: 'Potensi hambatan operasional & finansial (skala 1-10, lebih kecil lebih baik)' },
  ];

  const alternatives = [
    {
      title: 'Optimasi Bundling Produk & Retensi Pelanggan Eksisting',
      description: `Menggabungkan produk unggulan ${businessName} dengan produk berkinerja rendah dalam paket bernilai tambah serta program pembelian berulang bagi pelanggan lama.`,
      pros: ['Biaya akuisisi pelanggan jauh lebih rendah', 'Mempercepat perputaran stok produk lambat', 'Implementasi cepat dalam 2-4 minggu'],
      cons: ['Dampak ekspansi pasar baru terbatas', 'Memerlukan penyesuaian sistem kasir/pencatatan paket'],
      resourceNeeds: budget > 0 ? `Estimasi alokasi 25-35% dari anggaran (sekitar Rp ${Math.round(budget * 0.3).toLocaleString('id-ID')})` : 'Tim penjualan & materi promosi internal',
      complexity: 'Rendah',
      risks: 'Kanibalisasi margin apabila diskon paket diberikan terlalu besar tanpa batas minimal pembelian.',
      successConditions: 'Harga paket tetap menjaga margin kotor di atas ambang minimal dan disertai pelacakan konversi mingguan.',
      criteriaScores: { c1: 8, c2: 8.5, c3: 15, c4: 9, c5: 3 },
    },
    {
      title: 'Penyesuaian Harga Berbasis Nilai & Efisiensi Biaya Produk',
      description: 'Meninjau ulang struktur harga pada SKU bermargin rendah, melakukan negosiasi pemasok, dan mengarahkan promosi hanya ke SKU paling menguntungkan.',
      pros: ['Langsung memperbaiki margin laba tanpa perlu lonjakan volume besar', 'Mengurangi pemborosan biaya operasional dan stok lambat'],
      cons: ['Pelanggan sensitif harga dapat beralih jika komunikasi nilai tidak tepat', 'Butuh data HPP yang akurat'],
      resourceNeeds: 'Audit harga & biaya produk selama 1-2 minggu dengan anggaran operasional minimal',
      complexity: 'Sedang',
      risks: 'Penurunan volume penjualan jangka pendek pada segmen sensitif harga.',
      successConditions: 'Tersedia rincian HPP per SKU dan uji coba harga dilakukan bertahap pada segmen tertentu.',
      criteriaScores: { c1: 7, c2: 9, c3: 10, c4: 7, c5: 5 },
    },
    {
      title: 'Ekspansi Saluran Pemasaran Digital Terukur',
      description: 'Menjalankan kampanye digital terarah (iklan lokal, kemitraan konten, dan katalog online) dengan target ROI yang dikontrol ketat setiap minggu.',
      pros: ['Menjangkau segmen pelanggan baru secara terukur', 'Membangun kesadaran merek jangka menengah'],
      cons: ['Membutuhkan anggaran kas di muka', 'Risiko biaya iklan membengkak jika konversi belum teruji'],
      resourceNeeds: budget > 0 ? `Alokasi 50-70% dari anggaran (sekitar Rp ${Math.round(budget * 0.6).toLocaleString('id-ID')})` : 'Anggaran iklan digital & pengelola konten',
      complexity: 'Tinggi',
      risks: 'Biaya akuisisi pelanggan melebihi margin kontribusi produk apabila penawaran belum optimal.',
      successConditions: 'Penetapan batas biaya per konversi (CAC) dan evaluasi mingguan sebelum menambah anggaran.',
      criteriaScores: { c1: 9, c2: 6.5, c3: 35, c4: 5.5, c5: 7 },
    },
  ];

  const diagnosis = {
    problemSummary: `Berdasarkan konteks ${businessName}, fokus masalah adalah: ${problemSummary}. Target yang diharapkan: ${expectedOutcome}.`,
    rootCauses: [
      {
        cause: 'Ketidakseimbangan kontribusi produk & efektivitas penawaran nilai',
        likelihood: 'Tinggi',
        explanation: 'Sebagian besar pendapatan sering terkonsentrasi pada sedikit produk, sementara produk lain menyerap modal kerja tanpa perputaran optimal.',
      },
      {
        cause: 'Keterbatasan visibilitas struktur biaya dan margin per lini produk',
        likelihood: 'Sedang',
        explanation: 'Tanpa pemantauan HPP dan biaya pemasaran yang terpisah, keputusan diskon atau promosi berisiko menekan laba bersih.',
      },
      {
        cause: 'Kendala eksekusi sumber daya terhadap target pasar',
        likelihood: 'Sedang',
        explanation: `Kendala bisnis yang tercatat (${constraints}) membatasi kapasitas ekspansi agresif sekaligus menuntut prioritas alokasi anggaran.`,
      },
    ],
    supportingEvidence: evidenceList,
    facts: [
      `Skala usaha berada pada kategori ${String(payload.businessContext?.scale || 'UMKM')} di industri ${String(payload.businessContext?.industry || 'Umum')}.`,
      ...evidenceList,
    ],
    hypotheses: [
      'Mengoptimalkan penawaran pada produk inti dan pelanggan eksisting dapat meningkatkan pendapatan lebih cepat dibanding ekspansi berbiaya tinggi.',
      'Perbaikan pencatatan biaya per produk akan meningkatkan akurasi penetapan harga dan margin.',
    ],
    missingInformation: hasData
      ? ['Data konversi pelanggan per saluran pemasaran', 'Data retensi atau pembelian berulang pelanggan']
      : ['Dataset penjualan historis (CSV/XLSX)', 'Rincian biaya produk (HPP) dan biaya operasional per periode'],
    confidenceLevel: hasData ? 'Sedang' : 'Rendah',
    confidenceScore: hasData ? 72 : 48,
    limitations: [
      'Pemrosesan dijalankan dalam mode Berbasis Aturan (Rule-Based) karena kunci penyedia AI generatif belum dikonfigurasi.',
      'Hubungan antara faktor penyebab dan penurunan kinerja bersifat indikatif (korelasi), bukan pembuktian kausalitas absolut.',
      ...limitationsFromData,
    ],
  };

  const riskAssessment = {
    riskItems: [
      {
        title: 'Tekanan Arus Kas & Pembengkakan Biaya Promosi',
        category: 'Keuangan',
        probability: 'Sedang',
        impact: 'Tinggi',
        mitigation: 'Tetapkan batas anggaran bertahap mingguan dan hentikan kampanye yang rasio biayanya melewati ambang batas.',
      },
      {
        title: 'Penurunan Margin Akibat Diskon Berlebihan',
        category: 'Harga & Profitabilitas',
        probability: 'Tinggi',
        impact: 'Tinggi',
        mitigation: 'Gunakan skema bundling nilai tambah alih-alih potongan harga langsung pada produk margin tipis.',
      },
      {
        title: 'Kesiapan Operasional & Ketidakseimbangan Stok',
        category: 'Operasional',
        probability: 'Sedang',
        impact: 'Sedang',
        mitigation: 'Lakukan proyeksi stok mingguan untuk produk unggulan sebelum menjalankan promosi.',
      },
    ],
    scenarios: {
      conservative: {
        name: 'Konservatif',
        assumptions: ['Perbaikan konversi terbatas +5% hingga +8%', 'Tidak ada penambahan anggaran pemasaran besar', 'Kondisi daya beli pasar stagnan'],
        projectedRevenueChange: '+5% s.d. +8%',
        projectedMarginImpact: 'Stabil hingga +1,5 poin persentase',
        consequences: 'Pertumbuhan bertahap dengan risiko arus kas sangat rendah; cocok jika likuiditas usaha terbatas.',
        recommendedGuardrail: 'Fokus pada efisiensi biaya dan penjualan berulang pelanggan lama.',
      },
      moderate: {
        name: 'Moderat',
        assumptions: ['Bundling produk dan penyesuaian harga berjalan konsisten', 'Kenaikan volume transaksi +12% s.d. +18%', 'Biaya promosi terkontrol'],
        projectedRevenueChange: '+12% s.d. +18%',
        projectedMarginImpact: '+2,0 s.d. +3,5 poin persentase',
        consequences: 'Keseimbangan terbaik antara peningkatan pendapatan, perbaikan margin, dan beban operasional tim.',
        recommendedGuardrail: 'Evaluasi metrik mingguan setiap Jumat untuk memastikan biaya akuisisi tetap sehat.',
      },
      optimistic: {
        name: 'Optimistis',
        assumptions: ['Adopsi paket produk & kampanye digital melampaui target', 'Kenaikan volume +25% s.d. +35%', 'Pasokan bahan baku & stok lancar'],
        projectedRevenueChange: '+25% s.d. +35%',
        projectedMarginImpact: '+4,0 poin persentase (jika skala ekonomi tercapai)',
        consequences: 'Pertumbuhan cepat namun menuntut kesiapan stok pengaman dan kapasitas layanan pelanggan ekstra.',
        recommendedGuardrail: 'Siapkan pemasok cadangan agar tidak terjadi kekosongan stok saat permintaan melonjak.',
      },
    },
  };

  const actionPlanItems = [
    {
      id: 'act_1',
      priority: 'Tinggi',
      activity: 'Audit produk unggulan, margin kotor, dan stok tersedia untuk menyusun 2-3 paket bundling bernilai tambah',
      timeline: 'Minggu 1',
      resources: 'Data penjualan & HPP internal',
      owner: 'Pemilik Usaha / Penanggung Jawab Operasional',
      successIndicator: 'Tersedia daftar minimal 2 paket penawaran dengan margin kotor terjaga',
      completed: false,
    },
    {
      id: 'act_2',
      priority: 'Tinggi',
      activity: 'Uji coba penawaran kepada pelanggan eksisting melalui saluran komunikasi langsung (WhatsApp/CRM/kasir)',
      timeline: 'Minggu 2 - 3',
      resources: 'Materi promosi ringan & database pelanggan',
      owner: 'Tim Penjualan / Pemasaran',
      successIndicator: 'Tingkat konversi paket minimal 10% dari pelanggan yang dihubungi',
      completed: false,
    },
    {
      id: 'act_3',
      priority: 'Sedang',
      activity: 'Evaluasi mingguan pendapatan, margin aktual, dan respons pelanggan sebelum memperluas anggaran kampanye',
      timeline: 'Minggu 4',
      resources: 'Rekap transaksi mingguan',
      owner: 'Pemilik Usaha / Keuangan',
      successIndicator: 'Laporan evaluasi mingguan & keputusan penyesuaian strategi terdokumentasi',
      completed: false,
    },
  ];

  const elapsed = Math.max(12, Date.now() - start);
  const agentRuns = [
    {
      agentName: 'Orchestrator Agent',
      role: 'Koordinator alur keputusan, validasi kelengkapan bukti, dan konsistensi antar agen',
      status: hasData ? ('completed' as const) : ('needs_info' as const),
      findings: [
        `Mengorkestrasi 5 agen spesialis untuk kasus "${payload.caseTitle}" (${payload.category}).`,
        hasData
          ? 'Data kuantitatif dan konteks masalah berhasil diselaraskan ke matriks keputusan.'
          : 'Konteks bisnis tersedia, namun dataset kuantitatif masih dibutuhkan untuk akurasi maksimal.',
      ],
      evidence: evidenceList,
      assumptions: ['Keputusan eksternal seperti perubahan harga atau belanja iklan wajib disetujui pemilik bisnis terlebih dahulu.'],
      limitations: limitationsFromData,
      confidence: hasData ? 'Sedang (74%)' : 'Rendah (50%)',
      nextSteps: ['Tinjau diagnosis akar penyebab', 'Sesuaikan bobot kriteria SAW sesuai prioritas bisnis Anda'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
    {
      agentName: 'Problem Diagnosis Agent',
      role: 'Menganalisis akar penyebab masalah bisnis dan memisahkan fakta dari hipotesis',
      status: 'completed' as const,
      findings: diagnosis.rootCauses.map((r) => `${r.cause} (Kemungkinan: ${r.likelihood})`),
      evidence: diagnosis.facts,
      assumptions: diagnosis.hypotheses,
      limitations: diagnosis.limitations,
      confidence: `${diagnosis.confidenceLevel} (${diagnosis.confidenceScore}%)`,
      nextSteps: ['Lengkapi informasi yang masih dibutuhkan jika tersedia'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
    {
      agentName: 'Business Data Analyst Agent',
      role: 'Memvalidasi kualitas dataset, metrik terhitung, dan keterbatasan data',
      status: hasData ? ('completed' as const) : ('needs_info' as const),
      findings: hasData
        ? [
            `Pendapatan terukur: ${totalRev !== null ? `Rp ${totalRev.toLocaleString('id-ID')}` : 'Tidak tersedia'}`,
            `Margin laba: ${marginPct !== null ? `${marginPct}%` : 'Tidak dapat dihitung karena data biaya tidak lengkap'}`,
          ]
        : ['Belum ada dataset CSV/XLSX yang divalidasi pada kasus keputusan ini.'],
      evidence: evidenceList,
      assumptions: ['Hanya kolom yang dipetakan dan divalidasi yang digunakan dalam perhitungan metrik.'],
      limitations: limitationsFromData,
      confidence: hasData ? 'Tinggi (85%)' : 'Rendah (30%)',
      nextSteps: ['Unggah atau perbarui data transaksi CSV/XLSX untuk analisis lanjutan'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
    {
      agentName: 'Strategic Alternatives Agent',
      role: 'Menyusun alternatif strategi yang berbeda secara substansial beserta profil sumber daya',
      status: 'completed' as const,
      findings: alternatives.map((a) => `${a.title} (Kompleksitas: ${a.complexity})`),
      evidence: [`Diselaraskan dengan batas anggaran Rp ${budget.toLocaleString('id-ID')} dan kendala: ${constraints}.`],
      assumptions: ['Skor awal kriteria SAW bersifat estimasi awal dan dapat disesuaikan oleh pemilik bisnis.'],
      limitations: ['Efektivitas aktual di pasar bergantung pada kualitas eksekusi tim di lapangan.'],
      confidence: 'Sedang (72%)',
      nextSteps: ['Tinjau kelebihan, kekurangan, dan skor tiap alternatif'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
    {
      agentName: 'Risk & Scenario Agent',
      role: 'Mengevaluasi risiko utama dan membandingkan skenario Konservatif, Moderat, Optimistis',
      status: 'completed' as const,
      findings: riskAssessment.riskItems.map((r) => `${r.title} (${r.category} · Dampak ${r.impact})`),
      evidence: ['Mengukur sensitivitas arus kas terhadap kendala usaha yang dilaporkan.'],
      assumptions: ['Proyeksi skenario menggunakan asumsi elastisitas pasar menengah.'],
      limitations: ['Faktor eksternal mendadak (perubahan harga bahan baku/kompetitor) berada di luar model historis.'],
      confidence: 'Sedang (70%)',
      nextSteps: ['Tetapkan pagar pengaman (guardrail) anggaran sebelum eksekusi'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
    {
      agentName: 'Decision Evaluation Agent',
      role: 'Menyiapkan kriteria Benefit/Cost SAW dan memandu penetapan rekomendasi akhir',
      status: 'completed' as const,
      findings: ['5 kriteria SAW (total bobot 100%) telah disiapkan untuk mengevaluasi seluruh alternatif.'],
      evidence: ['Menggunakan rumus normalisasi SAW standar (rij = xij/max untuk Benefit, rij = min/xij untuk Cost).'],
      assumptions: ['Bobot kriteria awal mencerminkan keseimbangan pertumbuhan dan efisiensi biaya UMKM.'],
      limitations: ['Perubahan bobot prioritas oleh pengguna akan langsung mengubah peringkat akhir SAW.'],
      confidence: 'Tinggi (88%)',
      nextSteps: ['Validasi perhitungan SAW dan lakukan persetujuan rekomendasi akhir'],
      executionMode: 'rule_based' as const,
      durationMs: elapsed,
    },
  ];

  return {
    executionMode: 'rule_based' as const,
    diagnosis,
    criteria,
    alternatives,
    riskAssessment,
    actionPlanItems,
    agentRuns,
  };
}

function normalizeScenario(raw: unknown, fallbackName: 'Konservatif' | 'Moderat' | 'Optimistis') {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    name: fallbackName,
    assumptions: Array.isArray(obj.assumptions) ? obj.assumptions.slice(0, 15).map(String) : [],
    projectedRevenueChange: String(obj.projectedRevenueChange || 'Sesuai baseline kondisi pasar').slice(0, 300),
    projectedMarginImpact: String(obj.projectedMarginImpact || 'Tergantung efisiensi biaya').slice(0, 300),
    consequences: String(obj.consequences || '-').slice(0, 1000),
    recommendedGuardrail: String(obj.recommendedGuardrail || 'Pantau arus kas dan margin setiap minggu.').slice(0, 1000),
  };
}

function normalizeRiskAssessment(rawRisk: unknown) {
  const obj = rawRisk && typeof rawRisk === 'object' ? (rawRisk as Record<string, unknown>) : {};
  const rawItems = Array.isArray(obj.riskItems) ? obj.riskItems.slice(0, 25) : [];
  const rawScenarios = obj.scenarios && typeof obj.scenarios === 'object' ? (obj.scenarios as Record<string, unknown>) : {};

  return {
    riskItems: rawItems.map((item) => {
      const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      return {
        title: String(r.title || 'Risiko Operasional').slice(0, 200),
        category: String(r.category || 'Operasional').slice(0, 100),
        probability: r.probability === 'Tinggi' || r.probability === 'Rendah' ? r.probability : 'Sedang',
        impact: r.impact === 'Tinggi' || r.impact === 'Rendah' ? r.impact : 'Sedang',
        mitigation: String(r.mitigation || 'Terapkan kontrol bertahap dan evaluasi mingguan.').slice(0, 1000),
      };
    }),
    scenarios: {
      conservative: normalizeScenario(rawScenarios.conservative, 'Konservatif'),
      moderate: normalizeScenario(rawScenarios.moderate, 'Moderat'),
      optimistic: normalizeScenario(rawScenarios.optimistic, 'Optimistis'),
    },
  };
}

const WORKFLOW_SYSTEM_INSTRUCTION = `Anda adalah Orchestrator Agent DecisionDesk yang mengoordinasikan 5 agen spesialis (Problem Diagnosis Agent, Business Data Analyst Agent, Strategic Alternatives Agent, Risk & Scenario Agent, Decision Evaluation Agent).
WAJIB menggunakan Bahasa Indonesia yang profesional, jelas, dan mudah dipahami pemilik UMKM/manajer bisnis di Indonesia.
ATURAN KETAT:
1. Jangan pernah mengarang metrik atau temuan yang tidak ada dalam data yang diberikan.
2. Jangan menyebut korelasi sebagai kausalitas yang sudah terbukti.
3. Jelaskan secara jujur keterbatasan data dan informasi yang masih dibutuhkan.
4. Hasilkan 3 alternatif strategi yang benar-benar berbeda pendekatannya (misal: optimasi produk/harga vs efisiensi biaya/stok vs strategi pemasaran terukur).
5. Berikan 5 kriteria evaluasi SAW dengan total bobot TEPAT 100 (benefit atau cost) dan isi criteriaScores (angka positif > 0 untuk semua alternatif dan semua kriteria id: c1, c2, c3, c4, c5). Untuk kriteria cost, gunakan skala numerik positif (misal estimasi biaya dalam jutaan Rp atau skor risiko 1-10) di mana nilai lebih kecil lebih baik.`;

const WORKFLOW_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    diagnosis: {
      type: 'object',
      properties: {
        problemSummary: { type: 'string' },
        rootCauses: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              cause: { type: 'string' },
              likelihood: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
              explanation: { type: 'string' },
            },
            required: ['cause', 'likelihood', 'explanation'],
          },
        },
        supportingEvidence: { type: 'array', items: { type: 'string' } },
        facts: { type: 'array', items: { type: 'string' } },
        hypotheses: { type: 'array', items: { type: 'string' } },
        missingInformation: { type: 'array', items: { type: 'string' } },
        confidenceLevel: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
        confidenceScore: { type: 'number' },
        limitations: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'problemSummary',
        'rootCauses',
        'supportingEvidence',
        'facts',
        'hypotheses',
        'missingInformation',
        'confidenceLevel',
        'confidenceScore',
        'limitations',
      ],
    },
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: { type: 'string', enum: ['benefit', 'cost'] },
          weight: { type: 'number' },
          description: { type: 'string' },
        },
        required: ['id', 'name', 'type', 'weight', 'description'],
      },
    },
    alternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          pros: { type: 'array', items: { type: 'string' } },
          cons: { type: 'array', items: { type: 'string' } },
          resourceNeeds: { type: 'string' },
          complexity: { type: 'string', enum: ['Rendah', 'Sedang', 'Tinggi'] },
          risks: { type: 'string' },
          successConditions: { type: 'string' },
          c1Score: { type: 'number' },
          c2Score: { type: 'number' },
          c3Score: { type: 'number' },
          c4Score: { type: 'number' },
          c5Score: { type: 'number' },
        },
        required: [
          'title',
          'description',
          'pros',
          'cons',
          'resourceNeeds',
          'complexity',
          'risks',
          'successConditions',
          'c1Score',
          'c2Score',
          'c3Score',
          'c4Score',
          'c5Score',
        ],
      },
    },
    riskAssessment: {
      type: 'object',
      properties: {
        riskItems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string' },
              probability: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
              impact: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
              mitigation: { type: 'string' },
            },
            required: ['title', 'category', 'probability', 'impact', 'mitigation'],
          },
        },
        scenarios: {
          type: 'object',
          properties: {
            conservative: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: ['Konservatif'] },
                assumptions: { type: 'array', items: { type: 'string' } },
                projectedRevenueChange: { type: 'string' },
                projectedMarginImpact: { type: 'string' },
                consequences: { type: 'string' },
                recommendedGuardrail: { type: 'string' },
              },
              required: ['name', 'assumptions', 'projectedRevenueChange', 'projectedMarginImpact', 'consequences', 'recommendedGuardrail'],
            },
            moderate: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: ['Moderat'] },
                assumptions: { type: 'array', items: { type: 'string' } },
                projectedRevenueChange: { type: 'string' },
                projectedMarginImpact: { type: 'string' },
                consequences: { type: 'string' },
                recommendedGuardrail: { type: 'string' },
              },
              required: ['name', 'assumptions', 'projectedRevenueChange', 'projectedMarginImpact', 'consequences', 'recommendedGuardrail'],
            },
            optimistic: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: ['Optimistis'] },
                assumptions: { type: 'array', items: { type: 'string' } },
                projectedRevenueChange: { type: 'string' },
                projectedMarginImpact: { type: 'string' },
                consequences: { type: 'string' },
                recommendedGuardrail: { type: 'string' },
              },
              required: ['name', 'assumptions', 'projectedRevenueChange', 'projectedMarginImpact', 'consequences', 'recommendedGuardrail'],
            },
          },
          required: ['conservative', 'moderate', 'optimistic'],
        },
      },
      required: ['riskItems', 'scenarios'],
    },
    actionPlanItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          priority: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
          activity: { type: 'string' },
          timeline: { type: 'string' },
          resources: { type: 'string' },
          owner: { type: 'string' },
          successIndicator: { type: 'string' },
        },
        required: ['id', 'priority', 'activity', 'timeline', 'resources', 'owner', 'successIndicator'],
      },
    },
    agentRuns: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          agentName: { type: 'string' },
          role: { type: 'string' },
          status: { type: 'string', enum: ['completed', 'needs_info', 'warning'] },
          findings: { type: 'array', items: { type: 'string' } },
          evidence: { type: 'array', items: { type: 'string' } },
          assumptions: { type: 'array', items: { type: 'string' } },
          limitations: { type: 'array', items: { type: 'string' } },
          confidence: { type: 'string' },
          nextSteps: { type: 'array', items: { type: 'string' } },
        },
        required: ['agentName', 'role', 'status', 'findings', 'evidence', 'assumptions', 'limitations', 'confidence', 'nextSteps'],
      },
    },
  },
  required: ['diagnosis', 'criteria', 'alternatives', 'riskAssessment', 'actionPlanItems', 'agentRuns'],
};

export async function executeDecisionWorkflow(options: {
  body: Record<string, unknown> | null | undefined;
  apiKey?: string | null;
  createClient: (apiKey: string) => GeminiInteractionsClient;
}) {
  const { caseTitle, category, businessContext, problemDescription, dataSummary } = options.body ?? {};
  if (
    !caseTitle ||
    typeof caseTitle !== 'string' ||
    !businessContext ||
    typeof businessContext !== 'object' ||
    !problemDescription ||
    typeof problemDescription !== 'object'
  ) {
    throw new ApiHttpError(400, 'Data konteks bisnis dan deskripsi masalah wajib diisi.');
  }

  if (!isGeminiKeyConfigured(options.apiKey)) {
    return buildRuleBasedWorkflow({
      caseTitle: String(caseTitle),
      category: String(category || 'Strategi Bisnis'),
      businessContext: businessContext as Record<string, unknown>,
      problemDescription: problemDescription as Record<string, unknown>,
      dataSummary: (dataSummary && typeof dataSummary === 'object' ? dataSummary : null) as Record<string, unknown> | null,
    });
  }

  const startTime = Date.now();
  const ai = options.createClient(options.apiKey!.trim());

  const contextText = JSON.stringify({
    caseTitle,
    category,
    businessContext,
    problemDescription,
    dataSummary: dataSummary ?? 'Dataset kuantitatif belum diunggah.',
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Lakukan analisis keputusan bisnis menyeluruh untuk kasus berikut:\n${contextText}`,
    system_instruction: WORKFLOW_SYSTEM_INSTRUCTION,
    generation_config: { thinking_level: 'medium' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: WORKFLOW_RESPONSE_SCHEMA,
    },
    store: false,
  });

  const rawOutputText = extractInteractionText(interaction);
  const parsed = parseJsonSafe<Record<string, unknown> | null>(rawOutputText, null);
  if (!parsed || typeof parsed !== 'object' || !parsed.diagnosis || !parsed.riskAssessment) {
    throw new ApiHttpError(
      502,
      'Respons model Gemini AI kosong atau tidak memuat struktur JSON diagnosis yang valid. Silakan coba jalankan ulang.',
    );
  }

  const rawDiag = parsed.diagnosis as Record<string, unknown>;
  const normalizedDiagnosis = {
    problemSummary: String(rawDiag.problemSummary || 'Ringkasan diagnosis masalah bisnis.').slice(0, 3000),
    rootCauses: Array.isArray(rawDiag.rootCauses)
      ? rawDiag.rootCauses.slice(0, 20).map((rc: Record<string, unknown>) => ({
          cause: String(rc?.cause || 'Faktor operasional/pasar'),
          likelihood: rc?.likelihood === 'Tinggi' || rc?.likelihood === 'Rendah' ? rc.likelihood : 'Sedang',
          explanation: String(rc?.explanation || ''),
        }))
      : [],
    supportingEvidence: Array.isArray(rawDiag.supportingEvidence) ? rawDiag.supportingEvidence.slice(0, 20).map(String) : [],
    facts: Array.isArray(rawDiag.facts) ? rawDiag.facts.slice(0, 20).map(String) : [],
    hypotheses: Array.isArray(rawDiag.hypotheses) ? rawDiag.hypotheses.slice(0, 20).map(String) : [],
    missingInformation: Array.isArray(rawDiag.missingInformation) ? rawDiag.missingInformation.slice(0, 20).map(String) : [],
    confidenceLevel:
      rawDiag.confidenceLevel === 'Tinggi' || rawDiag.confidenceLevel === 'Rendah'
        ? rawDiag.confidenceLevel
        : 'Sedang',
    confidenceScore: Math.max(0, Math.min(100, Number(rawDiag.confidenceScore) || 70)),
    limitations: Array.isArray(rawDiag.limitations) ? rawDiag.limitations.slice(0, 20).map(String) : [],
  };

  const elapsed = Date.now() - startTime;
  const rawCriteria = Array.isArray(parsed.criteria) ? parsed.criteria.slice(0, 5) : [];
  const fixedCriteria = rawCriteria.map((c: Record<string, unknown>, idx: number) => ({
    id: `c${idx + 1}`,
    name: String(c.name || `Kriteria ${idx + 1}`),
    type: c.type === 'cost' ? 'cost' : 'benefit',
    weight: Number(c.weight || 20),
    description: String(c.description || ''),
  }));

  const weightSum = fixedCriteria.reduce((acc, c) => acc + c.weight, 0);
  if (fixedCriteria.length > 0 && Math.abs(weightSum - 100) > 0.01) {
    const diff = 100 - weightSum;
    fixedCriteria[0].weight = Number((fixedCriteria[0].weight + diff).toFixed(1));
  }

  const rawAlts = Array.isArray(parsed.alternatives) ? parsed.alternatives : [];
  const normalizedAlts = rawAlts.map((a: Record<string, unknown>) => ({
    title: String(a.title || 'Alternatif Strategi').slice(0, 200),
    description: String(a.description || 'Deskripsi strategi bisnis.').slice(0, 2500),
    pros: Array.isArray(a.pros) ? a.pros.slice(0, 15).map(String) : [],
    cons: Array.isArray(a.cons) ? a.cons.slice(0, 15).map(String) : [],
    resourceNeeds: String(a.resourceNeeds || '').slice(0, 800),
    complexity: a.complexity === 'Rendah' || a.complexity === 'Tinggi' ? a.complexity : 'Sedang',
    risks: String(a.risks || '').slice(0, 1000),
    successConditions: String(a.successConditions || '').slice(0, 1000),
    criteriaScores: {
      c1: Math.max(0.1, Number(a.c1Score ?? 7)),
      c2: Math.max(0.1, Number(a.c2Score ?? 7)),
      c3: Math.max(0.1, Number(a.c3Score ?? 15)),
      c4: Math.max(0.1, Number(a.c4Score ?? 7)),
      c5: Math.max(0.1, Number(a.c5Score ?? 4)),
    },
  }));

  const rawActions = Array.isArray(parsed.actionPlanItems) ? parsed.actionPlanItems.slice(0, 30) : [];
  const actionPlanItems = rawActions.map((item: Record<string, unknown>, idx: number) => ({
    id: String(item.id || `act_${idx + 1}`),
    priority: item.priority === 'Tinggi' || item.priority === 'Rendah' ? item.priority : 'Sedang',
    activity: String(item.activity || ''),
    timeline: String(item.timeline || ''),
    resources: String(item.resources || ''),
    owner: String(item.owner || 'Pemilik Usaha'),
    successIndicator: String(item.successIndicator || ''),
    completed: false,
  }));

  const rawRuns = Array.isArray(parsed.agentRuns) ? parsed.agentRuns : [];
  const agentRuns = rawRuns.map((r: Record<string, unknown>) => ({
    agentName: String(r.agentName || 'Specialist Agent').slice(0, 120),
    role: String(r.role || 'Agen Spesialis DecisionDesk').slice(0, 200),
    status: r.status === 'needs_info' || r.status === 'warning' ? r.status : 'completed',
    findings: Array.isArray(r.findings) ? r.findings.slice(0, 20).map(String) : [],
    evidence: Array.isArray(r.evidence) ? r.evidence.slice(0, 20).map(String) : [],
    assumptions: Array.isArray(r.assumptions) ? r.assumptions.slice(0, 20).map(String) : [],
    limitations: Array.isArray(r.limitations) ? r.limitations.slice(0, 20).map(String) : [],
    confidence: String(r.confidence || 'Sedang').slice(0, 40),
    nextSteps: Array.isArray(r.nextSteps) ? r.nextSteps.slice(0, 20).map(String) : [],
    executionMode: 'gemini_ai' as const,
    durationMs: Math.max(0, Math.round(elapsed / Math.max(rawRuns.length, 1))),
  }));

  return {
    executionMode: 'gemini_ai' as const,
    diagnosis: normalizedDiagnosis,
    criteria: fixedCriteria,
    alternatives: normalizedAlts,
    riskAssessment: normalizeRiskAssessment(parsed.riskAssessment),
    actionPlanItems,
    agentRuns,
  };
}

export async function executeAssistantQuery(options: {
  body: Record<string, unknown> | null | undefined;
  apiKey?: string | null;
  createClient: (apiKey: string) => GeminiInteractionsClient;
}) {
  const { question, businessContext, activeCase, analysisSummary, diagnosis, evaluation } = options.body ?? {};
  if (!question || typeof question !== 'string' || question.trim().length === 0) {
    throw new ApiHttpError(400, 'Pertanyaan wajib diisi.');
  }

  if (!isGeminiKeyConfigured(options.apiKey)) {
    const q = question.toLowerCase();
    const typedSummary = analysisSummary as {
      metrics?: { totalRevenue?: number; profitMarginPercent?: number | null };
      productPerformance?: Array<{
        productName: string;
        revenue: number | null;
        profit: number | null;
        marginPercent: number | null;
        unitsSold: number | null;
      }>;
    } | null;
    const typedDiag = diagnosis as {
      rootCauses?: Array<{ cause: string; likelihood: string }>;
      supportingEvidence?: string[];
    } | null;
    const typedCase = activeCase as { title?: string } | null;
    const typedBiz = businessContext as { businessName?: string } | null;
    const typedEval = evaluation as {
      rankedAlternatives?: Array<{ rank: number; alternativeTitle: string; finalScore: number }>;
    } | null;

    const metrics = typedSummary?.metrics;
    const products = typedSummary?.productPerformance ?? [];
    const ranked = typedEval?.rankedAlternatives ?? [];

    const evidence: string[] = [];
    let answer = '';

    if (q.includes('mengapa') || q.includes('turun') || q.includes('menurun')) {
      if (typedDiag?.rootCauses?.length) {
        answer = `Berdasarkan diagnosis pada kasus "${typedCase?.title ?? 'Aktif'}", indikasi utama penyebab masalah meliputi: ${typedDiag.rootCauses
          .map((c) => `${c.cause} (kemungkinan ${c.likelihood})`)
          .join('; ')}. Catatan penting: temuan ini merupakan indikasi berbasis bukti yang tersedia, bukan pembuktian kausalitas mutlak.`;
        evidence.push(...(typedDiag.supportingEvidence ?? []));
      } else {
        answer = 'Belum terdapat hasil diagnosis atau tren dataset berurutan untuk menyimpulkan penyebab penurunan penjualan. Silakan unggah dataset dengan kolom Tanggal dan jalankan langkah Diagnosis Masalah.';
      }
    } else if (q.includes('terbaik') || q.includes('menguntungkan') || q.includes('produk')) {
      if (products.length > 0) {
        const topRev = products[0];
        const profitable = [...products]
          .filter((p) => p.profit !== null)
          .sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0))[0];
        answer = `Produk dengan pendapatan tertinggi pada data terunggah adalah "${topRev.productName}" (Rp ${(topRev.revenue ?? 0).toLocaleString('id-ID')}, ${topRev.unitsSold ?? 0} unit terjual). ${
          profitable
            ? `Produk paling menguntungkan berdasarkan laba bersih adalah "${profitable.productName}" dengan laba Rp ${(profitable.profit ?? 0).toLocaleString('id-ID')} (margin ${profitable.marginPercent ?? 0}%).`
            : 'Laba per produk belum dapat dihitung karena komponen biaya produk/HPP belum tersedia dalam dataset.'
        }`;
        evidence.push(`Data dihitung langsung dari ${products.length} SKU pada dataset aktif.`);
      } else {
        answer = 'Data kinerja produk belum tersedia. Unggah file CSV/XLSX yang memuat kolom Nama Produk dan Pendapatan/Jumlah Terjual.';
      }
    } else if (q.includes('risiko') || q.includes('strategi') || q.includes('harga') || q.includes('pemasaran')) {
      if (ranked.length > 0) {
        answer = `Berdasarkan perhitungan SAW pada kasus "${typedCase?.title ?? 'Aktif'}", strategi peringkat #1 adalah "${ranked[0].alternativeTitle}" dengan skor ${ranked[0].finalScore.toFixed(4)}. Anda dapat meninjau perbandingan risiko dan skenario Konservatif/Moderat/Optimistis pada alur Keputusan Baru sebelum memberikan persetujuan akhir.`;
        evidence.push('Peringkat SAW dihitung dari bobot kriteria total 100%.');
      } else if (metrics) {
        answer = `Total pendapatan tercatat Rp ${(metrics.totalRevenue ?? 0).toLocaleString('id-ID')}${
          metrics.profitMarginPercent !== null && metrics.profitMarginPercent !== undefined
            ? ` dengan margin laba ${metrics.profitMarginPercent}%`
            : ''
        }. Sebelum mengubah harga atau anggaran pemasaran, selesaikan perbandingan alternatif SAW agar keputusan mempertimbangkan dampak biaya dan risiko secara seimbang.`;
        evidence.push('Mengacu pada ringkasan metrik analitik bisnis aktif.');
      } else {
        answer = 'Belum ada evaluasi strategi SAW yang selesai. Buat atau buka kasus di menu Keputusan Baru untuk mengevaluasi alternatif harga, produk, atau pemasaran.';
      }
    } else {
      answer = `Saat ini asisten berjalan dalam mode Berbasis Aturan (Rule-Based). Berdasarkan konteks usaha "${typedBiz?.businessName ?? 'Anda'}", terdapat ${
        products.length
      } produk terdata dan ${ranked.length} alternatif strategi yang telah dievaluasi. Ajukan pertanyaan spesifik mengenai kinerja produk, penyebab penurunan penjualan, margin laba, atau perbandingan strategi SAW.`;
    }

    return {
      answer,
      evidenceUsed: evidence,
      executionMode: 'rule_based' as const,
    };
  }

  const ai = options.createClient(options.apiKey!.trim());
  const groundedContext = JSON.stringify({
    businessContext: businessContext ?? null,
    activeCase: activeCase ?? null,
    analysisSummary: analysisSummary ?? null,
    diagnosis: diagnosis ?? null,
    evaluation: evaluation ?? null,
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Konteks Bisnis & Data Aktual:\n${groundedContext}\n\nPertanyaan Pengguna:\n${question.trim()}`,
    system_instruction: `Anda adalah Asisten Analitik Bisnis DecisionDesk.
Jawab pertanyaan pengguna dalam Bahasa Indonesia yang jelas, ringkas, dan profesional.
ATURAN KETAT:
1. HANYA gunakan fakta, angka, produk, diagnosis, dan hasil SAW yang ada pada Konteks Bisnis & Data Aktual di atas.
2. JANGAN PERNAH mengarang angka, nama produk, atau kesimpulan yang tidak ada pada data.
3. Jika data yang ditanyakan belum tersedia (misalnya data biaya atau kolom tanggal tidak ada), nyatakan dengan jujur keterbatasan data tersebut dan sarankan data apa yang perlu diunggah.
4. Bedakan fakta terhitung dan hipotesis; jangan mengklaim korelasi sebagai kausalitas pasti.`,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          evidenceUsed: { type: 'array', items: { type: 'string' } },
        },
        required: ['answer', 'evidenceUsed'],
      },
    },
    store: false,
  });

  const rawAssistantText = extractInteractionText(interaction);
  const parsed = parseJsonSafe<{ answer: string; evidenceUsed: string[] } | null>(rawAssistantText, null);

  if (!parsed || typeof parsed.answer !== 'string' || !parsed.answer.trim()) {
    if (rawAssistantText && rawAssistantText.trim()) {
      return {
        answer: rawAssistantText.trim(),
        evidenceUsed: [],
        executionMode: 'gemini_ai' as const,
      };
    }
    throw new ApiHttpError(502, 'Asisten AI mengembalikan respons kosong. Silakan ajukan pertanyaan kembali.');
  }

  return {
    answer: parsed.answer,
    evidenceUsed: Array.isArray(parsed.evidenceUsed) ? parsed.evidenceUsed.map(String) : [],
    executionMode: 'gemini_ai' as const,
  };
}
