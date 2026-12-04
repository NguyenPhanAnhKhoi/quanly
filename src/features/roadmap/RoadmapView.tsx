import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { Milestone, MilestoneStatus } from '../../types/models';
import { createMilestone, deleteMilestone, updateMilestone } from '../../services/firestoreService';
import { calculateProjectProgress, formatDateVi } from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState, Modal } from '../../components/common/UiPrimitives';

const MS_STATUS_LABELS: Record<MilestoneStatus, string> = {
  planned: 'Dự kiến',
  active: 'Đang triển khai',
  completed: 'Đã hoàn thành',
  delayed: 'Có nguy cơ chậm',
};

export function RoadmapView() {
  const { user, profile, projects, milestones, tasks, selectedProjectId, setActiveTab, pushToast } = useApp();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Milestone | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    projectId: '',
    title: '',
    description: '',
    order: 1,
    startDate: '',
    endDate: '',
    status: 'planned' as MilestoneStatus,
  });

  const scopedMilestones = useMemo(
    () => (selectedProjectId ? milestones.filter((m) => m.projectId === selectedProjectId) : milestones),
    [milestones, selectedProjectId],
  );

  const openCreate = () => {
    if (projects.length === 0) {
      pushToast('info', 'Hãy tạo dự án trước khi thiết lập lộ trình phát triển.');
      setActiveTab('projects');
      return;
    }
    const defaultProjId = selectedProjectId || projects[0].id;
    const count = milestones.filter((m) => m.projectId === defaultProjId).length;
    setEditing(null);
    setForm({
      projectId: defaultProjId,
      title: '',
      description: '',
      order: count + 1,
      startDate: '',
      endDate: '',
      status: 'planned',
    });
    setFormOpen(true);
  };

  const openEdit = (ms: Milestone) => {
    setEditing(ms);
    setForm({
      projectId: ms.projectId,
      title: ms.title,
      description: ms.description,
      order: ms.order,
      startDate: ms.startDate,
      endDate: ms.endDate,
      status: ms.status,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.title.trim()) {
      pushToast('error', 'Vui lòng nhập tên giai đoạn.');
      return;
    }
    const proj = projects.find((p) => p.id === form.projectId);
    if (!proj) return;

    setSaving(true);
    try {
      if (editing) {
        await updateMilestone(editing.id, {
          title: form.title,
          description: form.description,
          order: form.order,
          startDate: form.startDate,
          endDate: form.endDate,
          status: form.status,
        });
        pushToast('success', 'Đã cập nhật giai đoạn lộ trình.');
      } else {
        await createMilestone({
          projectId: proj.id,
          title: form.title,
          description: form.description,
          order: form.order,
          startDate: form.startDate,
          endDate: form.endDate,
          status: form.status,
          ownerId: user.uid,
          memberUids: proj.memberUids,
          actorName: profile?.displayName || user.displayName || 'Người dùng',
        });
        pushToast('success', 'Đã thêm giai đoạn mới vào lộ trình.');
      }
      setFormOpen(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu giai đoạn.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMilestone(deleteTarget.id);
      setDeleteTarget(null);
      pushToast('success', 'Đã xóa giai đoạn.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể xóa giai đoạn.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Lộ trình Phát triển (Roadmap)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Chia dự án thành các giai đoạn cụ thể và tự động tính tiến độ từng giai đoạn từ công việc thực tế.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm giai đoạn</span>
        </button>
      </div>

      {scopedMilestones.length === 0 ? (
        <EmptyState
          title="Chưa có giai đoạn lộ trình nào"
          description="Thêm thủ công các giai đoạn phát triển hoặc dùng AI Planning trong mục Trợ lý AI để tự động đề xuất lộ trình."
          actionLabel="Thêm giai đoạn đầu tiên"
          onAction={openCreate}
        />
      ) : (
        <div className="space-y-4">
          {scopedMilestones.map((ms) => {
            const msTasks = tasks.filter((t) => t.milestoneId === ms.id);
            const prog = calculateProjectProgress(msTasks);
            const proj = projects.find((p) => p.id === ms.projectId);
            const tone =
              ms.status === 'completed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : ms.status === 'delayed'
                  ? 'text-red-600 dark:text-red-400'
                  : ms.status === 'active'
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500';

            return (
              <article
                key={ms.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        Giai đoạn {String(ms.order).padStart(2, '0')}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {ms.title}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {proj?.name || 'Dự án'} · <span className={tone}>{MS_STATUS_LABELS[ms.status]}</span> ·{' '}
                      {formatDateVi(ms.startDate)} → {formatDateVi(ms.endDate)}
                    </p>
                    {ms.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 pt-1 leading-relaxed">
                        {ms.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(ms)}
                      aria-label={`Sửa giai đoạn ${ms.title}`}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ms)}
                      aria-label={`Xóa giai đoạn ${ms.title}`}
                      className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600 dark:text-slate-400">
                      Tiến độ tự động ({prog.done} hoàn thành · {prog.inProgress} đang làm · {prog.todo} chờ làm)
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {prog.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        prog.percent === 100 ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                      style={{ width: `${prog.percent}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? 'Chỉnh sửa giai đoạn' : 'Thêm giai đoạn mới'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Dự án *</label>
              <select
                value={form.projectId}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Thứ tự</label>
              <input
                type="number"
                min={1}
                value={form.order}
                onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tên giai đoạn *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ví dụ: Giai đoạn 1 — Khảo sát & Kiến trúc"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Trạng thái</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MilestoneStatus })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {Object.entries(MS_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Ngày bắt đầu</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Ngày kết thúc</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Mô tả mục tiêu</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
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
              {saving ? 'Đang lưu...' : 'Lưu giai đoạn'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa giai đoạn"
        message={`Xóa giai đoạn "${deleteTarget?.title || ''}"? Các công việc thuộc giai đoạn này sẽ không bị xóa.`}
        confirmLabel="Xóa"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
