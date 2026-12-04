import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Bell,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Trash2,
  Plus,
  Flag,
  Check,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  createNotificationItem,
  deleteNotificationItem,
  markNotificationRead,
} from '../../services/firestoreService';
import {
  formatDateTimeVi,
  formatDateVi,
  getTodayIso,
  isTaskDueSoon,
  isTaskOverdue,
} from '../../utils/projectMetrics';
import { EmptyState, Modal } from '../../components/common/UiPrimitives';
import type { NavTab, NotificationType } from '../../types/models';

type CalendarMode = 'month' | 'week' | 'day';

interface CalendarEvent {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  kind: 'task' | 'milestone';
  status: string;
  overdue: boolean;
  targetTab: NavTab;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getStartOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function CalendarView() {
  const {
    user,
    projects,
    tasks,
    milestones,
    notifications,
    selectedProjectId,
    setActiveTab,
    pushToast,
  } = useApp();

  const todayIso = getTodayIso();
  const [mode, setMode] = useState<CalendarMode>('month');
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderType, setReminderType] = useState<NotificationType>('deadline_soon');
  const [reminderProjectId, setReminderProjectId] = useState('');
  const [savingReminder, setSavingReminder] = useState(false);
  const [scanningAlerts, setScanningAlerts] = useState(false);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const scopedTasks = useMemo(
    () => (selectedProjectId ? tasks.filter((t) => t.projectId === selectedProjectId) : tasks),
    [tasks, selectedProjectId],
  );

  const scopedMilestones = useMemo(
    () => (selectedProjectId ? milestones.filter((m) => m.projectId === selectedProjectId) : milestones),
    [milestones, selectedProjectId],
  );

  const allEvents = useMemo<CalendarEvent[]>(() => {
    const items: CalendarEvent[] = [];

    for (const t of scopedTasks) {
      const dateStr = t.dueDate || t.startDate;
      if (!dateStr) continue;
      items.push({
        id: `task_${t.id}`,
        date: dateStr.slice(0, 10),
        title: t.title,
        subtitle: `${t.projectName || projectMap.get(t.projectId) || 'Dự án'} · ${t.assigneeName || 'Chưa giao'}`,
        kind: 'task',
        status: t.status,
        overdue: isTaskOverdue(t, todayIso),
        targetTab: 'tasks',
      });
    }

    for (const m of scopedMilestones) {
      const dateStr = m.endDate || m.startDate;
      if (!dateStr) continue;
      items.push({
        id: `ms_${m.id}`,
        date: dateStr.slice(0, 10),
        title: `Mốc: ${m.title}`,
        subtitle: projectMap.get(m.projectId) || 'Lộ trình dự án',
        kind: 'milestone',
        status: m.status,
        overdue: m.status !== 'completed' && dateStr.slice(0, 10) < todayIso,
        targetTab: 'roadmap',
      });
    }

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [scopedTasks, scopedMilestones, projectMap, todayIso]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of allEvents) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [allEvents]);

  const overdueTasks = useMemo(
    () => scopedTasks.filter((t) => isTaskOverdue(t, todayIso)),
    [scopedTasks, todayIso],
  );

  const dueSoonTasks = useMemo(
    () => scopedTasks.filter((t) => isTaskDueSoon(t, todayIso, 3)),
    [scopedTasks, todayIso],
  );

  const upcomingMilestones = useMemo(
    () =>
      scopedMilestones
        .filter((m) => m.status !== 'completed' && m.endDate && m.endDate >= todayIso)
        .sort((a, b) => a.endDate.localeCompare(b.endDate))
        .slice(0, 5),
    [scopedMilestones, todayIso],
  );

  const anchorDate = useMemo(() => parseIsoDate(anchorIso), [anchorIso]);

  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const gridStart = getStartOfWeekMonday(firstDay);
    const cells: Array<{ iso: string; dayNum: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        iso: toIsoDate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const start = getStartOfWeekMonday(anchorDate);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx);
      return {
        iso: toIsoDate(d),
        label: WEEKDAY_HEADERS[idx],
        dayNum: d.getDate(),
        monthNum: d.getMonth() + 1,
      };
    });
  }, [anchorDate]);

  const handleNavigate = (dir: -1 | 1) => {
    const d = new Date(anchorDate);
    if (mode === 'month') {
      d.setMonth(d.getMonth() + dir);
    } else if (mode === 'week') {
      d.setDate(d.getDate() + dir * 7);
    } else {
      d.setDate(d.getDate() + dir);
    }
    const nextIso = toIsoDate(d);
    setAnchorIso(nextIso);
    if (mode === 'day') setSelectedDayIso(nextIso);
  };

  const handleJumpToday = () => {
    setAnchorIso(todayIso);
    setSelectedDayIso(todayIso);
  };

  const headerPeriodLabel = useMemo(() => {
    if (mode === 'month') {
      return `Tháng ${anchorDate.getMonth() + 1} / ${anchorDate.getFullYear()}`;
    }
    if (mode === 'week') {
      const first = weekDays[0];
      const last = weekDays[6];
      return `Tuần ${formatDateVi(first.iso)} – ${formatDateVi(last.iso)}`;
    }
    return `Ngày ${formatDateVi(anchorIso)}`;
  }, [mode, anchorDate, weekDays, anchorIso]);

  const selectedDayEvents = eventsByDate.get(selectedDayIso) ?? [];

  const visibleNotifications = useMemo(() => {
    const base = selectedProjectId
      ? notifications.filter((n) => !n.projectId || n.projectId === selectedProjectId)
      : notifications;
    return notifFilter === 'unread' ? base.filter((n) => !n.isRead) : base;
  }, [notifications, selectedProjectId, notifFilter]);

  const handleScanAndCreateAlerts = async () => {
    if (!user) return;
    setScanningAlerts(true);
    try {
      const existingTitles = new Set(notifications.map((n) => n.title));
      let created = 0;

      for (const t of overdueTasks.slice(0, 5)) {
        const title = `Quá hạn: ${t.title}`;
        if (!existingTitles.has(title)) {
          await createNotificationItem({
            userId: user.uid,
            projectId: t.projectId,
            type: 'overdue',
            title,
            message: `Công việc thuộc "${t.projectName || 'Dự án'}" có hạn hoàn thành ${formatDateVi(t.dueDate)} và hiện vẫn ở trạng thái ${t.status}.`,
            targetTab: 'tasks',
          });
          created += 1;
        }
      }

      for (const t of dueSoonTasks.slice(0, 5)) {
        const title = `Sắp đến hạn: ${t.title}`;
        if (!existingTitles.has(title)) {
          await createNotificationItem({
            userId: user.uid,
            projectId: t.projectId,
            type: 'deadline_soon',
            title,
            message: `Công việc đến hạn vào ${formatDateVi(t.dueDate)}. Người phụ trách: ${t.assigneeName || 'Chưa phân công'}.`,
            targetTab: 'tasks',
          });
          created += 1;
        }
      }

      if (created > 0) {
        pushToast('success', `Đã tạo ${created} cảnh báo hạn chót mới từ dữ liệu dự án.`);
      } else {
        pushToast('info', 'Không phát hiện thêm cảnh báo quá hạn hoặc sắp đến hạn mới.');
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể quét cảnh báo hạn chót.');
    } finally {
      setScanningAlerts(false);
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!reminderTitle.trim() || !reminderMessage.trim()) {
      pushToast('error', 'Vui lòng nhập tiêu đề và nội dung nhắc việc.');
      return;
    }
    setSavingReminder(true);
    try {
      await createNotificationItem({
        userId: user.uid,
        projectId: reminderProjectId,
        type: reminderType,
        title: reminderTitle.trim(),
        message: reminderMessage.trim(),
        targetTab: reminderType === 'milestone' ? 'roadmap' : 'calendar',
      });
      setReminderTitle('');
      setReminderMessage('');
      setReminderProjectId('');
      setReminderModalOpen(false);
      pushToast('success', 'Đã lưu nhắc việc vào Trung tâm Thông báo.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tạo nhắc việc.');
    } finally {
      setSavingReminder(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đọc.');
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      await deleteNotificationItem(id);
      pushToast('info', 'Đã xóa thông báo.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể xóa thông báo.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Lịch làm việc & Trung tâm Thông báo
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Theo dõi hạn công việc, mốc giai đoạn quan trọng và cảnh báo nhắc việc theo ngày, tuần, tháng.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleScanAndCreateAlerts}
            disabled={scanningAlerts}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{scanningAlerts ? 'Đang quét...' : 'Quét hạn chót'}</span>
          </button>
          <button
            type="button"
            onClick={() => setReminderModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo nhắc việc</span>
          </button>
        </div>
      </div>

      {/* Live Deadline Alert Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Công việc quá hạn</span>
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {overdueTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {overdueTasks.length > 0 ? overdueTasks[0].title : 'Không có công việc quá hạn'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Đến hạn trong 3 ngày</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {dueSoonTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {dueSoonTasks.length > 0 ? dueSoonTasks[0].title : 'Không có công việc sắp đến hạn'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Mốc giai đoạn sắp tới</span>
            <Flag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {upcomingMilestones.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {upcomingMilestones.length > 0
              ? `${upcomingMilestones[0].title} (${formatDateVi(upcomingMilestones[0].endDate)})`
              : 'Chưa có mốc giai đoạn sắp tới'}
          </p>
        </div>
      </div>

      {/* Main Split: Calendar + Notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Interactive Calendar */}
        <section className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                aria-label="Kỳ trước"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => handleNavigate(1)}
                aria-label="Kỳ sau"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <h2 className="ml-2 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                {headerPeriodLabel}
              </h2>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
              {([
                { id: 'month', label: 'Tháng' },
                { id: 'week', label: 'Tuần' },
                { id: 'day', label: 'Ngày' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    if (tab.id === 'day') setAnchorIso(selectedDayIso);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    mode === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'month' && (
            <div className="p-3 sm:p-4">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAY_HEADERS.map((wd) => (
                  <div
                    key={wd}
                    className="text-center text-xs font-semibold text-slate-500 dark:text-slate-400 py-1.5"
                  >
                    {wd}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell) => {
                  const evs = eventsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === todayIso;
                  const isSelected = cell.iso === selectedDayIso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDayIso(cell.iso)}
                      className={`min-h-[78px] sm:min-h-[92px] p-1.5 text-left rounded-lg border transition-colors flex flex-col ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      } ${!cell.inMonth ? 'opacity-45' : ''}`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 text-xs font-mono font-semibold rounded-md ${
                          isToday
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                        {evs.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`text-[10px] leading-tight px-1.5 py-0.5 rounded truncate ${
                              ev.overdue
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                : ev.kind === 'milestone'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            }`}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {evs.length > 2 && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 pl-1">
                            +{evs.length - 2} mục nữa
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'week' && (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDays.map((day) => {
                const evs = eventsByDate.get(day.iso) ?? [];
                const isToday = day.iso === todayIso;
                const isSelected = day.iso === selectedDayIso;
                return (
                  <div
                    key={day.iso}
                    className={`rounded-lg border p-2.5 min-h-[180px] flex flex-col ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDayIso(day.iso)}
                      className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800 text-left"
                    >
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {day.label}
                      </span>
                      <span
                        className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded ${
                          isToday ? 'bg-blue-600 text-white' : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {day.dayNum}/{day.monthNum}
                      </span>
                    </button>
                    <div className="space-y-1.5 flex-1">
                      {evs.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Trống</p>
                      ) : (
                        evs.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setActiveTab(ev.targetTab)}
                            className={`w-full text-left p-1.5 rounded text-xs transition-colors ${
                              ev.overdue
                                ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                                : ev.kind === 'milestone'
                                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <p className="font-medium line-clamp-2">{ev.title}</p>
                            <p className="text-[10px] opacity-80 truncate mt-0.5">{ev.subtitle}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {mode === 'day' && (
            <div className="p-4 space-y-3">
              {(eventsByDate.get(anchorIso) ?? []).length === 0 ? (
                <EmptyState
                  title={`Không có lịch trình vào ngày ${formatDateVi(anchorIso)}`}
                  description="Tạo công việc có hạn hoàn thành hoặc mốc giai đoạn trong lộ trình để lịch hiển thị tự động tại đây."
                  actionLabel="Đi tới Công việc"
                  onAction={() => setActiveTab('tasks')}
                />
              ) : (
                (eventsByDate.get(anchorIso) ?? []).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-4 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                            ev.kind === 'milestone'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : ev.overdue
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {ev.kind === 'milestone' ? 'Mốc lộ trình' : ev.status}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {ev.title}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ev.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab(ev.targetTab)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      Mở chi tiết
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Selected Day Detail Bar (for month/week mode) */}
          {mode !== 'day' && (
            <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-950/40">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  Sự kiện ngày {formatDateVi(selectedDayIso)} ({selectedDayEvents.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Quản lý công việc
                </button>
              </div>
              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Không có công việc hay mốc giai đoạn nào vào ngày này.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ev.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{ev.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab(ev.targetTab)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Xem
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right 4 cols: Notification Center */}
        <section className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Thông báo & Nhắc việc
              </h2>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setNotifFilter('all')}
                className={`px-2 py-1 rounded ${
                  notifFilter === 'all'
                    ? 'bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setNotifFilter('unread')}
                className={`px-2 py-1 rounded ${
                  notifFilter === 'unread'
                    ? 'bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Chưa đọc
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[560px] overflow-y-auto">
            {visibleNotifications.length === 0 ? (
              <div className="p-6 text-center">
                <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Chưa có thông báo nào
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Bấm "Quét hạn chót" để tự động phát hiện công việc quá hạn/sắp hạn hoặc tự tạo nhắc việc mới.
                </p>
              </div>
            ) : (
              visibleNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 transition-colors ${
                    item.isRead
                      ? 'bg-white dark:bg-slate-900'
                      : 'bg-blue-50/40 dark:bg-blue-950/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{formatDateTimeVi(item.createdAt)}</span>
                        {item.targetTab && (
                          <button
                            type="button"
                            onClick={() => setActiveTab(item.targetTab)}
                            className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                          >
                            Đi tới mục liên quan
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(item.id)}
                          aria-label={`Đánh dấu đã đọc: ${item.title}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteNotification(item.id)}
                        aria-label={`Xóa thông báo: ${item.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Create Reminder Modal */}
      <Modal
        open={reminderModalOpen}
        title="Tạo nhắc việc mới"
        onClose={() => setReminderModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateReminder} className="space-y-4">
          <div>
            <label htmlFor="rem-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tiêu đề nhắc việc
            </label>
            <input
              id="rem-title"
              type="text"
              required
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              placeholder="Ví dụ: Rà soát tiến độ Sprint trước buổi họp khách hàng"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phân loại
              </label>
              <select
                id="rem-type"
                value={reminderType}
                onChange={(e) => setReminderType(e.target.value as NotificationType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="deadline_soon">Nhắc hạn công việc</option>
                <option value="overdue">Cảnh báo quá hạn</option>
                <option value="milestone">Mốc giai đoạn quan trọng</option>
                <option value="task_assigned">Phân công nhiệm vụ</option>
                <option value="system">Ghi nhớ cá nhân</option>
              </select>
            </div>
            <div>
              <label htmlFor="rem-proj" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dự án liên quan
              </label>
              <select
                id="rem-proj"
                value={reminderProjectId}
                onChange={(e) => setReminderProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Chung (không gắn dự án)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rem-msg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nội dung chi tiết
            </label>
            <textarea
              id="rem-msg"
              rows={4}
              required
              value={reminderMessage}
              onChange={(e) => setReminderMessage(e.target.value)}
              placeholder="Ghi rõ thời điểm, đầu việc hoặc người cần phối hợp..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setReminderModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingReminder}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingReminder ? 'Đang lưu...' : 'Lưu nhắc việc'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
