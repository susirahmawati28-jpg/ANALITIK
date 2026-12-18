import React, { useState } from 'react';
import { CheckCircle2, Download, ShieldCheck, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types/decisiondesk';

interface SettingsViewProps {
  userProfile: UserProfile | null;
  onUpdateProfile: (updates: {
    displayName: string;
    businessRole: string;
    privacyConsent: boolean;
  }) => Promise<void>;
  onExportAllData: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export function SettingsView({
  userProfile,
  onUpdateProfile,
  onExportAllData,
  onDeleteAllData,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [businessRole, setBusinessRole] = useState(
    userProfile?.businessRole || 'Pemilik Bisnis / Pengambil Keputusan',
  );
  const [privacyConsent, setPrivacyConsent] = useState(userProfile?.privacyConsent ?? true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await onUpdateProfile({ displayName, businessRole, privacyConsent });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExportAllData();
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAllData();
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Account Profile */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Informasi Akun Pengguna</h2>
            <p className="text-xs text-slate-500">Email terverifikasi: {userProfile?.email}</p>
          </div>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Disimpan
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Peran di Usaha</label>
            <input
              type="text"
              required
              value={businessRole}
              onChange={(e) => setBusinessRole(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-600 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={privacyConsent}
            onChange={(e) => setPrivacyConsent(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          <span>
            Saya menyetujui pemrosesan konteks bisnis dan ringkasan dataset tervalidasi untuk menghasilkan analisis pendukung keputusan di DecisionDesk.
          </span>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Akun'}
          </button>
        </div>
      </form>

      {/* Privacy & AI Disclosure */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Pemberitahuan Privasi, Keamanan &amp; Transparansi AI
          </h2>
        </div>

        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            <strong className="text-slate-900">Kepemilikan Data:</strong> Seluruh profil usaha, kasus keputusan, pratinjau dataset, dan rekomendasi disimpan secara terisolasi berdasarkan identitas pengguna terautentikasi (<code className="font-mono-tabular">auth.uid</code>). Pengguna lain tidak dapat melihat atau mengakses dokumen Anda.
          </p>
          <p>
            <strong className="text-slate-900">Pemrosesan AI &amp; Kunci API:</strong> Permintaan analisis AI diproses melalui server aplikasi yang memverifikasi token sesi Anda. Kunci API AI tidak pernah disimpan atau dikirim ke kode peramban (frontend).
          </p>
          <p>
            <strong className="text-slate-900">Transparansi Sumber Informasi:</strong> DecisionDesk membedakan dengan jelas antara data bisnis aktual (dari CSV/XLSX Anda), input konteks pengguna, perhitungan matematis deterministik (validasi data &amp; SAW), interpretasi agen AI, serta data contoh ilustratif.
          </p>
        </div>
      </div>

      {/* Data Portability & Deletion */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Ekspor &amp; Penghapusan Data</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Anda memiliki kendali penuh untuk mengunduh salinan seluruh data keputusan Anda dalam format JSON atau menghapus seluruh catatan bisnis Anda dari basis data.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Menyiapkan Ekspor...' : 'Ekspor Seluruh Data (JSON)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-800 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Hapus Seluruh Data Saya</span>
          </button>
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Hapus Seluruh Data DecisionDesk Anda?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tindakan ini akan menghapus permanen seluruh profil usaha, kasus keputusan, hasil analisis, diagnosis, alternatif SAW, rekomendasi, rencana aksi, dan log agen milik akun Anda. Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Semua Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
