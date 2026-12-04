import React, { useEffect, useMemo, useState } from 'react';
import {
  Upload,
  Plus,
  Search,
  Sparkles,
  Download,
  History,
  Trash2,
  Lock,
  Save,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  AI_EDIT_PRESETS,
  DOCUMENT_TYPES,
  type DocumentAccessLevel,
  type DocumentRecord,
  type DocumentVersion,
} from '../../types/models';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  subscribeDocumentVersions,
  updateDocumentAccess,
  updateDocumentAiSummary,
  updateDocumentWithVersion,
} from '../../services/firestoreService';
import {
  apiEditDocumentWithAi,
  apiSummarizeDocument,
  downloadExportedFile,
  uploadAttachmentFile,
} from '../../services/apiClient';
import { computeSimpleDiff, formatDateTimeVi } from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState, MarkdownViewer, Modal } from '../../components/common/UiPrimitives';

const ACCESS_LABELS: Record<DocumentAccessLevel, string> = {
  private: 'Riêng tư (chỉ chủ sở hữu)',
  project: 'Thành viên dự án',
  restricted: 'Giới hạn người được chọn',
};

export function DocumentsView() {
  const { user, projects, documents, selectedProjectId, pushToast } = useApp();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [activeDocId, setActiveDocId] = useState('');
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [diffVersionIdx, setDiffVersionIdx] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [aiEditing, setAiEditing] = useState(false);
  const [editingContent, setEditingContent] = useState(false);
  const [draftMarkdown, setDraftMarkdown] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);

  const [newForm, setNewForm] = useState({
    title: '',
    projectId: selectedProjectId || '',
    docType: DOCUMENT_TYPES[0],
    accessLevel: 'private' as DocumentAccessLevel,
    contentMarkdown: '',
  });

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (selectedProjectId && d.projectId !== selectedProjectId) return false;
      if (typeFilter !== 'all' && d.docType !== typeFilter) return false;
      if (q) {
        const hit =
          d.title.toLowerCase().includes(q) ||
          d.contentMarkdown.toLowerCase().includes(q) ||
          d.aiSummary.toLowerCase().includes(q) ||
          d.docType.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [documents, selectedProjectId, typeFilter, search]);

  const activeDoc = useMemo(
    () => filteredDocs.find((d) => d.id === activeDocId) || filteredDocs[0] || null,
    [filteredDocs, activeDocId],
  );

  useEffect(() => {
    if (!activeDoc || !user) {
      setVersions([]);
      return;
    }
    setDraftMarkdown(activeDoc.contentMarkdown);
    setEditingContent(false);
    return subscribeDocumentVersions(activeDoc.id, user.uid, setVersions);
  }, [activeDoc, user]);

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      const uploaded = await uploadAttachmentFile(file);
      const linkedProj = projects.find((p) => p.id === selectedProjectId);
      const id = await createDocumentRecord({
        title: uploaded.name,
        projectId: linkedProj ? linkedProj.id : '',
        ownerId: user.uid,
        accessLevel: linkedProj ? 'project' : 'private',
        allowedUids: linkedProj ? linkedProj.memberUids : [user.uid],
        docType: 'Tài liệu tải lên',
        sourceType: 'uploaded',
        sourceNoteIds: [],
        generationConfig: {},
        contentMarkdown:
          uploaded.extractedText ||
          `Tệp đính kèm: [${uploaded.name}](${uploaded.url})\nĐịnh dạng: ${uploaded.mimeType}`,
        structuredTables: [],
        fileAttachment: uploaded,
        changeInstruction: 'Tải tệp lên Kho tài liệu',
      });
      setActiveDocId(id);
      pushToast('success', `Đã tải "${uploaded.name}" lên Kho tài liệu.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Tải tài liệu lên thất bại.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateManualDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!newForm.title.trim()) {
      pushToast('error', 'Vui lòng nhập tiêu đề tài liệu.');
      return;
    }
    try {
      const linkedProj = projects.find((p) => p.id === newForm.projectId);
      const allowedUids =
        newForm.accessLevel === 'project' && linkedProj ? linkedProj.memberUids : [user.uid];
      const id = await createDocumentRecord({
        title: newForm.title,
        projectId: linkedProj ? linkedProj.id : '',
        ownerId: user.uid,
        accessLevel: newForm.accessLevel,
        allowedUids,
        docType: newForm.docType,
        sourceType: 'manual',
        sourceNoteIds: [],
        generationConfig: {},
        contentMarkdown: newForm.contentMarkdown,
        structuredTables: [],
      });
      setActiveDocId(id);
      setCreateOpen(false);
      setNewForm({ title: '', projectId: selectedProjectId || '', docType: DOCUMENT_TYPES[0], accessLevel: 'private', contentMarkdown: '' });
      pushToast('success', 'Đã tạo tài liệu mới.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tạo tài liệu.');
    }
  };

  const handleSaveManualEdit = async () => {
    if (!activeDoc || !user) return;
    try {
      await updateDocumentWithVersion({
        docId: activeDoc.id,
        ownerId: activeDoc.ownerId,
        allowedUids: activeDoc.allowedUids,
        title: activeDoc.title,
        docType: activeDoc.docType,
        nextVersion: activeDoc.currentVersion + 1,
        contentMarkdown: draftMarkdown,
        structuredTables: activeDoc.structuredTables,
        changeInstruction: 'Chỉnh sửa thủ công bởi người dùng',
        editorType: 'user',
      });
      setEditingContent(false);
      pushToast('success', `Đã lưu phiên bản v${activeDoc.currentVersion + 1}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu phiên bản mới.');
    }
  };

  const handleAiSummarize = async () => {
    if (!activeDoc) return;
    setSummarizing(true);
    try {
      const res = await apiSummarizeDocument({
        title: activeDoc.title,
        content: activeDoc.contentMarkdown,
      });
      await updateDocumentAiSummary(activeDoc.id, res.summary, res.extractedInfo);
      pushToast('success', 'AI đã tóm tắt và trích xuất thông tin tài liệu.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Tóm tắt AI thất bại.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleAiRefineDoc = async (instruction: string, label: string) => {
    if (!activeDoc) return;
    setAiEditing(true);
    try {
      const res = await apiEditDocumentWithAi({
        title: activeDoc.title,
        currentMarkdown: activeDoc.contentMarkdown,
        instruction,
      });
      await updateDocumentWithVersion({
        docId: activeDoc.id,
        ownerId: activeDoc.ownerId,
        allowedUids: activeDoc.allowedUids,
        title: activeDoc.title,
        docType: activeDoc.docType,
        nextVersion: activeDoc.currentVersion + 1,
        contentMarkdown: res.contentMarkdown,
        structuredTables: res.structuredTables.length > 0 ? res.structuredTables : activeDoc.structuredTables,
        changeInstruction: `AI chỉnh sửa: ${label}`,
        editorType: 'ai_assisted',
      });
      pushToast('success', `Đã tạo phiên bản v${activeDoc.currentVersion + 1}: ${res.changeSummary}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'AI chỉnh sửa tài liệu thất bại.');
    } finally {
      setAiEditing(false);
    }
  };

  const handleAccessChange = async (nextAccess: DocumentAccessLevel) => {
    if (!activeDoc || !user || activeDoc.ownerId !== user.uid) return;
    const proj = projects.find((p) => p.id === activeDoc.projectId);
    const nextAllowed =
      nextAccess === 'project' && proj ? proj.memberUids : [activeDoc.ownerId];
    await updateDocumentAccess(activeDoc.id, nextAccess, nextAllowed, activeDoc.projectId);
    pushToast('success', `Đã đổi quyền truy cập thành: ${ACCESS_LABELS[nextAccess]}.`);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteDocumentRecord(deleteTarget.id);
    setDeleteTarget(null);
    pushToast('success', 'Đã xóa tài liệu khỏi kho.');
  };

  const docTypesAvailable = useMemo(
    () => Array.from(new Set([...DOCUMENT_TYPES, 'Tài liệu tải lên', ...documents.map((d) => d.docType)])),
    [documents],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Kho Tài liệu Tập trung
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Lưu trữ tài liệu tải lên và báo cáo chuyển đổi từ Smart Notes, quản lý lịch sử phiên bản, phân quyền và tóm tắt bằng AI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Đang tải lên...' : 'Tải tài liệu lên'}</span>
            <input type="file" className="hidden" onChange={handleUploadDocFile} disabled={uploading} />
          </label>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Soạn tài liệu mới</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề hoặc tìm nội dung bên trong tài liệu..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <select
          aria-label="Lọc loại tài liệu"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">Tất cả phân loại</option>
          {docTypesAvailable.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {filteredDocs.length === 0 ? (
        <EmptyState
          title="Kho tài liệu chưa có mục nào phù hợp"
          description="Tải lên tệp tài liệu, soạn mới hoặc chuyển đổi Smart Notes thành báo cáo và lưu vào kho."
          actionLabel="Soạn tài liệu đầu tiên"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Document List */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 divide-y divide-slate-200 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {filteredDocs.map((d) => (
              <div
                key={d.id}
                className={`p-3.5 flex items-start justify-between gap-2 ${
                  activeDoc?.id === d.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveDocId(d.id)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{d.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {d.docType} · v{d.currentVersion} · {ACCESS_LABELS[d.accessLevel]}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 font-mono">
                    {formatDateTimeVi(d.updatedAt)}
                  </p>
                </button>
                {user?.uid === d.ownerId && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(d)}
                    aria-label={`Xóa tài liệu ${d.title}`}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </aside>

          {/* Document Preview & Management */}
          {activeDoc && (
            <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeDoc.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {activeDoc.docType} · Phiên bản v{activeDoc.currentVersion} ·{' '}
                    {activeDoc.sourceType === 'ai_from_notes'
                      ? `Tạo từ ${activeDoc.sourceNoteIds.length} Smart Notes`
                      : activeDoc.sourceType === 'uploaded'
                        ? 'Tải lên'
                        : 'Soạn thủ công'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user?.uid === activeDoc.ownerId && (
                    <div className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        aria-label="Phân quyền truy cập tài liệu"
                        value={activeDoc.accessLevel}
                        onChange={(e) => handleAccessChange(e.target.value as DocumentAccessLevel)}
                        className="px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="private">Riêng tư</option>
                        <option value="project">Thành viên dự án</option>
                      </select>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowVersions((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Phiên bản ({versions.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAiSummarize}
                    disabled={summarizing}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{summarizing ? 'Đang tóm tắt...' : 'AI Tóm tắt & Trích xuất'}</span>
                  </button>
                </div>
              </div>

              {/* AI Summary & Extracted Info */}
              {(activeDoc.aiSummary || activeDoc.aiExtractedInfo) && (
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 text-xs">
                  <p className="font-semibold text-blue-800 dark:text-blue-300">Tóm tắt & Thông tin trích xuất bởi AI</p>
                  {activeDoc.aiSummary && <p className="text-slate-700 dark:text-slate-300">{activeDoc.aiSummary}</p>}
                  {activeDoc.aiExtractedInfo && <MarkdownViewer content={activeDoc.aiExtractedInfo} />}
                </div>
              )}

              {/* File Download Link if uploaded */}
              {activeDoc.fileAttachment && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    Tệp gốc: <strong>{activeDoc.fileAttachment.name}</strong>
                  </span>
                  <a
                    href={activeDoc.fileAttachment.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap"
                  >
                    Mở tệp gốc
                  </a>
                </div>
              )}

              {/* Version Comparison Drawer */}
              {showVersions && versions.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Lịch sử phiên bản & So sánh khác biệt
                    </span>
                    <select
                      value={diffVersionIdx}
                      onChange={(e) => setDiffVersionIdx(Number(e.target.value))}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {versions.map((v, idx) => (
                        <option key={v.id} value={idx}>
                          v{v.versionNumber} — {v.changeInstruction} ({formatDateTimeVi(v.createdAt)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="font-mono max-h-48 overflow-y-auto space-y-0.5">
                    {computeSimpleDiff(
                      versions[diffVersionIdx]?.contentMarkdown || '',
                      activeDoc.contentMarkdown,
                    ).map((line, i) => (
                      <div
                        key={i}
                        className={`px-2 py-0.5 rounded ${
                          line.type === 'added'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : line.type === 'removed'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 line-through'
                              : 'text-slate-500'
                        }`}
                      >
                        {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                        {line.text || ' '}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Document Content Preview / Manual Edit */}
              {editingContent ? (
                <div className="space-y-3">
                  <textarea
                    rows={14}
                    value={draftMarkdown}
                    onChange={(e) => setDraftMarkdown(e.target.value)}
                    className="w-full p-3 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftMarkdown(activeDoc.contentMarkdown);
                        setEditingContent(false);
                      }}
                      className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveManualEdit}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu thành phiên bản v{activeDoc.currentVersion + 1}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/50 max-h-[400px] overflow-y-auto">
                  <MarkdownViewer content={activeDoc.contentMarkdown} />
                </div>
              )}

              {/* Quick AI Refinement Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Chỉnh sửa nhanh bằng AI:</p>
                <div className="flex flex-wrap gap-1.5">
                  {AI_EDIT_PRESETS.slice(0, 6).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={aiEditing}
                      onClick={() => handleAiRefineDoc(p.instruction, p.label)}
                      className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingContent((v) => !v)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {editingContent ? 'Đóng trình sửa tay' : 'Chỉnh sửa nội dung'}
                </button>
                <div className="flex items-center gap-2">
                  {(['pdf', 'docx', 'xlsx'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        downloadExportedFile(fmt, {
                          title: activeDoc.title,
                          contentMarkdown: activeDoc.contentMarkdown,
                          structuredTables: activeDoc.structuredTables,
                        }).catch((err) => pushToast('error', err instanceof Error ? err.message : 'Xuất tệp thất bại'))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.{fmt}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Manual Document Modal */}
      <Modal open={createOpen} title="Soạn tài liệu dự án mới" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateManualDoc} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Tiêu đề *</label>
            <input
              type="text"
              required
              value={newForm.title}
              onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phân loại</label>
              <select
                value={newForm.docType}
                onChange={(e) => setNewForm({ ...newForm, docType: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Dự án</label>
              <select
                value={newForm.projectId}
                onChange={(e) => setNewForm({ ...newForm, projectId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Tài liệu cá nhân</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Quyền truy cập</label>
              <select
                value={newForm.accessLevel}
                onChange={(e) => setNewForm({ ...newForm, accessLevel: e.target.value as DocumentAccessLevel })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="private">Riêng tư</option>
                <option value="project">Thành viên dự án</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nội dung (hỗ trợ Markdown)
            </label>
            <textarea
              rows={9}
              value={newForm.contentMarkdown}
              onChange={(e) => setNewForm({ ...newForm, contentMarkdown: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              Lưu vào Kho tài liệu
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa tài liệu"
        message={`Bạn có chắc muốn xóa tài liệu "${deleteTarget?.title || ''}" khỏi kho?`}
        confirmLabel="Xóa"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
