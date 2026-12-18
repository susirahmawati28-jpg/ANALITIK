import React, { useState } from 'react';
import { Building2, CheckCircle2, Plus, Save } from 'lucide-react';
import { formatRupiah } from '../lib/formatters';
import type { BusinessProfile, BusinessScale } from '../types/decisiondesk';

interface BusinessProfileViewProps {
  profiles: BusinessProfile[];
  onSaveProfile: (
    data: Omit<BusinessProfile, 'ownerUid' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
}

const EMPTY_FORM: Omit<BusinessProfile, 'ownerUid' | 'createdAt' | 'updatedAt'> = {
  businessName: '',
  industry: '',
  scale: 'Kecil',
  productsOrServices: '',
  targetMarket: '',
  businessGoals: '',
  budget: 0,
  constraints: '',
};

export function BusinessProfileView({ profiles, onSaveProfile }: BusinessProfileViewProps) {
  const [form, setForm] = useState(profiles[0] ? { ...profiles[0] } : { ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSelectProfile = (p: BusinessProfile) => {
    setForm({ ...p });
    setSavedNotice(false);
  };

  const handleNewProfile = () => {
    setForm({ ...EMPTY_FORM });
    setSavedNotice(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.businessName.trim() || !form.industry.trim()) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile(form);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Saved Profiles List */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Daftar Profil Usaha</h2>
          <button
            type="button"
            onClick={handleNewProfile}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Baru</span>
          </button>
        </div>

        {profiles.length === 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed">
            Belum ada profil usaha tersimpan. Lengkapi formulir di sebelah kanan agar otomatis terisi saat membuat Keputusan Baru.
          </p>
        ) : (
          <div className="space-y-2.5">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectProfile(p)}
                className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  form.id === p.id
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                  <p className="text-sm font-semibold text-slate-900 truncate">{p.businessName}</p>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {p.industry} · Skala {p.scale} · Anggaran {formatRupiah(p.budget)}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {form.id ? 'Perbarui Profil Bisnis' : 'Buat Profil Bisnis Baru'}
            </h2>
            <p className="text-xs text-slate-500">
              Konteks usaha ini digunakan agen AI untuk menyesuaikan rekomendasi dan batas anggaran Anda.
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Tersimpan
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Bisnis *
            </label>
            <input
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              placeholder="Contoh: Kopi Nusantara Roastery"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Industri / Bidang Usaha *
            </label>
            <input
              type="text"
              required
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              placeholder="Contoh: Kuliner / F&B, Ritel Fashion, Jasa"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Skala Usaha</label>
            <select
              value={form.scale}
              onChange={(e) => setForm({ ...form, scale: e.target.value as BusinessScale })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="Mikro">Mikro</option>
              <option value="Kecil">Kecil</option>
              <option value="Menengah">Menengah</option>
              <option value="Korporasi">Korporasi</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Anggaran Tersedia (Rp)
            </label>
            <input
              type="number"
              min={0}
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Produk atau Layanan Utama
          </label>
          <textarea
            rows={2}
            value={form.productsOrServices}
            onChange={(e) => setForm({ ...form, productsOrServices: e.target.value })}
            placeholder="Sebutkan produk/layanan unggulan beserta kisaran harga"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Target Pasar</label>
            <textarea
              rows={2}
              value={form.targetMarket}
              onChange={(e) => setForm({ ...form, targetMarket: e.target.value })}
              placeholder="Segmen pelanggan utama, lokasi, dan daya beli"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tujuan Bisnis</label>
            <textarea
              rows={2}
              value={form.businessGoals}
              onChange={(e) => setForm({ ...form, businessGoals: e.target.value })}
              placeholder="Target pertumbuhan omzet, margin, atau efisiensi"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Kendala Bisnis &amp; Batasan Operasional
          </label>
          <textarea
            rows={2}
            value={form.constraints}
            onChange={(e) => setForm({ ...form, constraints: e.target.value })}
            placeholder="Keterbatasan jumlah staf, kapasitas produksi, modal kerja, atau saluran pemasaran"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Profil Bisnis'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
