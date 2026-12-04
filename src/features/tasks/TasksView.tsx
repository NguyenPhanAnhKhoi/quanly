import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  List,
  Columns3,
  Calendar as CalendarIcon,
  GanttChart,
  Pencil,
  Trash2,
  Paperclip,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  PRIORITY_LABELS,
  type AttachmentItem,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../../types/models';
import { createTask, deleteTask, updateTask, updateTaskStatus } from '../../services/firestoreService';
import { uploadAttachmentFile } from '../../services/apiClient';
import { formatDateVi, getTodayIso, isTaskOverdue } from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState, Modal } from '../../components/common/UiPrimitives';

const TASK_STATUSES: TaskStatus[] = ['TODO', 'IN PROGRESS', 'REVIEW', 'DONE'];

interface TaskFormState {
  projectId: string;
  milestoneId: string;
  title: string;
  description: string;
  assigneeName: string;
  priority: TaskPriority;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  notes: string;
  attachments: AttachmentItem[];
}

export function TasksView() {
  const {
    user,
    profile,
    projects,
    milestones,
    tasks,
    selectedProjectId,
    setActiveTab,
    pushToast,
  } = useApp();

  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'calendar' | 'timeline'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'updatedAt'>('dueDate');
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const [form, setForm] = useState<TaskFormState>({
    projectId: '',
    milestoneId: '',
    title: '',
    description: '',
    assigneeName: '',
    priority: 'medium',
    startDate: getTodayIso(),
    dueDate: '',
    status: 'TODO',
    notes: '',
    attachments: [],
  });

  const todayIso = getTodayIso();

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const priorityRank: Record<TaskPriority, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

    return tasks
      .filter((t) => {
        if (selectedProjectId && t.projectId !== selectedProjectId) return false;
        if (statusFilter === 'overdue') {
          if (!isTaskOverdue(t, todayIso)) return false;
        } else if (statusFilter !== 'all' && t.status !== statusFilter) {
          return false;
        }
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (q) {
          const hit =
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.assigneeName.toLowerCase().includes(q) ||
            t.projectName.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return priorityRank[b.priority] - priorityRank[a.priority];
        if (sortBy === 'updatedAt') return b.updatedAt.localeCompare(a.updatedAt);
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        return da.localeCompare(db);
      });
  }, [tasks, selectedProjectId, statusFilter, priorityFilter, search, sortBy, todayIso]);

  const openCreateModal = () => {
    if (projects.length === 0) {
      pushToast('info', 'Hãy tạo ít nhất một dự án trước khi thêm công việc.');
      setActiveTab('projects');
      return;
    }
    setEditingTask(null);
    setForm({
      projectId: selectedProjectId || projects[0].id,
      milestoneId: '',
      title: '',
      description: '',
      assigneeName: profile?.displayName || user?.displayName || '',
      priority: 'medium',
      startDate: getTodayIso(),
      dueDate: '',
      status: 'TODO',
      notes: '',
      attachments: [],
    });
    setFormOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setForm({
      projectId: task.projectId,
      milestoneId: task.milestoneId,
      title: task.title,
      description: task.description,
      assigneeName: task.assigneeName,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      status: task.status,
      notes: task.notes,
      attachments: task.attachments,
    });
    setFormOpen(true);
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadAttachmentFile(file);
      setForm((prev) => ({ ...prev, attachments: [...prev.attachments, uploaded].slice(0, 10) }));
      pushToast('success', `Đã đính kèm tệp "${uploaded.name}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Tải tệp lên thất bại.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.title.trim()) {
      pushToast('error', 'Vui lòng nhập tên công việc.');
      return;
    }
    const proj = projects.find((p) => p.id === form.projectId);
    if (!proj) {
      pushToast('error', 'Vui lòng chọn dự án hợp lệ.');
      return;
    }
    setSaving(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, {
          projectName: proj.name,
          milestoneId: form.milestoneId,
          title: form.title,
          description: form.description,
          assigneeName: form.assigneeName,
          assigneeId: editingTask.assigneeId,
          priority: form.priority,
          startDate: form.startDate,
          dueDate: form.dueDate,
          status: form.status,
          attachments: form.attachments,
          notes: form.notes,
          completedAt: form.status === 'DONE' ? editingTask.completedAt || new Date().toISOString() : '',
        });
        pushToast('success', 'Đã cập nhật công việc.');
      } else {
        await createTask({
          projectId: proj.id,
          projectName: proj.name,
          milestoneId: form.milestoneId,
          title: form.title,
          description: form.description,
          assigneeName: form.assigneeName,
          priority: form.priority,
          startDate: form.startDate,
          dueDate: form.dueDate,
          status: form.status,
          attachments: form.attachments,
          notes: form.notes,
          ownerId: user.uid,
          memberUids: proj.memberUids,
          actorName: profile?.displayName || user.displayName || 'Người dùng',
        });
        pushToast('success', 'Đã tạo công việc mới.');
      }
      setFormOpen(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu công việc.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (taskId: string, nextStatus: TaskStatus) => {
    try {
      await updateTaskStatus(taskId, nextStatus);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTask(deleteTarget.id);
      setDeleteTarget(null);
      pushToast('success', 'Đã xóa công việc.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể xóa công việc.');
    }
  };

  const priorityTone = (p: TaskPriority) => {
    if (p === 'urgent') return 'text-red-600 dark:text-red-400 font-semibold';
    if (p === 'high') return 'text-amber-600 dark:text-amber-400 font-medium';
    if (p === 'medium') return 'text-blue-600 dark:text-blue-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  const statusTone = (s: TaskStatus) => {
    if (s === 'DONE') return 'text-emerald-600 dark:text-emerald-400 font-medium';
    if (s === 'REVIEW') return 'text-blue-600 dark:text-blue-400 font-medium';
    if (s === 'IN PROGRESS') return 'text-amber-600 dark:text-amber-400 font-medium';
    return 'text-slate-600 dark:text-slate-400';
  };

  // Calendar grid helper
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [calMonth]);

  // Timeline bounds
  const timelineMeta = useMemo(() => {
    const dated = filteredTasks.filter((t) => t.startDate || t.dueDate);
    if (dated.length === 0) return null;
    const dates = dated.flatMap((t) => [t.startDate || t.dueDate, t.dueDate || t.startDate]).filter(Boolean).sort();
    const minTs = new Date(`${dates[0]}T00:00:00Z`).getTime();
    const maxTs = Math.max(minTs + 7 * 86400000, new Date(`${dates[dates.length - 1]}T00:00:00Z`).getTime());
    return { minIso: dates[0], maxIso: dates[dates.length - 1], minTs, span: Math.max(86400000, maxTs - minTs) };
  }, [filteredTasks]);

  const projectMilestones = milestones.filter((m) => m.projectId === form.projectId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">Quản lý Công việc</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Theo dõi nhiệm vụ theo 4 trạng thái chuẩn và 4 chế độ hiển thị: Danh sách, Kanban, Lịch và Timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo công việc mới</span>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 overflow-x-auto max-w-full">
          {(
            [
              { id: 'list', label: 'Danh sách', icon: List },
              { id: 'kanban', label: 'Kanban', icon: Columns3 },
              { id: 'calendar', label: 'Lịch', icon: CalendarIcon },
              { id: 'timeline', label: 'Timeline', icon: GanttChart },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === mode.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm công việc, người phụ trách..."
              className="pl-8 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-52 sm:w-60"
            />
          </div>
          <select
            aria-label="Lọc trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">Mọi trạng thái</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="overdue">Quá hạn</option>
          </select>
          <select
            aria-label="Lọc mức ưu tiên"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">Mọi ưu tiên</option>
            {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Sắp xếp công việc"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'dueDate' | 'priority' | 'updatedAt')}
            className="px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="dueDate">Sắp xếp: Hạn hoàn thành</option>
            <option value="priority">Sắp xếp: Ưu tiên cao nhất</option>
            <option value="updatedAt">Sắp xếp: Cập nhật mới nhất</option>
          </select>
        </div>
      </div>

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          title={tasks.length === 0 ? 'Chưa có công việc nào' : 'Không tìm thấy công việc phù hợp bộ lọc'}
          description={
            tasks.length === 0
              ? 'Tạo công việc mới hoặc trích xuất nhiệm vụ trực tiếp từ Smart Notes sau khi phân tích bằng AI.'
              : 'Thử xóa từ khóa tìm kiếm hoặc chọn lại trạng thái hiển thị.'
          }
          actionLabel="Tạo công việc mới"
          onAction={openCreateModal}
        />
      ) : viewMode === 'list' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Tên công việc</th>
                <th className="px-4 py-3 font-semibold">Dự án</th>
                <th className="px-4 py-3 font-semibold">Người phụ trách</th>
                <th className="px-4 py-3 font-semibold">Ưu tiên</th>
                <th className="px-4 py-3 font-semibold">Hạn hoàn thành</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredTasks.map((t) => {
                const overdue = isTaskOverdue(t, todayIso);
                return (
                  <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{t.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {t.attachments.length > 0 ? `${t.attachments.length} tệp đính kèm · ` : ''}
                        {t.sourceNoteId ? 'Từ Smart Notes · ' : ''}
                        {t.description || 'Không có mô tả'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {t.projectName || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {t.assigneeName || 'Chưa giao'}
                    </td>
                    <td className={`px-4 py-3 text-xs whitespace-nowrap ${priorityTone(t.priority)}`}>
                      {PRIORITY_LABELS[t.priority]}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap ${
                        overdue ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatDateVi(t.dueDate)}
                      {overdue ? ' (Quá hạn)' : ''}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <select
                        aria-label={`Đổi trạng thái ${t.title}`}
                        value={t.status}
                        onChange={(e) => handleQuickStatus(t.id, e.target.value as TaskStatus)}
                        className={`px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 ${statusTone(t.status)}`}
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        aria-label={`Sửa công việc ${t.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        aria-label={`Xóa công việc ${t.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TASK_STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 min-h-[320px]"
              >
                <div className="flex items-center justify-between px-1 pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
                  <span className={`text-xs font-semibold ${statusTone(col)}`}>{col}</span>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colTasks.map((t) => {
                    const overdue = isTaskOverdue(t, todayIso);
                    return (
                      <div
                        key={t.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="text-left text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            {t.title}
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.projectName} · {t.assigneeName || 'Chưa giao'}
                        </p>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1">
                          <span className={priorityTone(t.priority)}>{PRIORITY_LABELS[t.priority]}</span>
                          <span className={overdue ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-500'}>
                            {formatDateVi(t.dueDate)}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          <select
                            aria-label={`Chuyển cột ${t.title}`}
                            value={t.status}
                            onChange={(e) => handleQuickStatus(t.id, e.target.value as TaskStatus)}
                            className="text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          >
                            {TASK_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Chi tiết
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
              Tháng {calMonth.month + 1} / {calMonth.year}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() =>
                  setCalMonth((prev) =>
                    prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 },
                  )
                }
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() =>
                  setCalMonth((prev) =>
                    prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 },
                  )
                }
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <div
                key={d}
                className="bg-slate-50 dark:bg-slate-900 py-2 text-center text-xs font-semibold text-slate-500"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((cell, idx) => {
              const dayTasks = cell.iso ? filteredTasks.filter((t) => t.dueDate === cell.iso) : [];
              const isToday = cell.iso === todayIso;
              return (
                <div
                  key={idx}
                  className="min-h-[96px] bg-white dark:bg-slate-950 p-1.5 flex flex-col gap-1"
                >
                  {cell.day && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500'
                      }`}
                    >
                      {cell.day}
                    </span>
                  )}
                  {dayTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openEditModal(t)}
                      className="text-left text-[11px] px-1.5 py-1 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 truncate hover:bg-blue-100 dark:hover:bg-blue-900/50"
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Timeline View */
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-4">
          {!timelineMeta ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Hãy bổ sung ngày bắt đầu hoặc hạn hoàn thành cho công việc để hiển thị biểu đồ Timeline.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800">
                <span>Bắt đầu: {formatDateVi(timelineMeta.minIso)}</span>
                <span>Kết thúc: {formatDateVi(timelineMeta.maxIso)}</span>
              </div>
              <div className="space-y-3">
                {filteredTasks.map((t) => {
                  const sIso = t.startDate || t.dueDate || timelineMeta.minIso;
                  const eIso = t.dueDate || t.startDate || timelineMeta.minIso;
                  const sTs = new Date(`${sIso}T00:00:00Z`).getTime();
                  const eTs = Math.max(sTs + 86400000, new Date(`${eIso}T00:00:00Z`).getTime());
                  const leftPct = Math.max(0, Math.min(92, ((sTs - timelineMeta.minTs) / timelineMeta.span) * 100));
                  const widthPct = Math.max(6, Math.min(100 - leftPct, ((eTs - sTs) / timelineMeta.span) * 100));
                  const barColor =
                    t.status === 'DONE'
                      ? 'bg-emerald-600'
                      : isTaskOverdue(t, todayIso)
                        ? 'bg-red-600'
                        : 'bg-blue-600';
                  return (
                    <div key={t.id} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                      <div className="md:col-span-4 min-w-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="text-left text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 truncate block w-full"
                        >
                          {t.title}
                        </button>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatDateVi(t.startDate)} → {formatDateVi(t.dueDate)} · {t.status}
                        </p>
                      </div>
                      <div className="md:col-span-8 h-7 rounded-md bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                        <div
                          className={`absolute top-1 bottom-1 rounded ${barColor}`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          title={`${t.title} (${sIso} → ${eIso})`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Task Form Modal */}
      <Modal
        open={formOpen}
        title={editingTask ? 'Cập nhật công việc' : 'Tạo công việc mới'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tên công việc *
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ví dụ: Thiết kế poster chiến dịch truyền thông"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-proj" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dự án liên quan *
              </label>
              <select
                id="task-proj"
                value={form.projectId}
                disabled={Boolean(editingTask)}
                onChange={(e) => setForm({ ...form, projectId: e.target.value, milestoneId: '' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-ms" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Giai đoạn lộ trình (tùy chọn)
              </label>
              <select
                id="task-ms"
                value={form.milestoneId}
                onChange={(e) => setForm({ ...form, milestoneId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Không gắn giai đoạn</option>
                {projectMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="task-assignee" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Người phụ trách
              </label>
              <input
                id="task-assignee"
                type="text"
                value={form.assigneeName}
                onChange={(e) => setForm({ ...form, assigneeName: e.target.value })}
                placeholder="Tên người thực hiện"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="task-priority" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mức độ ưu tiên
              </label>
              <select
                id="task-priority"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Trạng thái
              </label>
              <select
                id="task-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-start" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngày bắt đầu
              </label>
              <input
                id="task-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="task-due" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Hạn hoàn thành
              </label>
              <input
                id="task-due"
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mô tả chi tiết
            </label>
            <textarea
              id="task-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="task-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Ghi chú thực hiện
            </label>
            <textarea
              id="task-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Tệp đính kèm</span>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
                <Paperclip className="w-3.5 h-3.5" />
                <span>{uploading ? 'Đang tải lên...' : 'Đính kèm tệp'}</span>
                <input type="file" className="hidden" onChange={handleUploadAttachment} disabled={uploading} />
              </label>
            </div>
            {form.attachments.length > 0 && (
              <div className="space-y-1.5">
                {form.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline truncate"
                    >
                      {att.name}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          attachments: prev.attachments.filter((a) => a.id !== att.id),
                        }))
                      }
                      className="text-red-600 hover:underline shrink-0"
                    >
                      Gỡ
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : editingTask ? 'Lưu cập nhật' : 'Tạo công việc'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa công việc"
        message={`Bạn có chắc muốn xóa công việc "${deleteTarget?.title || ''}"?`}
        confirmLabel="Xóa"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
