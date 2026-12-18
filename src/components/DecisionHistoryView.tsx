import { useMemo, useState } from 'react';
import { Download, FolderOpen, Search, Trash2 } from 'lucide-react';
import { formatDateID, getStatusLabelID } from '../lib/formatters';
import type { DecisionCase, DecisionStatus } from '../types/decisiondesk';

interface DecisionHistoryViewProps {
  cases: DecisionCase[];
  onOpenCase: (caseId: string) => void;
  onDeleteCase: (caseId: string) => Promise<void>;
  onExportCasePdf: (caseId: string) => Promise<void>;
  onStartNewDecision: () => void;
}

const STATUS_FILTERS: { id: 'all' | DecisionStatus; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'draft', label: 'Draf' },
  { id: 'in_progress', label: 'Sedang Dianalisis' },
  { id: 'waiting_approval', label: 'Menunggu Persetujuan' },
  { id: 'approved', label: 'Disetujui' },
  { id: 'revised', label: 'Perlu Revisi' },
  { id: 'rejected', label: 'Ditolak' },
];

export function DecisionHistoryView({
  cases,
  onOpenCase,
  onDeleteCase,
  onExportCasePdf,
  onStartNewDecision,
}: DecisionHistoryViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | DecisionStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredCases = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q) &&
        !(c.businessContext?.businessName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [cases, statusFilter, searchTerm]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setBusyId(confirmDeleteId);
    try {
      await onDeleteCase(confirmDeleteId);
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari judul kasus atau bisnis..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {filteredCases.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-slate-900">Belum Ada Kasus Keputusan yang Sesuai</p>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Mulai alur Keputusan Baru atau ubah filter pencarian untuk melihat arsip keputusan bisnis Anda.
          </p>
          <button
            type="button"
            onClick={onStartNewDecision}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Buat Keputusan Baru
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="text-left font-medium px-5 py-3.5">Kasus Keputusan</th>
                  <th className="text-left font-medium px-4 py-3.5">Kategori</th>
                  <th className="text-left font-medium px-4 py-3.5">Prioritas</th>
                  <th className="text-right font-medium px-4 py-3.5">Langkah</th>
                  <th className="text-left font-medium px-4 py-3.5">Status</th>
                  <th className="text-left font-medium px-4 py-3.5">Diperbarui</th>
                  <th className="text-right font-medium px-5 py-3.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{c.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.businessContext?.businessName || 'Profil usaha'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">{c.category}</td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-800">{c.priority}</td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-xs text-slate-700">
                      {c.currentStep}/10
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-800">
                      {getStatusLabelID(c.status)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 font-mono-tabular">
                      {formatDateID(c.updatedAt || c.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => c.id && onOpenCase(c.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Buka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => c.id && onExportCasePdf(c.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
                          title="Ekspor Laporan PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => c.id && setConfirmDeleteId(c.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          aria-label={`Hapus kasus ${c.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inline Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Hapus Kasus Keputusan?</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Seluruh data analisis, diagnosis, alternatif SAW, rekomendasi, dan rencana aksi yang terkait dengan kasus ini akan dihapus permanen.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                disabled={Boolean(busyId)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(busyId)}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
              >
                {busyId ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
