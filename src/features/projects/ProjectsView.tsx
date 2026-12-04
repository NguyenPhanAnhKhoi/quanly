import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Users, FileText, History, FolderOpen, ArrowLeft } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  type Project,
  type ProjectRole,
  type ProjectStatus,
} from '../../types/models';
import {
  createProject,
  deleteProject,
  logProjectActivity,
  updateProjectInfo,
  updateProjectMembers,
} from '../../services/firestoreService';
import { calculateProjectProgress, formatDateTimeVi, formatDateVi } from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState, Modal } from '../../components/common/UiPrimitives';

interface ProjectFormState {
  name: string;
  description: string;
  objectives: string;
  scope: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
}

const EMPTY_FORM: ProjectFormState = {
  name: '',
  description: '',
  objectives: '',
  scope: '',
  startDate: '',
  endDate: '',
  status: 'active',
};

export function ProjectsView() {
  const {
    user,
    profile,
    projects,
    tasks,
    documents,
    activities,
    smartNotes,
    setSelectedProjectId,
    setActiveTab,
    pushToast,
  } = useApp();

  const [workspaceId, setWorkspaceId] = useState<string>('');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<'overview' | 'members' | 'docs' | 'activity'>('overview');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  // Member management state
  const [newMemberUid, setNewMemberUid] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('member');

  const activeProject = useMemo(
    () => projects.find((p) => p.id === workspaceId) || null,
    [projects, workspaceId],
  );

  const openCreateModal = () => {
    setEditingProject(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setForm({
      name: project.name,
      description: project.description,
      objectives: project.objectives,
      scope: project.scope,
      startDate: project.startDate,
      endDate: project.endDate,
      status: project.status,
    });
    setFormOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.name.trim()) {
      pushToast('error', 'Vui lòng nhập tên dự án.');
      return;
    }
    setSaving(true);
    try {
      if (editingProject) {
        await updateProjectInfo(editingProject.id, form);
        await logProjectActivity({
          projectId: editingProject.id,
          actorId: user.uid,
          actorName: profile?.displayName || user.displayName || 'Người dùng',
          actionType: 'cập nhật thông tin',
          targetType: 'Dự án',
          targetTitle: form.name,
          memberUids: editingProject.memberUids,
        });
        pushToast('success', 'Đã cập nhật thông tin dự án.');
      } else {
        const newId = await createProject({
          ...form,
          owner: {
            uid: user.uid,
            displayName: profile?.displayName || user.displayName || 'Người dùng',
            email: profile?.email || user.email || '',
          },
        });
        setWorkspaceId(newId);
        pushToast('success', 'Đã tạo dự án mới thành công.');
      }
      setFormOpen(false);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu dự án.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProject(deleteTarget.id);
      if (workspaceId === deleteTarget.id) setWorkspaceId('');
      setDeleteTarget(null);
      pushToast('success', 'Đã xóa dự án.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể xóa dự án.');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !user) return;
    const cleanUid = newMemberUid.trim();
    if (!/^[a-zA-Z0-9_\-]+$/.test(cleanUid)) {
      pushToast('error', 'Mã UID thành viên chỉ được gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới.');
      return;
    }
    if (!newMemberName.trim()) {
      pushToast('error', 'Vui lòng nhập tên thành viên.');
      return;
    }
    try {
      const nextUids = Array.from(new Set([...activeProject.memberUids, cleanUid]));
      const nextRoles = { ...activeProject.memberRoles, [cleanUid]: newMemberRole };
      const nextDir = {
        ...activeProject.memberDirectory,
        [cleanUid]: {
          displayName: newMemberName.trim(),
          email: newMemberEmail.trim(),
          role: newMemberRole,
        },
      };
      await updateProjectMembers(activeProject.id, nextUids, nextRoles, nextDir);
      await logProjectActivity({
        projectId: activeProject.id,
        actorId: user.uid,
        actorName: profile?.displayName || user.displayName || 'Người dùng',
        actionType: `thêm thành viên (${ROLE_LABELS[newMemberRole]})`,
        targetType: 'Thành viên',
        targetTitle: newMemberName.trim(),
        memberUids: nextUids,
      });
      setNewMemberUid('');
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberRole('member');
      pushToast('success', 'Đã cập nhật danh sách thành viên dự án.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể thêm thành viên.');
    }
  };

  const handleChangeMemberRole = async (memberUid: string, role: ProjectRole) => {
    if (!activeProject || memberUid === activeProject.ownerId) return;
    try {
      const nextRoles = { ...activeProject.memberRoles, [memberUid]: role };
      const prevInfo = activeProject.memberDirectory[memberUid] || { displayName: memberUid, email: '', role };
      const nextDir = { ...activeProject.memberDirectory, [memberUid]: { ...prevInfo, role } };
      await updateProjectMembers(activeProject.id, activeProject.memberUids, nextRoles, nextDir);
      pushToast('success', 'Đã cập nhật phân quyền thành viên.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể đổi quyền thành viên.');
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!activeProject || memberUid === activeProject.ownerId) return;
    try {
      const nextUids = activeProject.memberUids.filter((id) => id !== memberUid);
      const nextRoles = { ...activeProject.memberRoles };
      delete nextRoles[memberUid];
      const nextDir = { ...activeProject.memberDirectory };
      delete nextDir[memberUid];
      await updateProjectMembers(activeProject.id, nextUids, nextRoles, nextDir);
      pushToast('success', 'Đã gỡ thành viên khỏi dự án.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể gỡ thành viên.');
    }
  };

  // Dedicated Project Workspace View
  if (activeProject) {
    const projTasks = tasks.filter((t) => t.projectId === activeProject.id);
    const projProgress = calculateProjectProgress(projTasks);
    const projDocs = documents.filter((d) => d.projectId === activeProject.id);
    const projNotes = smartNotes.filter((n) => n.projectId === activeProject.id);
    const projActivities = activities.filter((a) => a.projectId === activeProject.id);
    const myRole = user ? activeProject.memberRoles[user.uid] : 'viewer';
    const canAdmin = myRole === 'owner' || myRole === 'admin';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setWorkspaceId('')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại danh sách dự án</span>
            </button>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              {activeProject.name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {PROJECT_STATUS_LABELS[activeProject.status]} · {formatDateVi(activeProject.startDate)} → {formatDateVi(activeProject.endDate)} · Vai trò của bạn: {ROLE_LABELS[myRole || 'viewer']}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId(activeProject.id);
                setActiveTab('tasks');
              }}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Mở Công việc ({projTasks.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId(activeProject.id);
                setActiveTab('smart-notes');
              }}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Ghi chú dự án ({projNotes.length})
            </button>
            {canAdmin && (
              <button
                type="button"
                onClick={() => openEditModal(activeProject)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Chỉnh sửa</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar Summary */}
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="font-medium text-slate-800 dark:text-slate-200">Tiến độ tổng thể dự án</span>
            <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
              {projProgress.percent}% ({projProgress.done}/{projProgress.total} công việc)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${projProgress.percent}%` }}
            />
          </div>
        </div>

        {/* Workspace Sub-Navigation */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit max-w-full overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Mục tiêu & Phạm vi', icon: FolderOpen },
              { id: 'members', label: `Thành viên (${activeProject.memberUids.length})`, icon: Users },
              { id: 'docs', label: `Tài liệu riêng (${projDocs.length})`, icon: FileText },
              { id: 'activity', label: `Lịch sử hoạt động (${projActivities.length})`, icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setWorkspaceSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  workspaceSubTab === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {workspaceSubTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">Mô tả dự án</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {activeProject.description || 'Chưa cập nhật mô tả.'}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">Mục tiêu</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {activeProject.objectives || 'Chưa thiết lập mục tiêu dự án.'}
              </p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">Phạm vi triển khai</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {activeProject.scope || 'Chưa xác định phạm vi.'}
              </p>
            </div>
          </div>
        )}

        {workspaceSubTab === 'members' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">Thành viên</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">Mã UID</th>
                    <th className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">Phân quyền</th>
                    {canAdmin && <th className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeProject.memberUids.map((mUid) => {
                    const info = activeProject.memberDirectory[mUid];
                    const role = activeProject.memberRoles[mUid] || 'member';
                    const isOwner = mUid === activeProject.ownerId;
                    return (
                      <tr key={mUid}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {info?.displayName || mUid}
                          </p>
                          {info?.email && <p className="text-xs text-slate-500 dark:text-slate-400">{info.email}</p>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{mUid}</td>
                        <td className="px-4 py-3">
                          {canAdmin && !isOwner ? (
                            <select
                              aria-label={`Đổi quyền của ${info?.displayName || mUid}`}
                              value={role}
                              onChange={(e) => handleChangeMemberRole(mUid, e.target.value as ProjectRole)}
                              className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value="admin">Quản trị</option>
                              <option value="member">Thành viên</option>
                              <option value="viewer">Người xem</option>
                            </select>
                          ) : (
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {ROLE_LABELS[role]}
                            </span>
                          )}
                        </td>
                        {canAdmin && (
                          <td className="px-4 py-3 text-right">
                            {!isOwner && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(mUid)}
                                className="text-xs font-medium text-red-600 hover:underline"
                              >
                                Gỡ khỏi dự án
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {canAdmin && (
              <form
                onSubmit={handleAddMember}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-4"
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Thêm thành viên vào dự án (theo Firebase UID)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Thành viên có thể lấy mã UID của mình trong mục Cài đặt để bạn cấp quyền truy cập trực tiếp vào dự án.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={newMemberUid}
                    onChange={(e) => setNewMemberUid(e.target.value)}
                    placeholder="Mã UID thành viên"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Họ và tên"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="email"
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="Email (tùy chọn)"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value as ProjectRole)}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="admin">Quản trị</option>
                    <option value="member">Thành viên</option>
                    <option value="viewer">Người xem</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  Thêm thành viên
                </button>
              </form>
            )}
          </div>
        )}

        {workspaceSubTab === 'docs' && (
          <div className="space-y-3">
            {projDocs.length === 0 ? (
              <EmptyState
                title="Dự án chưa có tài liệu nào"
                description="Tạo tài liệu mới từ Kho tài liệu hoặc chuyển đổi Smart Notes thành báo cáo và gắn vào dự án này."
                actionLabel="Đi tới Kho tài liệu"
                onAction={() => {
                  setSelectedProjectId(activeProject.id);
                  setActiveTab('documents');
                }}
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60">
                {projDocs.map((d) => (
                  <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{d.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {d.docType} · v{d.currentVersion} · {formatDateVi(d.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(activeProject.id);
                        setActiveTab('documents');
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Mở tài liệu
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {workspaceSubTab === 'activity' && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/60 divide-y divide-slate-200 dark:divide-slate-800">
            {projActivities.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Chưa có lịch sử hoạt động.</p>
            ) : (
              projActivities.map((act) => (
                <div key={act.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                  <p className="text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{act.actorName}</span>{' '}
                    đã {act.actionType} {act.targetType.toLowerCase()}:{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100">{act.targetTitle}</span>
                  </p>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {formatDateTimeVi(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // Projects Directory View
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">Quản lý Dự án</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Mỗi dự án sở hữu không gian làm việc riêng với mục tiêu, phạm vi, thành viên phân quyền và lịch sử hoạt động.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo dự án mới</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="Bạn chưa có dự án nào"
          description="Bắt đầu bằng việc tạo dự án đầu tiên để tổ chức lộ trình, công việc, Smart Notes và kho tài liệu thực tế."
          actionLabel="Tạo dự án đầu tiên"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((project) => {
            const pTasks = tasks.filter((t) => t.projectId === project.id);
            const prog = calculateProjectProgress(pTasks);
            const isOwner = user?.uid === project.ownerId;
            return (
              <article
                key={project.id}
                className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceId(project.id);
                        setWorkspaceSubTab('overview');
                      }}
                      className="text-left font-display text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    >
                      {project.name}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {(isOwner || (user && project.memberRoles[user.uid] === 'admin')) && (
                        <button
                          type="button"
                          onClick={() => openEditModal(project)}
                          aria-label={`Chỉnh sửa dự án ${project.name}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(project)}
                          aria-label={`Xóa dự án ${project.name}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {PROJECT_STATUS_LABELS[project.status]} · {project.memberUids.length} thành viên · {formatDateVi(project.endDate)}
                  </p>
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {project.description || project.objectives || 'Chưa có mô tả chi tiết.'}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-500 dark:text-slate-400">Tiến độ công việc</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {prog.percent}% ({prog.done}/{prog.total})
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-blue-600" style={{ width: `${prog.percent}%` }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceId(project.id);
                      setWorkspaceSubTab('overview');
                    }}
                    className="w-full py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Mở không gian dự án
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={formOpen}
        title={editingProject ? 'Chỉnh sửa thông tin dự án' : 'Tạo dự án mới'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="proj-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tên dự án *
              </label>
              <input
                id="proj-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ví dụ: Nền tảng thương mại nội bộ 2026"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="proj-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Trạng thái
              </label>
              <select
                id="proj-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-start" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngày bắt đầu
              </label>
              <input
                id="proj-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="proj-end" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngày dự kiến kết thúc
              </label>
              <input
                id="proj-end"
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="proj-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mô tả tổng quan
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="proj-obj" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mục tiêu dự án
            </label>
            <textarea
              id="proj-obj"
              rows={3}
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="proj-scope" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phạm vi công việc
            </label>
            <textarea
              id="proj-scope"
              rows={3}
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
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
              {saving ? 'Đang lưu...' : editingProject ? 'Lưu thay đổi' : 'Tạo dự án'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa dự án"
        message={`Bạn có chắc chắn muốn xóa dự án "${deleteTarget?.name || ''}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa dự án"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
