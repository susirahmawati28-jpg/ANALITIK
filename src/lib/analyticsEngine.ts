import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  BusinessInsightItem,
  BusinessMetricsSummary,
  CanonicalColumnKey,
  ColumnMapping,
  DataAnalysisResult,
  ProductPerformanceItem,
  QualitySummary,
  QualityWarning,
  SalesTrendPoint,
} from '../types/decisiondesk';
import { formatPercentID, formatRupiah } from './formatters';

export const CANONICAL_FIELDS: {
  key: CanonicalColumnKey;
  label: string;
  requiredForAnalytics: boolean;
  aliases: string[];
}[] = [
  {
    key: 'tanggal',
    label: 'Tanggal',
    requiredForAnalytics: false,
    aliases: ['tanggal', 'tgl', 'date', 'order_date', 'transaction_date', 'periode', 'waktu'],
  },
  {
    key: 'nama_produk',
    label: 'Nama Produk',
    requiredForAnalytics: true,
    aliases: ['nama produk', 'nama_produk', 'produk', 'product', 'product_name', 'item', 'sku', 'menu'],
  },
  {
    key: 'kategori',
    label: 'Kategori',
    requiredForAnalytics: false,
    aliases: ['kategori', 'category', 'jenis', 'segmen', 'kelompok'],
  },
  {
    key: 'jumlah_terjual',
    label: 'Jumlah Terjual',
    requiredForAnalytics: false,
    aliases: ['jumlah terjual', 'jumlah_terjual', 'qty', 'quantity', 'terjual', 'unit', 'units_sold', 'volume'],
  },
  {
    key: 'harga_jual',
    label: 'Harga Jual',
    requiredForAnalytics: false,
    aliases: ['harga jual', 'harga_jual', 'harga', 'price', 'unit_price', 'selling_price'],
  },
  {
    key: 'pendapatan',
    label: 'Pendapatan',
    requiredForAnalytics: false,
    aliases: ['pendapatan', 'omzet', 'revenue', 'sales', 'total_sales', 'total_pendapatan', 'penjualan'],
  },
  {
    key: 'biaya_produk',
    label: 'Biaya Produk (HPP)',
    requiredForAnalytics: false,
    aliases: ['biaya produk', 'biaya_produk', 'hpp', 'cogs', 'modal', 'cost', 'product_cost'],
  },
  {
    key: 'biaya_operasional',
    label: 'Biaya Operasional',
    requiredForAnalytics: false,
    aliases: ['biaya operasional', 'biaya_operasional', 'operasional', 'opex', 'operating_cost'],
  },
  {
    key: 'biaya_pemasaran',
    label: 'Biaya Pemasaran',
    requiredForAnalytics: false,
    aliases: ['biaya pemasaran', 'biaya_pemasaran', 'marketing', 'iklan', 'marketing_cost', 'promosi'],
  },
  {
    key: 'persediaan',
    label: 'Persediaan / Stok',
    requiredForAnalytics: false,
    aliases: ['persediaan', 'stok', 'stock', 'inventory', 'sisa_stok'],
  },
  {
    key: 'cabang',
    label: 'Cabang / Lokasi',
    requiredForAnalytics: false,
    aliases: ['cabang', 'branch', 'outlet', 'lokasi', 'toko', 'store'],
  },
];

export interface ParsedDatasetResult {
  fileName: string;
  fileType: 'csv' | 'xlsx' | 'sample';
  headers: string[];
  rows: Record<string, string | number>[];
}

export async function parseBusinessFile(file: File): Promise<ParsedDatasetResult> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'csv') {
    const text = await file.text();
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    const headers = parsed.meta.fields ?? [];
    return {
      fileName: file.name,
      fileType: 'csv',
      headers,
      rows: parsed.data,
    };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Berkas Excel tidak memiliki lembar kerja (sheet).');
    }
    const worksheet = workbook.Sheets[firstSheetName];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, string | number>>(worksheet, {
      defval: '',
    });
    const headers = jsonRows.length > 0 ? Object.keys(jsonRows[0]).map((h) => h.trim()) : [];
    return {
      fileName: file.name,
      fileType: 'xlsx',
      headers,
      rows: jsonRows,
    };
  }

  throw new Error('Format berkas tidak didukung. Unggah berkas CSV atau XLSX.');
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: h.trim().toLowerCase().replace(/[_-]+/g, ' '),
  }));

  for (const field of CANONICAL_FIELDS) {
    const match = normalizedHeaders.find(
      (h) =>
        field.aliases.includes(h.norm) ||
        field.aliases.some((alias) => h.norm === alias || h.norm.includes(alias)),
    );
    if (match) {
      mapping[field.key] = match.raw;
    }
  }
  return mapping;
}

export function parseNumericValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const str = String(raw).trim();
  if (!str || str === '-' || str === 'N/A' || str === 'null') return null;
  // Handle Indonesian formatting like "Rp 1.250.000" or "1.250.000,50" or standard "1250000.50"
  let cleaned = str.replace(/rp/gi, '').replace(/\s+/g, '');
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    // Assume Indonesian 1.250.000,50 if last comma is after last dot
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else if (hasComma && !hasDot) {
    cleaned = cleaned.replace(',', '.');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeDateKey(raw: unknown): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;
  // Handle DD/MM/YYYY or YYYY-MM-DD
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return str;
}

export function validateAndAnalyzeDataset(
  rows: Record<string, string | number>[],
  headers: string[],
  mapping: ColumnMapping,
): {
  qualitySummary: QualitySummary;
  warnings: QualityWarning[];
  validationStatus: 'valid' | 'warning' | 'invalid';
  analysis: Omit<DataAnalysisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>;
} {
  const warnings: QualityWarning[] = [];
  const totalRows = rows.length;
  const mappedKeys = Object.entries(mapping).filter(([, col]) => Boolean(col)) as [
    CanonicalColumnKey,
    string,
  ][];

  if (totalRows === 0) {
    warnings.push({
      severity: 'error',
      field: 'dataset',
      message: 'Dataset kosong (0 baris data). Unggah berkas yang berisi baris transaksi atau catatan bisnis.',
    });
  }

  if (mappedKeys.length === 0) {
    warnings.push({
      severity: 'error',
      field: 'mapping',
      message: 'Belum ada kolom yang dipetakan ke skema analisis DecisionDesk.',
    });
  }

  // Hitung sel kosong, duplikat, dan inkonsistensi
  let emptyCellCount = 0;
  let totalMappedCells = totalRows * Math.max(mappedKeys.length, 1);
  const seenSignatures = new Set<string>();
  let duplicateRowCount = 0;
  let inconsistencyCount = 0;
  let validRows = 0;
  let negativeValuesCount = 0;
  let invalidDateCount = 0;

  const numericCols: CanonicalColumnKey[] = [
    'jumlah_terjual',
    'harga_jual',
    'pendapatan',
    'biaya_produk',
    'biaya_operasional',
    'biaya_pemasaran',
    'persediaan',
  ];

  // Aggregations
  let totalRevenueDirect = 0;
  let hasDirectRevenue = false;
  let totalRevenueDerived = 0;
  let hasDerivedRevenue = false;
  let totalUnits = 0;
  let hasUnits = false;

  let totalBiayaProduk = 0;
  let hasBiayaProduk = false;
  let totalBiayaOpex = 0;
  let hasBiayaOpex = false;
  let totalBiayaMkt = 0;
  let hasBiayaMkt = false;

  const branchSet = new Set<string>();
  const trendMap = new Map<
    string,
    { revenue: number; hasRev: boolean; units: number; hasUnits: boolean; cost: number; hasCost: boolean }
  >();
  const productMap = new Map<
    string,
    {
      category: string;
      units: number;
      hasUnits: boolean;
      revenue: number;
      hasRev: boolean;
      cost: number;
      hasCost: boolean;
      stockSum: number;
      stockCount: number;
    }
  >();

  for (const row of rows) {
    const signature = mappedKeys.map(([, col]) => String(row[col] ?? '').trim()).join('|');
    if (signature && seenSignatures.has(signature)) {
      duplicateRowCount += 1;
    } else if (signature) {
      seenSignatures.add(signature);
    }

    let rowHasError = false;
    for (const [, col] of mappedKeys) {
      const val = row[col];
      if (val === undefined || val === null || String(val).trim() === '') {
        emptyCellCount += 1;
      }
    }

    for (const nk of numericCols) {
      const col = mapping[nk];
      if (!col) continue;
      const raw = row[col];
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const parsed = parseNumericValue(raw);
        if (parsed === null) {
          rowHasError = true;
        } else if (parsed < 0) {
          negativeValuesCount += 1;
        }
      }
    }

    if (mapping.tanggal) {
      const rawDate = row[mapping.tanggal];
      if (rawDate !== undefined && rawDate !== null && String(rawDate).trim() !== '') {
        const dateKey = normalizeDateKey(rawDate);
        if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
          invalidDateCount += 1;
        }
      }
    }

    const qty = mapping.jumlah_terjual ? parseNumericValue(row[mapping.jumlah_terjual]) : null;
    const price = mapping.harga_jual ? parseNumericValue(row[mapping.harga_jual]) : null;
    const revDirect = mapping.pendapatan ? parseNumericValue(row[mapping.pendapatan]) : null;
    const cogs = mapping.biaya_produk ? parseNumericValue(row[mapping.biaya_produk]) : null;
    const opex = mapping.biaya_operasional ? parseNumericValue(row[mapping.biaya_operasional]) : null;
    const mkt = mapping.biaya_pemasaran ? parseNumericValue(row[mapping.biaya_pemasaran]) : null;
    const stock = mapping.persediaan ? parseNumericValue(row[mapping.persediaan]) : null;

    if (qty !== null && price !== null && revDirect !== null) {
      const expected = qty * price;
      if (Math.abs(expected - revDirect) > Math.max(100, expected * 0.05)) {
        inconsistencyCount += 1;
      }
    }

    if (!rowHasError) validRows += 1;

    // Revenue calculation (prefer direct, fallback derived qty * price)
    let rowRevenue: number | null = null;
    if (revDirect !== null) {
      totalRevenueDirect += revDirect;
      hasDirectRevenue = true;
      rowRevenue = revDirect;
    } else if (qty !== null && price !== null) {
      const derived = qty * price;
      totalRevenueDerived += derived;
      hasDerivedRevenue = true;
      rowRevenue = derived;
    }

    if (qty !== null) {
      totalUnits += qty;
      hasUnits = true;
    }

    let rowCost = 0;
    let rowHasCost = false;
    if (cogs !== null) {
      totalBiayaProduk += cogs;
      hasBiayaProduk = true;
      rowCost += cogs;
      rowHasCost = true;
    }
    if (opex !== null) {
      totalBiayaOpex += opex;
      hasBiayaOpex = true;
      rowCost += opex;
      rowHasCost = true;
    }
    if (mkt !== null) {
      totalBiayaMkt += mkt;
      hasBiayaMkt = true;
      rowCost += mkt;
      rowHasCost = true;
    }

    if (mapping.cabang && row[mapping.cabang]) {
      branchSet.add(String(row[mapping.cabang]).trim());
    }

    // Trend grouping (YYYY-MM or date)
    if (mapping.tanggal && row[mapping.tanggal]) {
      const d = normalizeDateKey(row[mapping.tanggal]);
      const periodKey = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(0, 7) : String(row[mapping.tanggal]).trim();
      const prev = trendMap.get(periodKey) ?? {
        revenue: 0,
        hasRev: false,
        units: 0,
        hasUnits: false,
        cost: 0,
        hasCost: false,
      };
      if (rowRevenue !== null) {
        prev.revenue += rowRevenue;
        prev.hasRev = true;
      }
      if (qty !== null) {
        prev.units += qty;
        prev.hasUnits = true;
      }
      if (rowHasCost) {
        prev.cost += rowCost;
        prev.hasCost = true;
      }
      trendMap.set(periodKey, prev);
    }

    // Product grouping
    const productName = mapping.nama_produk
      ? String(row[mapping.nama_produk] ?? '').trim() || 'Produk Tanpa Nama'
      : 'Keseluruhan Bisnis';
    const categoryName = mapping.kategori ? String(row[mapping.kategori] ?? '').trim() || 'Umum' : 'Umum';
    const prod = productMap.get(productName) ?? {
      category: categoryName,
      units: 0,
      hasUnits: false,
      revenue: 0,
      hasRev: false,
      cost: 0,
      hasCost: false,
      stockSum: 0,
      stockCount: 0,
    };
    if (qty !== null) {
      prod.units += qty;
      prod.hasUnits = true;
    }
    if (rowRevenue !== null) {
      prod.revenue += rowRevenue;
      prod.hasRev = true;
    }
    if (rowHasCost) {
      prod.cost += rowCost;
      prod.hasCost = true;
    }
    if (stock !== null) {
      prod.stockSum += stock;
      prod.stockCount += 1;
    }
    productMap.set(productName, prod);
  }

  if (emptyCellCount > 0) {
    warnings.push({
      severity: 'warning',
      field: 'kelengkapan',
      message: `Ditemukan ${emptyCellCount} sel kosong pada kolom yang dipetakan. Metrik dihitung hanya dari data yang tersedia.`,
    });
  }
  if (duplicateRowCount > 0) {
    warnings.push({
      severity: 'warning',
      field: 'duplikat',
      message: `Terdeteksi ${duplicateRowCount} baris duplikat identik yang berpotensi menggandakan total penjualan.`,
    });
  }
  if (inconsistencyCount > 0) {
    warnings.push({
      severity: 'warning',
      field: 'konsistensi',
      message: `Terdapat ${inconsistencyCount} baris dengan selisih antara kolom Pendapatan dan (Jumlah Terjual × Harga Jual).`,
    });
  }
  if (negativeValuesCount > 0) {
    warnings.push({
      severity: 'warning',
      field: 'nilai_negatif',
      message: `Terdapat ${negativeValuesCount} nilai numerik negatif. Periksa apakah data tersebut merupakan retur atau kesalahan input.`,
    });
  }
  if (invalidDateCount > 0) {
    warnings.push({
      severity: 'warning',
      field: 'tanggal',
      message: `${invalidDateCount} baris memiliki format tanggal yang tidak standar (disarankan YYYY-MM-DD atau DD/MM/YYYY).`,
    });
  }

  const completenessPercent =
    totalRows > 0 && mappedKeys.length > 0
      ? Number((((totalMappedCells - emptyCellCount) / totalMappedCells) * 100).toFixed(1))
      : 0;

  const qualitySummary: QualitySummary = {
    totalRows,
    validRows,
    emptyCellCount,
    duplicateRowCount,
    completenessPercent,
    inconsistencyCount,
    mappedColumnCount: mappedKeys.length,
  };

  const validationStatus: 'valid' | 'warning' | 'invalid' =
    totalRows === 0 || mappedKeys.length === 0
      ? 'invalid'
      : warnings.some((w) => w.severity === 'warning' || w.severity === 'error')
        ? 'warning'
        : 'valid';

  // Build supported metrics only
  const totalRevenue = hasDirectRevenue
    ? totalRevenueDirect
    : hasDerivedRevenue
      ? totalRevenueDerived
      : null;
  const revenueSource: BusinessMetricsSummary['revenueSource'] = hasDirectRevenue
    ? 'direct'
    : hasDerivedRevenue
      ? 'derived_price_x_qty'
      : 'unavailable';

  const costBreakdownAvailable: string[] = [];
  let totalCostSum = 0;
  if (hasBiayaProduk) {
    costBreakdownAvailable.push('Biaya Produk (HPP)');
    totalCostSum += totalBiayaProduk;
  }
  if (hasBiayaOpex) {
    costBreakdownAvailable.push('Biaya Operasional');
    totalCostSum += totalBiayaOpex;
  }
  if (hasBiayaMkt) {
    costBreakdownAvailable.push('Biaya Pemasaran');
    totalCostSum += totalBiayaMkt;
  }
  const totalCost = costBreakdownAvailable.length > 0 ? totalCostSum : null;
  const totalProfit = totalRevenue !== null && totalCost !== null ? totalRevenue - totalCost : null;
  const profitMarginPercent =
    totalProfit !== null && totalRevenue !== null && totalRevenue > 0
      ? Number(((totalProfit / totalRevenue) * 100).toFixed(1))
      : null;

  const metrics: BusinessMetricsSummary = {
    totalRevenue,
    revenueSource,
    totalUnitsSold: hasUnits ? totalUnits : null,
    totalCost,
    costBreakdownAvailable,
    totalProfit,
    profitMarginPercent,
    averageOrderValue: totalRevenue !== null && totalRows > 0 ? Math.round(totalRevenue / totalRows) : null,
    uniqueProducts: mapping.nama_produk ? productMap.size : 0,
    uniqueBranches: branchSet.size,
  };

  const salesTrend: SalesTrendPoint[] = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 60)
    .map(([period, val]) => ({
      period,
      revenue: val.hasRev ? Math.round(val.revenue) : null,
      unitsSold: val.hasUnits ? Math.round(val.units) : null,
      cost: val.hasCost ? Math.round(val.cost) : null,
      profit: val.hasRev && val.hasCost ? Math.round(val.revenue - val.cost) : null,
    }));

  const productPerformance: ProductPerformanceItem[] = Array.from(productMap.entries())
    .map(([productName, p]) => {
      const profit = p.hasRev && p.hasCost ? Math.round(p.revenue - p.cost) : null;
      const marginPercent =
        profit !== null && p.hasRev && p.revenue > 0
          ? Number(((profit / p.revenue) * 100).toFixed(1))
          : null;
      return {
        productName,
        category: p.category,
        unitsSold: p.hasUnits ? Math.round(p.units) : null,
        revenue: p.hasRev ? Math.round(p.revenue) : null,
        cost: p.hasCost ? Math.round(p.cost) : null,
        profit,
        marginPercent,
        stock: p.stockCount > 0 ? Math.round(p.stockSum / p.stockCount) : null,
      };
    })
    .sort((a, b) => (b.revenue ?? b.unitsSold ?? 0) - (a.revenue ?? a.unitsSold ?? 0))
    .slice(0, 50);

  const missingMetrics: string[] = [];
  const limitations: string[] = [];

  if (totalRevenue === null) {
    missingMetrics.push('Total Pendapatan (membutuhkan kolom Pendapatan atau kombinasi Jumlah Terjual & Harga Jual)');
  }
  if (!hasUnits) {
    missingMetrics.push('Total Produk Terjual (membutuhkan kolom Jumlah Terjual)');
  }
  if (totalCost === null) {
    missingMetrics.push('Total Biaya, Laba Bersih, dan Margin Laba (membutuhkan minimal satu kolom biaya)');
    limitations.push('Analisis profitabilitas per produk belum dapat dilakukan karena data biaya produk/operasional belum tersedia.');
  } else if (!hasBiayaOpex || !hasBiayaMkt) {
    limitations.push(
      `Perhitungan laba hanya mencakup komponen biaya yang tersedia (${costBreakdownAvailable.join(', ')}), sehingga belum mencerminkan beban usaha keseluruhan.`,
    );
  }
  if (!mapping.tanggal) {
    missingMetrics.push('Tren Penjualan Periodik (membutuhkan kolom Tanggal)');
    limitations.push('Tidak dapat mendeteksi pola musiman atau titik awal penurunan penjualan tanpa kolom Tanggal.');
  }
  if (!mapping.nama_produk) {
    missingMetrics.push('Peringkat Kinerja Produk (membutuhkan kolom Nama Produk)');
  }
  if (!mapping.persediaan) {
    missingMetrics.push('Efisiensi Persediaan & Risiko Kehabisan Stok (membutuhkan kolom Persediaan)');
  }

  // Generate factual Indonesian business insights strictly from computed metrics
  const insights: BusinessInsightItem[] = [];
  if (totalProfit !== null && profitMarginPercent !== null) {
    insights.push({
      domain: 'Keuangan',
      title: `Margin Laba Tercatat ${formatPercentID(profitMarginPercent)}`,
      summary: `Dari total pendapatan ${formatRupiah(totalRevenue)}, total biaya tercatat sebesar ${formatRupiah(totalCost)} menghasilkan laba ${formatRupiah(totalProfit)}.`,
      evidenceBasis: 'data_aktual',
    });
  } else {
    insights.push({
      domain: 'Keuangan',
      title: 'Data Laba Belum Lengkap',
      summary:
        totalRevenue !== null
          ? `Total pendapatan tercatat ${formatRupiah(totalRevenue)}, namun komponen biaya belum lengkap sehingga laba bersih belum dapat dihitung.`
          : 'Data pendapatan dan biaya belum tersedia untuk menghitung kinerja keuangan.',
      evidenceBasis: 'keterbatasan_data',
    });
  }

  if (salesTrend.length >= 2) {
    const first = salesTrend[0];
    const last = salesTrend[salesTrend.length - 1];
    const firstRev = first.revenue ?? 0;
    const lastRev = last.revenue ?? 0;
    const changePct = firstRev > 0 ? ((lastRev - firstRev) / firstRev) * 100 : 0;
    insights.push({
      domain: 'Penjualan',
      title: changePct >= 0 ? 'Tren Penjualan Cenderung Meningkat' : 'Tren Penjualan Mengalami Penurunan',
      summary: `Dibandingkan periode awal (${first.period}: ${formatRupiah(first.revenue)}), periode terakhir (${last.period}: ${formatRupiah(last.revenue)}) berubah sebesar ${formatPercentID(changePct)}.`,
      evidenceBasis: 'data_aktual',
    });
  } else {
    insights.push({
      domain: 'Penjualan',
      title: 'Data Tren Waktu Terbatas',
      summary: 'Diperlukan minimal 2 periode tanggal berbeda untuk mengukur laju pertumbuhan atau penurunan penjualan.',
      evidenceBasis: 'keterbatasan_data',
    });
  }

  if (productPerformance.length >= 2 && mapping.nama_produk) {
    const top = productPerformance[0];
    const bottom = productPerformance[productPerformance.length - 1];
    insights.push({
      domain: 'Produk',
      title: `Kontributor Terbesar: ${top.productName}`,
      summary: `${top.productName} mencatat pendapatan ${formatRupiah(top.revenue)} (${top.unitsSold ?? 0} unit), sementara ${bottom.productName} berada di peringkat terbawah (${formatRupiah(bottom.revenue)}).`,
      evidenceBasis: 'data_aktual',
    });
  } else {
    insights.push({
      domain: 'Produk',
      title: 'Perbandingan Produk Belum Tersedia',
      summary: 'Petakan kolom Nama Produk dengan minimal 2 SKU untuk membandingkan produk terlaris dan berkinerja rendah.',
      evidenceBasis: 'keterbatasan_data',
    });
  }

  if (hasBiayaMkt && totalRevenue && totalRevenue > 0) {
    const mktRatio = (totalBiayaMkt / totalRevenue) * 100;
    insights.push({
      domain: 'Pemasaran',
      title: `Rasio Biaya Pemasaran ${formatPercentID(mktRatio)} terhadap Omzet`,
      summary: `Total biaya pemasaran sebesar ${formatRupiah(totalBiayaMkt)} dibandingkan pendapatan ${formatRupiah(totalRevenue)}. Evaluasi ROAS per saluran diperlukan sebelum menaikkan anggaran iklan.`,
      evidenceBasis: 'data_aktual',
    });
  } else {
    insights.push({
      domain: 'Pemasaran',
      title: 'Data Biaya Pemasaran Tidak Tersedia',
      summary: 'Kolom Biaya Pemasaran belum tersedia pada dataset sehingga efektivitas pengeluaran iklan belum dapat diukur secara kuantitatif.',
      evidenceBasis: 'keterbatasan_data',
    });
  }

  if (mapping.persediaan || hasBiayaOpex) {
    insights.push({
      domain: 'Operasional',
      title: 'Pemantauan Operasional & Persediaan',
      summary: `${hasBiayaOpex ? `Biaya operasional tercatat sebesar ${formatRupiah(totalBiayaOpex)}. ` : ''}${
        mapping.persediaan ? 'Data persediaan tersedia pada tingkat produk untuk memantau potensi penumpukan atau kekosongan stok.' : ''
      }`,
      evidenceBasis: 'data_aktual',
    });
  } else {
    insights.push({
      domain: 'Operasional',
      title: 'Keterbatasan Data Operasional',
      summary: 'Kolom Persediaan dan Biaya Operasional belum tersedia sehingga efisiensi stok belum dapat dievaluasi.',
      evidenceBasis: 'keterbatasan_data',
    });
  }

  return {
    qualitySummary,
    warnings,
    validationStatus,
    analysis: {
      metrics,
      salesTrend,
      productPerformance,
      missingMetrics,
      limitations,
      insights,
    },
  };
}
