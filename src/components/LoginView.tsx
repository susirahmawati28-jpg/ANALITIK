import { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

export function LoginView() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela login ditutup sebelum proses selesai. Silakan coba kembali.');
      } else {
        setError(`Gagal masuk: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-9 h-9 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-5 h-5 text-teal-400" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M4 18V6l8 5 8-5v12" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 18l8-4 8 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="font-display text-xl font-bold tracking-tight text-slate-900">
                DecisionDesk
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-4">
              Sistem Analitik Bisnis &amp; Pendukung Keputusan Berbasis Bukti
            </h1>
            <p className="text-slate-600 text-base leading-relaxed mb-8">
              Ubah data penjualan dan masalah usaha Anda menjadi diagnosis yang jelas, evaluasi alternatif strategi dengan metode SAW, analisis risiko, dan rencana aksi yang dapat dipertanggungjawabkan.
            </p>

            <div className="space-y-3.5 mb-8">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-700">
                  Validasi dataset CSV &amp; XLSX otomatis beserta peringatan data kosong, duplikat, dan keterbatasan metrik.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-700">
                  Perbandingan strategi objektif dengan matriks Simple Additive Weighting (SAW) dan analisis 3 skenario.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <p className="text-sm text-slate-700">
                  Kendali penuh di tangan pemilik bisnis: perubahan harga atau anggaran selalu memerlukan persetujuan eksplisit Anda.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-6 border-t border-slate-200">
            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-medium text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Menghubungkan Akun...' : 'Masuk dengan Akun Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Data privat terisolasi per pengguna
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                Kunci AI hanya diproses di server
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[260px] bg-slate-900">
          {!imgError ? (
            <img
              src="/src/assets/images/executive_analytics_desk_1797572785906.jpg"
              alt="Ruang kerja analitik manajemen DecisionDesk"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 p-8 flex flex-col justify-end text-white">
              <p className="font-display text-lg font-semibold">DecisionDesk Indonesia</p>
              <p className="text-sm text-slate-300 mt-1">
                Alur keputusan terstruktur untuk UMKM dan manajer bisnis.
              </p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex flex-col justify-end p-6 text-white">
            <p className="text-xs font-medium text-teal-300 tracking-wide mb-1">
              Alur Keputusan Terintegrasi
            </p>
            <p className="text-sm text-slate-100 leading-relaxed">
              Masalah Bisnis → Data → Diagnosis → Alternatif Strategi → Risiko → SAW → Rekomendasi → Rencana Aksi
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
