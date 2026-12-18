import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Search,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CANONICAL_FIELDS,
  detectColumnMapping,
  parseBusinessFile,
  validateAndAnalyzeDataset,
} from '../lib/analyticsEngine';
import { formatNumberID, formatPercentID, formatRupiah } from '../lib/formatters';
import { SAMPLE_HEADERS, SAMPLE_UMKM_ROWS } from '../lib/sampleData';
import type {
  CanonicalColumnKey,
  ColumnMapping,
  DataAnalysisResult,
  DecisionCase,
  UploadedFileRecord,
} from '../types/decisiondesk';

interface BusinessAnalyticsViewProps {
  activeCase: DecisionCase | null;
  uploadedFile: UploadedFileRecord | null;
  analysis: DataAnalysisResult | null;
  onSaveDatasetAndAnalysis: (
    fileMeta: Omit<UploadedFileRecord, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
    analysis: Omit<DataAnalysisResult, 'id' | 'ownerUid' | 'caseId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onStartNewDecision: () => void;
}

export function BusinessAnalyticsView({
  activeCase,
  uploadedFile,
  analysis,
  onSaveDatasetAndAnalysis,
  onStartNewDecision,
}: BusinessAnalyticsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'revenue' | 'unitsSold' | 'profit'>('revenue');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [rawDataset, setRawDataset] = useState<{
    fileName: string;
    fileType: 'csv' | 'xlsx' | 'sample';
    headers: string[];
    rows: Record<string, string | number>[];
    mapping: ColumnMapping;
  } | null>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const parsed = await parseBusinessFile(file);
      const mapping = detectColumnMapping(parsed.headers);
      setRawDataset({
        fileName: parsed.fileName,
        fileType: parsed.fileType,
        headers: parsed.headers,
        rows: parsed.rows,
        mapping,
      });
      const evaluated = validateAndAnalyzeDataset(parsed.rows, parsed.headers, mapping);
      if (activeCase?.id) {
        await onSaveDatasetAndAnalysis(
          {
            fileName: parsed.fileName,
            fileType: parsed.fileType,
            rowCount: parsed.rows.length,
            detectedColumns: parsed.headers.slice(0, 60),
            columnMapping: mapping,
            qualitySummary: evaluated.qualitySummary,
            warnings: evaluated.warnings.slice(0, 50),
            validationStatus: evaluated.validationStatus,
            previewRows: parsed.rows.slice(0, 20),
          },
          evaluated.analysis,
        );
      }
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Gagal membaca berkas dataset.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleLoadSampleDataset = async () => {
    setUploading(true);
    setUploadError(null);
    try {
      const mapping = detectColumnMapping(SAMPLE_HEADERS);
      setRawDataset({
        fileName: 'contoh_transaksi_kopi_nusantara_q3.csv',
        fileType: 'sample',
        headers: SAMPLE_HEADERS,
        rows: SAMPLE_UMKM_ROWS,
        mapping,
      });
      const evaluated = validateAndAnalyzeDataset(SAMPLE_UMKM_ROWS, SAMPLE_HEADERS, mapping);
      if (activeCase?.id) {
        await onSaveDatasetAndAnalysis(
          {
            fileName: 'contoh_transaksi_kopi_nusantara_q3.csv',
            fileType: 'sample',
            rowCount: SAMPLE_UMKM_ROWS.length,
            detectedColumns: SAMPLE_HEADERS,
            columnMapping: mapping,
            qualitySummary: evaluated.qualitySummary,
            warnings: evaluated.warnings,
            validationStatus: evaluated.validationStatus,
            previewRows: SAMPLE_UMKM_ROWS.slice(0, 20),
          },
          evaluated.analysis,
        );
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRemapColumn = async (key: CanonicalColumnKey, colName: string) => {
    if (!rawDataset) return;
    const nextMapping: ColumnMapping = { ...rawDataset.mapping };
    if (!colName) {
      delete nextMapping[key];
    } else {
      nextMapping[key] = colName;
    }
    setRawDataset({ ...rawDataset, mapping: nextMapping });
    const evaluated = validateAndAnalyzeDataset(rawDataset.rows, rawDataset.headers, nextMapping);
    if (activeCase?.id) {
      await onSaveDatasetAndAnalysis(
        {
          fileName: rawDataset.fileName,
          fileType: rawDataset.fileType,
          rowCount: rawDataset.rows.length,
          detectedColumns: rawDataset.headers.slice(0, 60),
          columnMapping: nextMapping,
          qualitySummary: evaluated.qualitySummary,
          warnings: evaluated.warnings.slice(0, 50),
          validationStatus: evaluated.validationStatus,
          previewRows: rawDataset.rows.slice(0, 20),
        },
        evaluated.analysis,
      );
    }
  };

  const effectiveAnalysis = useMemo(() => {
    if (rawDataset) {
      return validateAndAnalyzeDataset(rawDataset.rows, rawDataset.headers, rawDataset.mapping).analysis;
    }
    return analysis;
  }, [rawDataset, analysis]);

  const effectiveFileMeta = useMemo(() => {
    if (rawDataset) {
      const res = validateAndAnalyzeDataset(rawDataset.rows, rawDataset.headers, rawDataset.mapping);
      return {
        fileName: rawDataset.fileName,
        fileType: rawDataset.fileType,
        rowCount: rawDataset.rows.length,
        detectedColumns: rawDataset.headers,
        columnMapping: rawDataset.mapping,
        qualitySummary: res.qualitySummary,
        warnings: res.warnings,
        validationStatus: res.validationStatus,
        previewRows: rawDataset.rows.slice(0, 12),
      };
    }
    return uploadedFile;
  }, [rawDataset, uploadedFile]);

  const filteredProducts = useMemo(() => {
    const list = effectiveAnalysis?.productPerformance ?? [];
    const q = searchTerm.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (p) =>
            p.productName.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q),
        )
      : list;
    return [...filtered].sort((a, b) => (b[sortBy] ?? -Infinity) - (a[sortBy] ?? -Infinity));
  }, [effectiveAnalysis, searchTerm, sortBy]);

  if (!activeCase && !rawDataset && !analysis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto">
        <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900">Belum Ada Dataset Bisnis yang Dianalisis</h2>
        <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
          Buat kasus keputusan baru untuk mengunggah berkas penjualan CSV atau XLSX, atau muat data contoh UMKM dari Dashboard untuk melihat grafik kinerja produk dan profitabilitas.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartNewDecision}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Mulai Keputusan Baru &amp; Unggah Data
          </button>
        </div>
      </div>
    );
  }

  const metrics = effectiveAnalysis?.metrics;

  return (
    <div className="space-y-6">
      {/* Header & Upload Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {activeCase ? `Kasus Aktif · ${activeCase.title}` : 'Pratinjau Dataset Sementara'}
          </p>
          <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
            {effectiveFileMeta?.fileName || 'Belum ada berkas terunggah'}
          </h2>
          {effectiveFileMeta && (
            <p className="text-xs text-slate-500 mt-1">
              {formatNumberID(effectiveFileMeta.rowCount)} baris ·{' '}
              {effectiveFileMeta.detectedColumns.length} kolom terdeteksi · Kelengkapan{' '}
              <span className="font-mono-tabular font-medium text-slate-800">
                {formatPercentID(effectiveFileMeta.qualitySummary.completenessPercent)}
              </span>
              {effectiveFileMeta.fileType === 'sample' ? ' · Data Contoh Ilustratif' : ' · Data Bisnis Aktual'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleLoadSampleDataset}
            disabled={uploading}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Gunakan Data Contoh UMKM
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap">
            <UploadCloud className="w-4 h-4" />
            <span>{uploading ? 'Memproses...' : 'Unggah CSV / XLSX'}</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {uploadError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {uploadError}
        </div>
      )}

      {/* KPI Strip */}
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Total Pendapatan</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-1.5">
              {formatRupiah(metrics.totalRevenue)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {metrics.revenueSource === 'direct'
                ? 'Sumber: Kolom Pendapatan langsung'
                : metrics.revenueSource === 'derived_price_x_qty'
                  ? 'Sumber: Jumlah Terjual × Harga Jual'
                  : 'Kolom pendapatan belum dipetakan'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Total Produk Terjual</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-1.5">
              {metrics.totalUnitsSold !== null ? `${formatNumberID(metrics.totalUnitsSold)} unit` : 'Tidak tersedia'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {metrics.uniqueProducts > 0
                ? `${formatNumberID(metrics.uniqueProducts)} SKU tercatat`
                : 'Nama produk belum dipetakan'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Total Biaya Terhitung</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-1.5">
              {formatRupiah(metrics.totalCost)}
            </p>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {metrics.costBreakdownAvailable.length > 0
                ? metrics.costBreakdownAvailable.join(', ')
                : 'Belum ada kolom biaya'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Laba &amp; Margin</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 mt-1.5">
              {metrics.totalProfit !== null ? formatRupiah(metrics.totalProfit) : 'Tidak tersedia'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {metrics.profitMarginPercent !== null
                ? `Margin bersih terhitung ${formatPercentID(metrics.profitMarginPercent)}`
                : 'Memerlukan data pendapatan & biaya'}
            </p>
          </div>
        </div>
      )}

      {/* Charts Section */}
      {effectiveAnalysis && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Trend Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Tren Penjualan &amp; Laba</h3>
                <p className="text-xs text-slate-500">Agregasi per periode berdasarkan kolom Tanggal</p>
              </div>
            </div>
            {effectiveAnalysis.salesTrend.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={effectiveAnalysis.salesTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`}
                    />
                    <Tooltip
                      formatter={(value: unknown) => formatRupiah(Number(value))}
                      labelFormatter={(label) => `Periode: ${label}`}
                    />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      name="Pendapatan"
                      stroke="#1d4ed8"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="profit"
                      name="Laba"
                      stroke="#0f766e"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6 text-center">
                Grafik tren waktu belum dapat ditampilkan karena kolom Tanggal belum tersedia atau belum dipetakan.
              </div>
            )}
          </div>

          {/* Product Bar Chart */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-900">Perbandingan Pendapatan Produk</h3>
              <p className="text-xs text-slate-500">Top produk berdasarkan kontribusi omzet</p>
            </div>
            {effectiveAnalysis.productPerformance.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={effectiveAnalysis.productPerformance.slice(0, 6)}
                    layout="vertical"
                    margin={{ left: 12, right: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`}
                    />
                    <YAxis
                      type="category"
                      dataKey="productName"
                      width={120}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip formatter={(value: unknown) => formatRupiah(Number(value))} />
                    <Bar dataKey="revenue" name="Pendapatan" fill="#0d9488" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6 text-center">
                Data perbandingan produk belum tersedia.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product Performance Table */}
      {effectiveAnalysis && effectiveAnalysis.productPerformance.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Kinerja Produk Terperinci</h3>
              <p className="text-xs text-slate-500">
                Produk terlaris dan produk dengan performa rendah berdasarkan data tervalidasi
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari produk..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortBy((prev) =>
                    prev === 'revenue' ? 'unitsSold' : prev === 'unitsSold' ? 'profit' : 'revenue',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>
                  Urut: {sortBy === 'revenue' ? 'Pendapatan' : sortBy === 'unitsSold' ? 'Unit Terjual' : 'Laba'}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Produk</th>
                  <th className="text-left font-medium px-4 py-3">Kategori</th>
                  <th className="text-right font-medium px-4 py-3">Terjual</th>
                  <th className="text-right font-medium px-4 py-3">Pendapatan</th>
                  <th className="text-right font-medium px-4 py-3">Laba</th>
                  <th className="text-right font-medium px-5 py-3">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((item) => (
                  <tr key={item.productName} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-medium text-slate-900">{item.productName}</td>
                    <td className="px-4 py-3 text-slate-600">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-800">
                      {item.unitsSold !== null ? formatNumberID(item.unitsSold) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-900 font-medium">
                      {formatRupiah(item.revenue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-800">
                      {item.profit !== null ? formatRupiah(item.profit) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular">
                      {item.marginPercent !== null ? (
                        <span
                          className={
                            item.marginPercent >= 25
                              ? 'text-emerald-700 font-medium'
                              : item.marginPercent >= 10
                                ? 'text-amber-700 font-medium'
                                : 'text-red-700 font-medium'
                          }
                        >
                          {formatPercentID(item.marginPercent)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Column Mapping (when uploaded in current session) + Data Quality & Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {rawDataset && (
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-1">Pemetaan Kolom Dataset</h3>
            <p className="text-xs text-slate-500 mb-4">
              Sesuaikan kolom berkas Anda ke metrik analisis DecisionDesk.
            </p>
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {CANONICAL_FIELDS.map((field) => (
                <div key={field.key} className="flex items-center justify-between gap-3 text-xs">
                  <label className="font-medium text-slate-700 w-40 shrink-0">{field.label}</label>
                  <select
                    value={rawDataset.mapping[field.key] ?? ''}
                    onChange={(e) => handleRemapColumn(field.key, e.target.value)}
                    className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-800"
                  >
                    <option value="">-- Tidak tersedia --</option>
                    {rawDataset.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`${rawDataset ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-xl p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Kualitas Data &amp; Keterbatasan Analisis
            </h3>
            {effectiveFileMeta && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                {effectiveFileMeta.validationStatus === 'valid' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                Status:{' '}
                {effectiveFileMeta.validationStatus === 'valid'
                  ? 'Valid'
                  : effectiveFileMeta.validationStatus === 'warning'
                    ? 'Valid dengan Catatan'
                    : 'Tidak Valid'}
              </span>
            )}
          </div>

          {effectiveFileMeta && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-slate-100 py-3">
              <div>
                <p className="text-slate-500">Baris Valid</p>
                <p className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {formatNumberID(effectiveFileMeta.qualitySummary.validRows)} / {formatNumberID(effectiveFileMeta.qualitySummary.totalRows)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Sel Kosong</p>
                <p className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {formatNumberID(effectiveFileMeta.qualitySummary.emptyCellCount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Baris Duplikat</p>
                <p className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {formatNumberID(effectiveFileMeta.qualitySummary.duplicateRowCount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Inkonsistensi</p>
                <p className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {formatNumberID(effectiveFileMeta.qualitySummary.inconsistencyCount)}
                </p>
              </div>
            </div>
          )}

          {effectiveFileMeta?.warnings && effectiveFileMeta.warnings.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">Peringatan Kualitas Data:</p>
              {effectiveFileMeta.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50/70 border border-amber-200 rounded-lg p-2.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w.message}</span>
                </div>
              ))}
            </div>
          )}

          {effectiveAnalysis && (effectiveAnalysis.missingMetrics.length > 0 || effectiveAnalysis.limitations.length > 0) && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">Keterbatasan &amp; Data yang Masih Dibutuhkan:</p>
              {[...effectiveAnalysis.missingMetrics, ...effectiveAnalysis.limitations].map((item, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <Info className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
