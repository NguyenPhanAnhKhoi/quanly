import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  FolderPlus,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  DEFAULT_DASHBOARD_WIDGETS,
  NOTE_FOLDER_LABELS,
} from '../../types/models';
import {
  buildProgressSeries,
  calculateProjectProgress,
  formatDateVi,
  getTodayIso,
  isTaskDueSoon,
  isTaskOverdue,
} from '../../utils/projectMetrics';
import { EmptyState, Modal } from '../../components/common/UiPrimitives';

const WIDGET_META: Record<string, string> = {
  kpis: 'Chỉ số tổng quan dự án & công việc',
  progress_chart: 'Biểu đồ thống kê tiến độ (Ngày / Tuần / Tháng)',
  recent_notes: 'Ghi chú thông minh gần đây',
  recent_docs: 'Tài liệu mới được tạo',
  upcoming_schedule: 'Lịch công việc sắp tới',
  alerts: 'Thông báo và cảnh báo quan trọng',
};

const CARD_SURFACE =
  'rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.04)]';

export function DashboardView() {
  const {
    profile,
    theme,
    projects,
    tasks,
    smartNotes,
    documents,
    notifications,
    selectedProjectId,
    setActiveTab,
    setQuickNoteOpen,
    updateDashboardWidgets,
    pushToast,
  } = useApp();

  const [chartRange, setChartRange] = useState<'day' | 'week' | 'month'>('week');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const activeWidgets = profile?.dashboardWidgets?.length
    ? profile.dashboardWidgets
    : DEFAULT_DASHBOARD_WIDGETS;

  const [draftWidgets, setDraftWidgets] = useState<string[]>(activeWidgets);

  const scopedProjects = useMemo(
    () => (selectedProjectId ? projects.filter((p) => p.id === selectedProjectId) : projects),
    [projects, selectedProjectId],
  );
  const scopedTasks = useMemo(
    () => (selectedProjectId ? tasks.filter((t) => t.projectId === selectedProjectId) : tasks),
    [tasks, selectedProjectId],
  );
  const scopedNotes = useMemo(
    () => (selectedProjectId ? smartNotes.filter((n) => n.projectId === selectedProjectId) : smartNotes),
    [smartNotes, selectedProjectId],
  );
  const scopedDocs = useMemo(
    () => (selectedProjectId ? documents.filter((d) => d.projectId === selectedProjectId) : documents),
    [documents, selectedProjectId],
  );

  const todayIso = getTodayIso();
  const progress = useMemo(() => calculateProjectProgress(scopedTasks), [scopedTasks]);
  const overdueTasks = useMemo(
    () => scopedTasks.filter((t) => isTaskOverdue(t, todayIso)),
    [scopedTasks, todayIso],
  );
  const upcomingTasks = useMemo(
    () =>
      scopedTasks
        .filter((t) => t.status !== 'DONE' && t.dueDate && t.dueDate >= todayIso)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
    [scopedTasks, todayIso],
  );
  const dueSoonTasks = useMemo(
    () => scopedTasks.filter((t) => isTaskDueSoon(t, todayIso, 3)),
    [scopedTasks, todayIso],
  );

  const activeProjectsCount = scopedProjects.filter((p) => p.status === 'active').length;
  const chartData = useMemo(
    () => buildProgressSeries(scopedTasks, chartRange, todayIso),
    [scopedTasks, chartRange, todayIso],
  );

  const handleOpenCustomize = () => {
    setDraftWidgets(activeWidgets);
    setCustomizeOpen(true);
  };

  const toggleWidgetInDraft = (id: string) => {
    setDraftWidgets((prev) => (prev.includes(id) ? prev.filter((w) => w !== id) : [...prev, id]));
  };

  const moveWidget = (id: string, dir: -1 | 1) => {
    setDraftWidgets((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSaveWidgets = async () => {
    if (draftWidgets.length === 0) {
      pushToast('error', 'Cần giữ lại ít nhất một khối hiển thị trên bảng tổng quan.');
      return;
    }
    await updateDashboardWidgets(draftWidgets);
    setCustomizeOpen(false);
    pushToast('success', 'Đã lưu cấu hình bảng tổng quan.');
  };

  const renderWidget = (widgetId: string) => {
    if (widgetId === 'kpis') {
      const metrics = [
        {
          label: 'Tổng số dự án',
          value: scopedProjects.length,
          sub: `${activeProjectsCount} đang hoạt động`,
        },
        {
          label: 'Tổng số nhiệm vụ',
          value: progress.total,
          sub: `Hoàn thành ${progress.percent}%`,
          progressBar: progress.percent,
        },
        {
          label: 'Đã hoàn thành',
          value: progress.done,
          sub: 'Trạng thái DONE',
          tone: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          label: 'Đang thực hiện',
          value: progress.inProgress + progress.review,
          sub: `${progress.inProgress} đang làm · ${progress.review} duyệt`,
          tone: 'text-amber-600 dark:text-amber-400',
        },
        {
          label: 'Nhiệm vụ quá hạn',
          value: overdueTasks.length,
          sub: `${dueSoonTasks.length} sắp đến hạn (3 ngày)`,
          tone: overdueTasks.length > 0 ? 'text-red-600 dark:text-red-400' : undefined,
        },
        {
          label: 'Smart Notes & Kho',
          value: scopedNotes.length,
          sub: `${scopedDocs.length} tài liệu đã lưu`,
        },
      ];
      return (
        <section key="kpis" className="lg:col-span-12 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {metrics.map((m) => (
            <div key={m.label} className={`${CARD_SURFACE} p-4 sm:p-5 flex flex-col justify-between`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{m.label}</p>
              <p
                className={`mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums ${
                  m.tone || 'text-slate-950 dark:text-white'
                }`}
              >
                {m.value}
              </p>
              {typeof m.progressBar === 'number' && (
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${m.progressBar}%` }}
                  />
                </div>
              )}
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">{m.sub}</p>
            </div>
          ))}
        </section>
      );
    }

    if (widgetId === 'progress_chart') {
      return (
        <section key="progress_chart" className={`lg:col-span-12 ${CARD_SURFACE} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Thống kê tiến độ nhiệm vụ
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Dữ liệu tổng hợp thực tế theo thời gian</span>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 dark:text-blue-400 font-medium">Tạo mới</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Hoàn thành</span>
                <span className="text-red-600 dark:text-red-400 font-medium">Quá hạn</span>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              {(
                [
                  { id: 'day', label: 'Ngày' },
                  { id: 'week', label: 'Tuần' },
                  { id: 'month', label: 'Tháng' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartRange(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    chartRange === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {scopedTasks.length === 0 ? (
            <EmptyState
              title="Chưa có dữ liệu tiến độ"
              description="Tạo dự án và thêm công việc đầu tiên để biểu đồ tiến độ theo ngày, tuần, tháng tự động cập nhật."
              actionLabel="Đi tới Quản lý công việc"
              onAction={() => setActiveTab('tasks')}
            />
          ) : (
            <div className="h-68 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#334155' : '#cbd5e1'} opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: theme === 'dark' ? '1px solid #334155' : '1px solid #e2e8f0',
                      backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                      color: theme === 'dark' ? '#f8fafc' : '#0f172a',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="created" name="Tạo mới" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completed" name="Hoàn thành" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="overdue" name="Quá hạn" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      );
    }

    if (widgetId === 'recent_notes') {
      const recent = scopedNotes.slice(0, 5);
      return (
        <section key="recent_notes" className={`lg:col-span-6 ${CARD_SURFACE} p-5 sm:p-6 flex flex-col`}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Ghi chú gần đây
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('smart-notes')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <span>Mở Smart Notes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recent.length === 0 ? (
            <EmptyState
              title="Chưa có ghi chú nào"
              description="Ghi nhanh biên bản họp, ý tưởng hay đầu việc phát sinh để AI phân tích và chuyển thành báo cáo."
              actionLabel="Tạo ghi chú nhanh"
              onAction={() => setQuickNoteOpen(true)}
            />
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {recent.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setActiveTab('smart-notes')}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2.5 -mx-2.5 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {note.title || 'Ghi chú chưa đặt tiêu đề'}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                    {note.rawContent || 'Chưa có nội dung'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {NOTE_FOLDER_LABELS[note.folder]} · {formatDateVi(note.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (widgetId === 'recent_docs') {
      const recent = scopedDocs.slice(0, 5);
      return (
        <section key="recent_docs" className={`lg:col-span-6 ${CARD_SURFACE} p-5 sm:p-6 flex flex-col`}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Tài liệu mới được tạo
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <span>Kho tài liệu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recent.length === 0 ? (
            <EmptyState
              title="Kho tài liệu đang trống"
              description="Bạn có thể tải tài liệu lên hoặc biến Smart Notes thành báo cáo chuyên nghiệp và lưu tại đây."
              actionLabel="Đi tới Kho tài liệu"
              onAction={() => setActiveTab('documents')}
            />
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {recent.map((docItem) => (
                <button
                  key={docItem.id}
                  type="button"
                  onClick={() => setActiveTab('documents')}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2.5 -mx-2.5 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {docItem.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {docItem.docType} · Phiên bản v{docItem.currentVersion} · {formatDateVi(docItem.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (widgetId === 'upcoming_schedule') {
      return (
        <section key="upcoming_schedule" className={`lg:col-span-6 ${CARD_SURFACE} p-5 sm:p-6 flex flex-col`}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Lịch công việc sắp tới
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <span>Xem lịch đầy đủ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {upcomingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Chưa có nhiệm vụ nào có hạn hoàn thành trong thời gian tới.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {upcomingTasks.map((t) => (
                <div key={t.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{t.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {t.projectName || 'Dự án'} · {t.assigneeName || 'Chưa giao'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {formatDateVi(t.dueDate)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (widgetId === 'alerts') {
      const unreadNotifs = notifications.filter((n) => !n.isRead).slice(0, 4);
      return (
        <section key="alerts" className={`lg:col-span-6 ${CARD_SURFACE} p-5 sm:p-6 flex flex-col`}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Thông báo & Cảnh báo quan trọng
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Quản lý thông báo
            </button>
          </div>
          {overdueTasks.length === 0 && dueSoonTasks.length === 0 && unreadNotifs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Hiện chưa có cảnh báo quá hạn hoặc thông báo mới nào.
            </p>
          ) : (
            <div className="space-y-2.5 text-sm">
              {overdueTasks.slice(0, 4).map((t) => (
                <div
                  key={`ov_${t.id}`}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-red-200/90 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-red-800 dark:text-red-300 truncate">
                      Quá hạn: {t.title}
                    </p>
                    <p className="text-xs text-red-700/80 dark:text-red-400 mt-0.5">
                      Hạn {formatDateVi(t.dueDate)} · {t.assigneeName || 'Chưa giao'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tasks')}
                    className="text-xs font-semibold text-red-700 dark:text-red-300 hover:underline shrink-0"
                  >
                    Xem
                  </button>
                </div>
              ))}
              {dueSoonTasks.slice(0, 3).map((t) => (
                <div
                  key={`ds_${t.id}`}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-200/90 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-amber-800 dark:text-amber-300 truncate">
                      Sắp đến hạn: {t.title}
                    </p>
                    <p className="text-xs text-amber-700/80 dark:text-amber-400 mt-0.5">
                      Hạn {formatDateVi(t.dueDate)} · {t.projectName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tasks')}
                    className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline shrink-0"
                  >
                    Xem
                  </button>
                </div>
              ))}
              {unreadNotifs.map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80"
                >
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Trung tâm điều hành · Dữ liệu thời gian thực
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Tổng quan hệ thống
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Theo dõi dự án, tiến độ công việc, Smart Notes và cảnh báo quan trọng từ dữ liệu thực tế.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('ai-assistant')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Trợ lý AI</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCustomize}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Tùy chỉnh</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('projects')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>{projects.length === 0 ? 'Tạo dự án đầu tiên' : 'Quản lý dự án'}</span>
          </button>
        </div>
      </div>

      {/* 12-Column Executive Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {activeWidgets.map((wId) => renderWidget(wId))}
      </div>

      <Modal
        open={customizeOpen}
        title="Tùy chỉnh hiển thị Dashboard"
        onClose={() => setCustomizeOpen(false)}
        maxWidth="max-w-lg"
      >
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
          Bật/tắt và thay đổi thứ tự các khối thông tin trên trang Tổng quan. Cấu hình được lưu theo tài khoản của bạn.
        </p>
        <div className="space-y-2">
          {Object.keys(WIDGET_META).map((id) => {
            const enabled = draftWidgets.includes(id);
            const idx = draftWidgets.indexOf(id);
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <label className="flex items-center gap-3 text-sm text-slate-800 dark:text-slate-200 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleWidgetInDraft(id)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{WIDGET_META[id]}</span>
                </label>
                {enabled && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx <= 0}
                      onClick={() => moveWidget(id, -1)}
                      aria-label={`Đưa ${WIDGET_META[id]} lên trên`}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx >= draftWidgets.length - 1}
                      onClick={() => moveWidget(id, 1)}
                      aria-label={`Đưa ${WIDGET_META[id]} xuống dưới`}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setCustomizeOpen(false)}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSaveWidgets}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Lưu bố cục
          </button>
        </div>
      </Modal>
    </div>
  );
}
