import React, { useEffect, useState } from 'react';
import {
  User,
  Copy,
  Check,
  Sun,
  Moon,
  LayoutGrid,
  Download,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { DEFAULT_DASHBOARD_WIDGETS } from '../../types/models';

const WIDGET_LABELS: Record<string, { title: string; desc: string }> = {
  kpis: {
    title: 'Chỉ số tổng quan (KPI)',
    desc: 'Tổng số dự án, dự án hoạt động, nhiệm vụ hoàn thành / đang làm / quá hạn.',
  },
  progress_chart: {
    title: 'Biểu đồ tiến độ theo thời gian',
    desc: 'Thống kê nhiệm vụ tạo mới, hoàn thành và quá hạn theo ngày, tuần, tháng.',
  },
  recent_notes: {
    title: 'Ghi chú thông minh gần đây',
    desc: 'Truy cập nhanh các ghi chú mới nhất trong Smart Notes.',
  },
  recent_docs: {
    title: 'Tài liệu mới được tạo',
    desc: 'Danh sách tài liệu mới lưu hoặc chuyển đổi từ ghi chú.',
  },
  upcoming_schedule: {
    title: 'Lịch công việc sắp tới',
    desc: 'Các nhiệm vụ sắp đến hạn cần ưu tiên xử lý.',
  },
  alerts: {
    title: 'Thông báo & Cảnh báo quan trọng',
    desc: 'Cảnh báo nhiệm vụ quá hạn và thông báo chưa đọc.',
  },
};

export function SettingsView() {
  const {
    user,
    profile,
    theme,
    toggleTheme,
    logout,
    projects,
    milestones,
    tasks,
    smartNotes,
    noteAnalyses,
    documents,
    reports,
    notifications,
    updateDashboardWidgets,
    updateProfileName,
    pushToast,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  const activeWidgets = profile?.dashboardWidgets?.length
    ? profile.dashboardWidgets
    : DEFAULT_DASHBOARD_WIDGETS;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) {
      pushToast('error', 'Tên hiển thị không được để trống.');
      return;
    }
    setSavingName(true);
    try {
      await updateProfileName(clean);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể cập nhật tên hiển thị.');
    } finally {
      setSavingName(false);
    }
  };

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      pushToast('success', 'Đã sao chép mã định danh (UID) của bạn.');
      window.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      pushToast('error', 'Trình duyệt không cho phép sao chép tự động. Hãy bôi đen UID để sao chép.');
    }
  };

  const handleToggleWidget = async (widgetId: string) => {
    const exists = activeWidgets.includes(widgetId);
    if (exists && activeWidgets.length === 1) {
      pushToast('info', 'Cần giữ lại ít nhất 1 khối hiển thị trên Bảng tổng quan.');
      return;
    }
    const next = exists
      ? activeWidgets.filter((id) => id !== widgetId)
      : [...activeWidgets, widgetId];
    try {
      await updateDashboardWidgets(next);
      pushToast('success', 'Đã cập nhật bố cục Bảng tổng quan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu tùy chỉnh Dashboard.');
    }
  };

  const handleResetWidgets = async () => {
    try {
      await updateDashboardWidgets(DEFAULT_DASHBOARD_WIDGETS);
      pushToast('success', 'Đã khôi phục toàn bộ khối mặc định của Bảng tổng quan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể khôi phục mặc định.');
    }
  };

  const handleExportJsonBackup = () => {
    const backupPayload = {
      exportedAt: new Date().toISOString(),
      application: 'AI Project Hub',
      account: {
        uid: user?.uid || '',
        displayName: profile?.displayName || user?.displayName || '',
        email: profile?.email || user?.email || '',
      },
      summary: {
        projects: projects.length,
        milestones: milestones.length,
        tasks: tasks.length,
        smartNotes: smartNotes.length,
        noteAnalyses: noteAnalyses.length,
        documents: documents.length,
        reports: reports.length,
        notifications: notifications.length,
      },
      data: {
        projects,
        milestones,
        tasks,
        smartNotes,
        noteAnalyses,
        documents,
        reports,
        notifications,
      },
    };

    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-project-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast('success', 'Đã tải xuống tệp sao lưu toàn bộ dữ liệu (.json).');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Cài đặt hệ thống & Tài khoản
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Quản lý hồ sơ cá nhân, giao diện Sáng/Tối, tùy biến Bảng tổng quan và sao lưu dữ liệu.
        </p>
      </div>

      {/* Account & Profile */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Hồ sơ người dùng
          </h2>
        </div>

        <form onSubmit={handleSaveName} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tên hiển thị
            </label>
            <input
              id="settings-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="settings-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email tài khoản Google
            </label>
            <input
              id="settings-email"
              type="email"
              disabled
              value={profile?.email || user?.email || ''}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 cursor-not-allowed"
            />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mã định danh người dùng (Firebase UID — dùng khi chia sẻ dự án nhóm)
              </span>
              <div className="mt-1 flex items-center gap-2">
                <code className="text-xs font-mono px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 break-all">
                  {user?.uid || 'Chưa xác định'}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUid ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingName}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shrink-0 self-start sm:self-end"
            >
              {savingName ? 'Đang lưu...' : 'Lưu tên hiển thị'}
            </button>
          </div>
        </form>
      </section>

      {/* Theme Appearance */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Giao diện Sáng / Tối
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Mặc định là giao diện Sáng tối giản. Tùy chọn của bạn được đồng bộ tự động theo tài khoản.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-950 self-start">
            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') toggleTheme();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Chế độ Sáng</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') toggleTheme();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-800 text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Chế độ Tối</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dashboard Widgets Customization */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tùy chỉnh Bảng tổng quan (Dashboard)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetWidgets}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Khôi phục mặc định</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {DEFAULT_DASHBOARD_WIDGETS.map((widgetId) => {
            const info = WIDGET_LABELS[widgetId];
            const checked = activeWidgets.includes(widgetId);
            return (
              <label
                key={widgetId}
                className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleWidget(widgetId)}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {info?.title || widgetId}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {info?.desc}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Data Backup & Security */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Lưu trữ dữ liệu & Sao lưu toàn bộ
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Dự án', value: projects.length },
            { label: 'Công việc', value: tasks.length },
            { label: 'Ghi chú thông minh', value: smartNotes.length },
            { label: 'Tài liệu & Báo cáo', value: documents.length + reports.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            Mọi dữ liệu dự án được bảo vệ bởi phân quyền Cloud Firestore theo tài khoản và thành viên dự án. Bạn có thể tải bản sao lưu định dạng JSON bất kỳ lúc nào.
          </p>
          <button
            type="button"
            onClick={handleExportJsonBackup}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Tải bản sao lưu (.json)</span>
          </button>
        </div>
      </section>

      {/* Sign out */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <LogOut className="w-4 h-4" />
          <span>Đăng xuất khỏi tài khoản</span>
        </button>
      </div>
    </div>
  );
}
