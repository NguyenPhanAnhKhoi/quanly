import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FolderKanban,
  Moon,
  NotebookPen,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { BrandMark } from '../common/BrandMark';

interface MiniFeature {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

const MINI_FEATURES: MiniFeature[] = [
  {
    id: 'smart-notes',
    title: 'Smart Notes',
    description: 'Ghi chú tự do, phân tích và xuất báo cáo.',
    icon: NotebookPen,
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'project-management',
    title: 'Quản lý Dự án',
    description: 'Theo dõi tiến độ qua Kanban, Lịch, Timeline.',
    icon: FolderKanban,
    accentClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'ai-assistant',
    title: 'Trợ lý AI',
    description: 'Hỏi đáp dữ liệu thật, duyệt trước khi lưu.',
    icon: Sparkles,
    accentClass: 'text-violet-600 dark:text-violet-400',
  },
];

function GoogleIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

function SpotlightCard({ item, index }: { item: MiniFeature; index: number }) {
  const Icon = item.icon;
  const [coords, setCoords] = useState({ x: 0, y: 0, active: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <div
      style={{ animationDelay: `${300 + index * 90}ms` }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCoords((prev) => ({ ...prev, active: false }))}
      className="animate-auth-reveal group relative rounded-2xl p-[1px] transition-transform duration-200 hover:-translate-y-1"
    >
      {/* Dynamic border spotlight tracking cursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
        style={{
          opacity: coords.active ? 1 : 0,
          background: `radial-gradient(220px circle at ${coords.x}px ${coords.y}px, rgba(96, 165, 250, 0.78), rgba(129, 140, 248, 0.36) 45%, transparent 72%)`,
        }}
      />

      {/* Frosted glass card body */}
      <div className="relative h-full rounded-[15px] px-5 py-4 bg-white/75 dark:bg-[#0B1020]/75 backdrop-blur-md border border-slate-200/90 dark:border-white/[0.08] overflow-hidden text-left shadow-[0_8px_30px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.45)]">
        {/* Soft inner ambient glow under cursor */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: coords.active ? 1 : 0,
            background: `radial-gradient(200px circle at ${coords.x}px ${coords.y}px, rgba(59, 130, 246, 0.14), transparent 70%)`,
          }}
        />
        <div className="relative z-10 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center shrink-0">
            <Icon className={`w-4 h-4 ${item.accentClass}`} />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {item.title}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {item.description}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthScreen() {
  const { signInWithGoogle, authError, theme, toggleTheme } = useApp();
  const [copiedDomain, setCopiedDomain] = useState(false);

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard API may be restricted in some browser contexts
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col bg-[#F8FAFC] dark:bg-[#05070E] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Subtle Dot Grid Pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 auth-dot-grid [mask-image:radial-gradient(ellipse_75%_65%_at_50%_45%,#000_55%,transparent_100%)]"
      />

      {/* Slowly Drifting Ambient Aurora Mesh Glows */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-aurora-1 absolute -top-28 left-1/2 -translate-x-[68%] w-[560px] h-[420px] rounded-full bg-blue-500/20 dark:bg-blue-600/22 blur-[120px]" />
        <div className="animate-aurora-2 absolute top-[18%] right-[-8%] w-[520px] h-[420px] rounded-full bg-indigo-500/18 dark:bg-indigo-600/24 blur-[130px]" />
        <div className="animate-aurora-3 absolute -bottom-32 left-[18%] w-[480px] h-[360px] rounded-full bg-cyan-400/16 dark:bg-cyan-500/16 blur-[120px]" />
      </div>

      {/* Minimalist Top Navbar */}
      <header className="relative z-20 w-full">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="inline-flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
            <BrandMark className="w-7 h-7 shrink-0" />
            <span>AI Project Hub</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-white/75 dark:bg-white/[0.04] backdrop-blur-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/[0.08] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="relative w-4 h-4 flex items-center justify-center">
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </span>
            <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
          </button>
        </div>
      </header>

      {/* Single-Screen Centered Hero */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-8 py-4 sm:py-6">
        <div className="w-full max-w-4xl mx-auto flex flex-col items-center text-center">
          {/* Luminous Running-Border Badge */}
          <div
            style={{ animationDelay: '30ms' }}
            className="animate-auth-reveal relative inline-flex rounded-full p-[1px] overflow-hidden mb-5 sm:mb-6"
          >
            <span
              aria-hidden="true"
              className="animate-badge-beam absolute inset-[-180%] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,rgba(56,189,248,0.85)_20%,rgba(129,140,248,0.9)_35%,transparent_55%,transparent_100%)]"
            />
            <span className="relative inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium bg-white/92 dark:bg-[#0A0F1E]/95 text-slate-700 dark:text-slate-200 backdrop-blur-md border border-slate-200/60 dark:border-white/[0.06]">
              Personal Workspace · Gemini AI
            </span>
          </div>

          {/* Concise Gradient Display Headline */}
          <h1
            style={{ animationDelay: '100ms' }}
            className="animate-auth-reveal font-display text-[2.25rem] sm:text-[3.35rem] lg:text-[3.9rem] font-bold tracking-tight leading-[1.12] max-w-3xl bg-gradient-to-b from-slate-950 via-slate-800 to-blue-700 dark:from-white dark:via-blue-100 dark:to-indigo-300 bg-clip-text text-transparent pb-1"
          >
            Không gian điều hành dự án cá nhân.
          </h1>

          {/* Single Short Subtitle (< 15 words) */}
          <p
            style={{ animationDelay: '170ms' }}
            className="animate-auth-reveal mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl text-balance leading-relaxed"
          >
            Ghi chú nhanh, quản lý tiến độ và tổng hợp báo cáo thông minh với AI.
          </p>

          {/* Prominent Primary Google Sign-In Button with Shimmer + Glow + Press */}
          <div style={{ animationDelay: '240ms' }} className="animate-auth-reveal mt-6 sm:mt-7">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="btn-shimmer-trigger group relative inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-xl font-display text-sm sm:text-[15px] font-semibold text-white bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-600 border border-blue-400/35 shadow-[0_0_32px_rgba(37,99,235,0.42),0_10px_24px_rgba(15,23,42,0.22)] hover:shadow-[0_0_44px_rgba(59,130,246,0.62),0_12px_28px_rgba(15,23,42,0.28)] active:scale-95 transition-all duration-200 overflow-hidden whitespace-nowrap cursor-pointer"
            >
              {/* Shimmer sheen sweep */}
              <span
                aria-hidden="true"
                className="btn-shimmer-bar pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
              />
              <span className="relative z-10 w-6 h-6 rounded-md bg-white flex items-center justify-center shadow-xs shrink-0">
                <GoogleIcon className="w-4 h-4" />
              </span>
              <span className="relative z-10">Đăng nhập với Google</span>
            </button>
          </div>

          {authError && (
            <div
              role="alert"
              className="mt-5 max-w-xl w-full px-4 py-3.5 rounded-2xl border border-red-300/70 dark:border-red-500/30 bg-red-50/92 dark:bg-red-950/45 backdrop-blur-md text-left shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs sm:text-sm font-semibold text-red-800 dark:text-red-200">
                    {authError.title}
                  </p>
                  <p className="text-xs text-red-700/90 dark:text-red-300/90 leading-relaxed">
                    {authError.message}
                  </p>
                  {authError.domainToAuthorize && (
                    <div className="pt-1.5 flex flex-wrap items-center gap-2">
                      <code className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-black/35 border border-red-200 dark:border-red-500/30 text-[11px] font-mono text-red-900 dark:text-red-100 break-all">
                        {authError.domainToAuthorize}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyDomain(authError.domainToAuthorize!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 dark:bg-white/[0.08] border border-red-200 dark:border-white/15 text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
                      >
                        {copiedDomain ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Đã sao chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tên miền</span>
                          </>
                        )}
                      </button>
                      {authError.consoleUrl && (
                        <a
                          href={authError.consoleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-[11px] font-medium text-white transition-colors"
                        >
                          <span>Mở Firebase Auth</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3 Minimalist Horizontal Bento Cards with Spotlight Hover */}
          <div className="mt-9 sm:mt-12 w-full grid grid-cols-1 md:grid-cols-3 gap-4">
            {MINI_FEATURES.map((item, idx) => (
              <SpotlightCard key={item.id} item={item} index={idx} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
