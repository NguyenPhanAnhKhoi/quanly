import React, { useState } from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  NotebookPen,
  Sparkles,
  Milestone,
  BarChart3,
  Files,
  CalendarDays,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  Plus,
  Bell,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { NavTab } from '../../types/models';
import { ToastStack, Modal } from '../common/UiPrimitives';
import { BrandMark } from '../common/BrandMark';
import { createSmartNote } from '../../services/firestoreService';

interface NavGroup {
  label: string;
  items: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Điều hành dự án',
    items: [
      { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
      { id: 'projects', label: 'Dự án', icon: FolderKanban },
      { id: 'tasks', label: 'Công việc', icon: CheckSquare },
      { id: 'roadmap', label: 'Lộ trình', icon: Milestone },
    ],
  },
  {
    label: 'Tri thức & Trợ lý AI',
    items: [
      { id: 'smart-notes', label: 'Ghi chú thông minh', icon: NotebookPen },
      { id: 'ai-assistant', label: 'Trợ lý AI', icon: Sparkles },
      { id: 'documents', label: 'Kho tài liệu', icon: Files },
      { id: 'reports', label: 'Báo cáo', icon: BarChart3 },
    ],
  },
  {
    label: 'Lịch trình & Hệ thống',
    items: [
      { id: 'calendar', label: 'Lịch & Thông báo', icon: CalendarDays },
      { id: 'settings', label: 'Cài đặt', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    profile,
    logout,
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    projects,
    tasks,
    smartNotes,
    documents,
    selectedProjectId,
    setSelectedProjectId,
    quickNoteOpen,
    setQuickNoteOpen,
    notifications,
    toasts,
    dismissToast,
    pushToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickProjectId, setQuickProjectId] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeNav = ALL_NAV_ITEMS.find((item) => item.id === activeTab);
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const navCounts: Partial<Record<NavTab, number>> = {
    projects: projects.length,
    tasks: selectedProjectId
      ? tasks.filter((t) => t.projectId === selectedProjectId).length
      : tasks.length,
    'smart-notes': selectedProjectId
      ? smartNotes.filter((n) => n.projectId === selectedProjectId).length
      : smartNotes.length,
    documents: selectedProjectId
      ? documents.filter((d) => d.projectId === selectedProjectId).length
      : documents.length,
    calendar: unreadCount,
  };

  const displayName = profile?.displayName || user?.displayName || 'Người dùng';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!quickBody.trim()) {
      pushToast('error', 'Vui lòng nhập nội dung ghi chú nhanh.');
      return;
    }
    setQuickSaving(true);
    try {
      const linkedProj = projects.find((p) => p.id === quickProjectId);
      await createSmartNote({
        ownerId: user.uid,
        projectId: linkedProj ? linkedProj.id : '',
        folder: linkedProj ? 'project' : 'personal',
        title: quickTitle.trim() || `Ghi chú nhanh ${new Date().toLocaleDateString('vi-VN')}`,
        rawContent: quickBody.trim(),
        tags: [],
        attachments: [],
        memberUids: linkedProj ? linkedProj.memberUids : [user.uid],
      });
      setQuickTitle('');
      setQuickBody('');
      setQuickProjectId('');
      setQuickNoteOpen(false);
      setActiveTab('smart-notes');
      pushToast('success', 'Đã lưu ghi chú nhanh vào Trung tâm Smart Notes.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu ghi chú nhanh.');
    } finally {
      setQuickSaving(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Lockup */}
      <div className="h-15 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            setMobileMenuOpen(false);
          }}
          className="inline-flex items-center gap-2.5 font-display text-[15px] font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap"
        >
          <BrandMark className="w-7 h-7 shrink-0" />
          <span>AI Project Hub</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Project Workspace Scope Switcher */}
      <div className="px-3.5 pt-3.5 pb-2">
        <label htmlFor="sidebar-project-select" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">
          Phạm vi không gian làm việc
        </label>
        <select
          id="sidebar-project-select"
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        >
          <option value="">Tất cả dự án ({projects.length})</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="Điều hướng chính">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const count = navCounts[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 text-[13.5px] font-medium rounded-lg transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-800/90 text-slate-950 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/90 dark:ring-slate-700/80'
                        : 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof count === 'number' && count > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/80 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {initials || 'U'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {profile?.email || user?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chế độ Sáng' : 'Chế độ Tối'}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Đăng xuất"
              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-66 lg:fixed lg:inset-y-0 border-r border-slate-200/90 dark:border-slate-800/80 bg-[#F1F5F9]/75 dark:bg-[#0D1320] z-30 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#F8FAFC] dark:bg-[#0D1320] border-r border-slate-200 dark:border-slate-800 z-10 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Frame */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-66">
        <header className="sticky top-0 z-20 h-15 px-4 sm:px-6 lg:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#090D16]/85 backdrop-blur-md flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">Không gian</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-950 dark:text-white truncate">
                {activeNav?.label || 'Tổng quan'}
              </span>
              {selectedProject && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    /
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 truncate max-w-[160px] sm:max-w-xs">
                    {selectedProject.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              aria-label={`Thông báo (${unreadCount} chưa đọc)`}
              className="relative p-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-red-600 text-[10px] font-mono font-semibold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setQuickNoteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ghi chú nhanh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Quick Note Capture Modal */}
      <Modal
        open={quickNoteOpen}
        title="Ghi chú nhanh — Smart Notes"
        onClose={() => setQuickNoteOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveQuickNote} className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Ghi lại tự do bất kỳ ý tưởng, biên bản họp hay việc phát sinh nào. Bạn có thể dùng AI phân tích và chuyển thành báo cáo ngay sau khi lưu.
          </p>
          <div>
            <label htmlFor="quick-note-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tiêu đề (tùy chọn)
            </label>
            <input
              id="quick-note-title"
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Ví dụ: Họp nhóm phát triển sáng nay"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="quick-note-project" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Gắn dự án (tùy chọn)
            </label>
            <select
              id="quick-note-project"
              value={quickProjectId}
              onChange={(e) => setQuickProjectId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Ghi chú cá nhân (chưa gắn dự án)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="quick-note-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nội dung tự do
            </label>
            <textarea
              id="quick-note-body"
              rows={7}
              value={quickBody}
              onChange={(e) => setQuickBody(e.target.value)}
              placeholder="Nhập tự nhiên mọi thông tin, việc cần làm, người phụ trách hoặc hạn chót mà không cần trình bày cầu kỳ..."
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setQuickNoteOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={quickSaving}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {quickSaving ? 'Đang lưu...' : 'Lưu vào Smart Notes'}
            </button>
          </div>
        </form>
      </Modal>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
