import React, { useState } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  GitBranchPlus,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  X,
} from 'lucide-react';
import type { AppRoute } from '../types/decisiondesk';

interface SidebarLayoutProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onStartNewDecision: () => void;
  userEmail: string;
  userDisplayName: string;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new_decision', label: 'Keputusan Baru', icon: GitBranchPlus },
  { id: 'history', label: 'Riwayat Keputusan', icon: History },
  { id: 'analytics', label: 'Analitik Bisnis', icon: BarChart3 },
  { id: 'ai_agents', label: 'AI Agents', icon: Bot },
  { id: 'business_profile', label: 'Profil Bisnis', icon: Building2 },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

const ROUTE_TITLES: Record<AppRoute, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Eksekutif',
    subtitle: 'Ringkasan keputusan aktif, prioritas dampak, asisten AI, dan analisis skenario',
  },
  new_decision: {
    title: 'Alur Keputusan Baru',
    subtitle: 'Panduan 10 langkah berbasis bukti dari konteks bisnis hingga rencana aksi',
  },
  history: {
    title: 'Riwayat Keputusan',
    subtitle: 'Arsip kasus keputusan, status persetujuan, dan ekspor laporan PDF',
  },
  analytics: {
    title: 'Analitik Bisnis',
    subtitle: 'Validasi kualitas dataset, tren penjualan, profitabilitas, dan kinerja produk',
  },
  ai_agents: {
    title: 'Pemantauan AI Agents',
    subtitle: 'Transparansi eksekusi Orchestrator, 5 agen spesialis, dan aturan otonomi',
  },
  business_profile: {
    title: 'Profil Bisnis',
    subtitle: 'Identitas usaha, target pasar, anggaran, dan kendala operasional',
  },
  settings: {
    title: 'Pengaturan & Privasi',
    subtitle: 'Informasi akun, keterbukaan pemrosesan AI, serta ekspor dan penghapusan data',
  },
};

export function SidebarLayout({
  activeRoute,
  onNavigate,
  onStartNewDecision,
  userEmail,
  userDisplayName,
  onSignOut,
  children,
}: SidebarLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentMeta = ROUTE_TITLES[activeRoute];

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[264px] shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-4 h-4 text-teal-400" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M4 18V6l8 5 8-5v12" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 18l8-4 8 4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                DecisionDesk
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{userDisplayName}</p>
            <p className="text-xs text-slate-500 truncate">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>DecisionDesk</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-700 font-medium truncate">{currentMeta.title}</span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{currentMeta.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartNewDecision}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>Keputusan Baru</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
