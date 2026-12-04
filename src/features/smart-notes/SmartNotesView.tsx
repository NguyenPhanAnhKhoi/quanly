import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Sparkles,
  FileOutput,
  Paperclip,
  Pin,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Tag,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  NOTE_FOLDER_LABELS,
  PRIORITY_LABELS,
  type AnalyzedActionItem,
  type NoteFolder,
  type SmartNote,
} from '../../types/models';
import {
  createSmartNote,
  createTask,
  deleteSmartNote,
  saveNoteAnalysis,
  updateSmartNote,
} from '../../services/firestoreService';
import { apiAnalyzeSmartNote, uploadAttachmentFile } from '../../services/apiClient';
import {
  computeContentHash,
  filterSmartNotes,
  formatDateTimeVi,
  getTodayIso,
} from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState } from '../../components/common/UiPrimitives';
import { NoteToDocStudioModal } from './NoteToDocStudioModal';

const FOLDERS: Array<{ id: NoteFolder | 'all'; label: string }> = [
  { id: 'all', label: 'Tất cả ghi chú' },
  { id: 'personal', label: NOTE_FOLDER_LABELS.personal },
  { id: 'meeting', label: NOTE_FOLDER_LABELS.meeting },
  { id: 'project', label: NOTE_FOLDER_LABELS.project },
  { id: 'idea', label: NOTE_FOLDER_LABELS.idea },
  { id: 'action_required', label: NOTE_FOLDER_LABELS.action_required },
  { id: 'archived', label: NOTE_FOLDER_LABELS.archived },
];

export function SmartNotesView() {
  const {
    user,
    profile,
    projects,
    smartNotes,
    noteAnalyses,
    selectedProjectId,
    setActiveTab,
    pushToast,
  } = useApp();

  // Filter & Selection State
  const [folderFilter, setFolderFilter] = useState<NoteFolder | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string>('');
  const [selectedForDocIds, setSelectedForDocIds] = useState<string[]>([]);
  const [mobilePane, setMobilePane] = useState<'list' | 'editor' | 'ai'>('list');

  // Editor Draft State (with debounced autosave)
  const [title, setTitle] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [folder, setFolder] = useState<NoteFolder>('personal');
  const [noteProjectId, setNoteProjectId] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [uploadingFile, setUploadingFile] = useState(false);

  // AI Analysis & Action Confirmation State
  const [analyzing, setAnalyzing] = useState(false);
  const [selectedActionIndexes, setSelectedActionIndexes] = useState<number[]>([]);
  const [targetTaskProjectId, setTargetTaskProjectId] = useState('');
  const [addingTasks, setAddingTasks] = useState(false);
  const [docStudioOpen, setDocStudioOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SmartNote | null>(null);

  const autosaveTimerRef = useRef<number | null>(null);
  const loadedNoteIdRef = useRef<string>('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    smartNotes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [smartNotes]);

  const filteredNotes = useMemo(
    () =>
      filterSmartNotes(smartNotes, {
        query: searchQuery,
        folder: folderFilter,
        projectId: selectedProjectId || 'all',
        tag: tagFilter,
        dateFrom,
        dateTo,
      }),
    [smartNotes, searchQuery, folderFilter, selectedProjectId, tagFilter, dateFrom, dateTo],
  );

  const activeNote = useMemo(
    () => smartNotes.find((n) => n.id === activeNoteId) || null,
    [smartNotes, activeNoteId],
  );

  const activeAnalysis = useMemo(() => {
    if (!activeNote) return null;
    if (activeNote.latestAnalysisId) {
      const exact = noteAnalyses.find((a) => a.id === activeNote.latestAnalysisId);
      if (exact) return exact;
    }
    return noteAnalyses.find((a) => a.noteId === activeNote.id) || null;
  }, [activeNote, noteAnalyses]);

  // Sync editor state when switching notes
  useEffect(() => {
    if (activeNote && loadedNoteIdRef.current !== activeNote.id) {
      loadedNoteIdRef.current = activeNote.id;
      setTitle(activeNote.title);
      setRawContent(activeNote.rawContent);
      setFolder(activeNote.folder);
      setNoteProjectId(activeNote.projectId);
      setTagsInput(activeNote.tags.join(', '));
      setDraftStatus('idle');
      setSelectedActionIndexes([]);
      setTargetTaskProjectId(activeNote.projectId || projects[0]?.id || '');
    }
  }, [activeNote, projects]);

  // Debounced autosave to Firestore when user edits active note
  const triggerAutosave = (next: {
    title: string;
    rawContent: string;
    folder: NoteFolder;
    projectId: string;
    tagsStr: string;
  }) => {
    if (!activeNote || !user) return;
    setDraftStatus('saving');
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(async () => {
      try {
        const linkedProj = projects.find((p) => p.id === next.projectId);
        const parsedTags = next.tagsStr
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 15);
        await updateSmartNote(activeNote.id, {
          projectId: linkedProj ? linkedProj.id : '',
          folder: next.folder,
          title: next.title,
          rawContent: next.rawContent,
          tags: parsedTags,
          attachments: activeNote.attachments,
          isPinned: activeNote.isPinned,
          memberUids: linkedProj ? linkedProj.memberUids : [user.uid],
        });
        setDraftStatus('saved');
      } catch (err) {
        setDraftStatus('idle');
        pushToast('error', err instanceof Error ? err.message : 'Tự động lưu nháp thất bại.');
      }
    }, 700);
  };

  const handleCreateNewNote = async () => {
    if (!user) return;
    try {
      const linkedProj = projects.find((p) => p.id === selectedProjectId);
      const id = await createSmartNote({
        ownerId: user.uid,
        projectId: linkedProj ? linkedProj.id : '',
        folder: folderFilter !== 'all' ? folderFilter : linkedProj ? 'project' : 'personal',
        title: `Ghi chú ${new Date().toLocaleDateString('vi-VN')}`,
        rawContent: '',
        tags: [],
        attachments: [],
        memberUids: linkedProj ? linkedProj.memberUids : [user.uid],
      });
      loadedNoteIdRef.current = '';
      setActiveNoteId(id);
      setMobilePane('editor');
      pushToast('success', 'Đã tạo ghi chú mới. Nội dung bạn gõ sẽ tự động lưu bản nháp.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tạo ghi chú mới.');
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNote || !user) return;
    setUploadingFile(true);
    try {
      const uploaded = await uploadAttachmentFile(file);
      const nextAtts = [...activeNote.attachments, uploaded].slice(0, 10);
      await updateSmartNote(activeNote.id, {
        projectId: activeNote.projectId,
        folder: activeNote.folder,
        title,
        rawContent,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        attachments: nextAtts,
        isPinned: activeNote.isPinned,
        memberUids: activeNote.memberUids,
      });
      pushToast('success', `Đã đính kèm "${uploaded.name}" vào ghi chú.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Tải tệp đính kèm thất bại.');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = async (attId: string) => {
    if (!activeNote) return;
    await updateSmartNote(activeNote.id, {
      projectId: activeNote.projectId,
      folder: activeNote.folder,
      title,
      rawContent,
      tags: activeNote.tags,
      attachments: activeNote.attachments.filter((a) => a.id !== attId),
      isPinned: activeNote.isPinned,
      memberUids: activeNote.memberUids,
    });
  };

  const handleTogglePin = async () => {
    if (!activeNote) return;
    await updateSmartNote(activeNote.id, {
      projectId: activeNote.projectId,
      folder: activeNote.folder,
      title,
      rawContent,
      tags: activeNote.tags,
      attachments: activeNote.attachments,
      isPinned: !activeNote.isPinned,
      memberUids: activeNote.memberUids,
    });
  };

  const handleAnalyzeActiveNote = async () => {
    if (!activeNote || !user) return;
    if (!rawContent.trim()) {
      pushToast('error', 'Hãy nhập nội dung ghi chú trước khi phân tích bằng AI.');
      return;
    }
    setAnalyzing(true);
    setMobilePane('ai');
    try {
      const attachmentsText = activeNote.attachments
        .map((a) => (a.extractedText ? `[Tệp ${a.name}]: ${a.extractedText}` : ''))
        .filter(Boolean)
        .join('\n\n');
      const projectName = projects.find((p) => p.id === noteProjectId)?.name;

      const result = await apiAnalyzeSmartNote({
        title,
        rawContent,
        attachmentsText,
        projectName,
      });

      const contentHash = computeContentHash(`${title}|${rawContent}|${attachmentsText}`);
      await saveNoteAnalysis({
        noteId: activeNote.id,
        ownerId: user.uid,
        projectId: activeNote.projectId,
        memberUids: activeNote.memberUids,
        noteContentHash: contentHash,
        ...result,
      });

      setSelectedActionIndexes(result.actionItems.map((_, idx) => idx));
      pushToast('success', 'AI đã hoàn tất phân tích 8 nhóm thông tin từ ghi chú.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Phân tích AI thất bại.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmCreateTasksFromAnalysis = async () => {
    if (!user || !activeNote || !activeAnalysis) return;
    if (selectedActionIndexes.length === 0) {
      pushToast('error', 'Vui lòng tích chọn ít nhất một công việc để thêm vào hệ thống.');
      return;
    }
    const targetProject = projects.find((p) => p.id === targetTaskProjectId);
    if (!targetProject) {
      pushToast('error', 'Vui lòng chọn dự án đích (hoặc tạo dự án mới trước) để lưu công việc.');
      return;
    }
    setAddingTasks(true);
    try {
      const chosen: AnalyzedActionItem[] = selectedActionIndexes
        .map((i) => activeAnalysis.actionItems[i])
        .filter(Boolean);
      for (const item of chosen) {
        const isoMatch = item.deadline.match(/\d{4}-\d{2}-\d{2}/);
        await createTask({
          projectId: targetProject.id,
          projectName: targetProject.name,
          title: item.title,
          description: item.notes || `Trích xuất từ Smart Note: "${activeNote.title}"`,
          assigneeName: item.assignee === 'Chưa rõ' ? '' : item.assignee,
          priority: item.priority,
          startDate: getTodayIso(),
          dueDate: isoMatch ? isoMatch[0] : '',
          status: 'TODO',
          notes: item.deadline !== 'Chưa rõ' && !isoMatch ? `Thời hạn trong ghi chú: ${item.deadline}` : '',
          sourceNoteId: activeNote.id,
          ownerId: user.uid,
          memberUids: targetProject.memberUids,
          actorName: profile?.displayName || user.displayName || 'Người dùng',
        });
      }
      setSelectedActionIndexes([]);
      pushToast('success', `Đã thêm ${chosen.length} công việc vào dự án "${targetProject.name}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tạo công việc từ ghi chú.');
    } finally {
      setAddingTasks(false);
    }
  };

  const toggleSelectNoteForDoc = (noteId: string) => {
    setSelectedForDocIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId],
    );
  };

  const notesForDocStudio = useMemo(() => {
    if (selectedForDocIds.length > 0) {
      return smartNotes.filter((n) => selectedForDocIds.includes(n.id));
    }
    return activeNote ? [activeNote] : [];
  }, [selectedForDocIds, smartNotes, activeNote]);

  const handleDeleteNoteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSmartNote(deleteTarget.id);
      if (activeNoteId === deleteTarget.id) {
        setActiveNoteId('');
        loadedNoteIdRef.current = '';
      }
      setSelectedForDocIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      pushToast('success', 'Đã xóa ghi chú.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể xóa ghi chú.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Trung tâm Ghi chú Thông minh — Smart Notes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Ghi lại mọi ý tưởng tự do, để AI phân tích 8 nhóm thông tin và chuyển 1 hoặc nhiều ghi chú thành tài liệu/báo cáo chuẩn mực.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={notesForDocStudio.length === 0}
            onClick={() => setDocStudioOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40 whitespace-nowrap"
          >
            <FileOutput className="w-4 h-4" />
            <span>
              Biến thành Tài liệu / Báo cáo
              {selectedForDocIds.length > 0 ? ` (${selectedForDocIds.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={handleCreateNewNote}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo ghi chú mới</span>
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher */}
      <div className="flex xl:hidden items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
        {(
          [
            { id: 'list', label: `Danh sách (${filteredNotes.length})` },
            { id: 'editor', label: 'Soạn thảo' },
            { id: 'ai', label: 'AI Phân tích 8 nhóm' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobilePane(tab.id)}
            className={`flex-1 py-2 text-xs font-medium rounded-md ${
              mobilePane === tab.id ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Column 1: Folders, Full-text Search & Notes List */}
        <aside
          className={`xl:col-span-3 space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 ${
            mobilePane !== 'list' ? 'hidden xl:block' : ''
          }`}
        >
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm toàn văn ghi chú..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-0.5">
            {FOLDERS.map((f) => {
              const count =
                f.id === 'all' ? smartNotes.length : smartNotes.filter((n) => n.folder === f.id).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolderFilter(f.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-colors ${
                    folderFilter === f.id
                      ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{f.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Filters by Tag & Date */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            {allTags.length > 0 && (
              <select
                aria-label="Lọc theo thẻ"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Tất cả thẻ</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                aria-label="Từ ngày"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="date"
                aria-label="Đến ngày"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Notes List */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 max-h-[460px] overflow-y-auto">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                Chưa có ghi chú nào phù hợp.
              </p>
            ) : (
              filteredNotes.map((note) => {
                const isSelected = note.id === activeNoteId;
                const checkedForDoc = selectedForDocIds.includes(note.id);
                return (
                  <div
                    key={note.id}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checkedForDoc}
                        onChange={() => toggleSelectNoteForDoc(note.id)}
                        aria-label={`Chọn ghi chú ${note.title} để gộp tạo tài liệu`}
                        className="mt-1 rounded border-slate-300 text-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setActiveNoteId(note.id);
                          setMobilePane('editor');
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {note.isPinned ? '[Ghim] ' : ''}
                          {note.title || 'Chưa đặt tiêu đề'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                          {note.rawContent || 'Ghi chú trống...'}
                        </p>
                        <p className="mt-1 text-[10px] font-mono text-slate-400 tabular-nums">
                          {NOTE_FOLDER_LABELS[note.folder]} · {formatDateTimeVi(note.updatedAt)}
                        </p>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Column 2: Large Distraction-Free Smart Note Editor */}
        <section
          className={`xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 ${
            mobilePane !== 'editor' ? 'hidden xl:block' : ''
          }`}
        >
          {!activeNote ? (
            <EmptyState
              title="Chọn hoặc tạo một ghi chú để bắt đầu"
              description="Viết mọi thứ tự nhiên như ghi chép cuộc họp, ý tưởng hay đầu việc phát sinh. AI sẽ tự phân loại thông tin và giúp bạn chuyển thành báo cáo chuyên nghiệp."
              actionLabel="Tạo ghi chú mới ngay"
              onAction={handleCreateNewNote}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    triggerAutosave({
                      title: e.target.value,
                      rawContent,
                      folder,
                      projectId: noteProjectId,
                      tagsStr: tagsInput,
                    });
                  }}
                  placeholder="Tiêu đề ghi chú..."
                  className="flex-1 text-lg font-display font-bold bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePin}
                    aria-label={activeNote.isPinned ? 'Bỏ ghim ghi chú' : 'Ghim ghi chú'}
                    className={`p-2 rounded-lg transition-colors ${
                      activeNote.isPinned
                        ? 'text-blue-600 bg-blue-50 dark:bg-blue-950/40'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(activeNote)}
                    aria-label="Xóa ghi chú này"
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Metadata Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Thư mục ghi chú"
                  value={folder}
                  onChange={(e) => {
                    const nextFolder = e.target.value as NoteFolder;
                    setFolder(nextFolder);
                    triggerAutosave({
                      title,
                      rawContent,
                      folder: nextFolder,
                      projectId: noteProjectId,
                      tagsStr: tagsInput,
                    });
                  }}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {Object.entries(NOTE_FOLDER_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Gắn dự án"
                  value={noteProjectId}
                  onChange={(e) => {
                    const nextProj = e.target.value;
                    setNoteProjectId(nextProj);
                    triggerAutosave({
                      title,
                      rawContent,
                      folder,
                      projectId: nextProj,
                      tagsStr: tagsInput,
                    });
                  }}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Ghi chú cá nhân (không gắn dự án)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Dự án: {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => {
                    setTagsInput(e.target.value);
                    triggerAutosave({
                      title,
                      rawContent,
                      folder,
                      projectId: noteProjectId,
                      tagsStr: e.target.value,
                    });
                  }}
                  placeholder="Gắn thẻ cách nhau bằng dấu phẩy (vd: họp, truyền thông, ngân sách)"
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950"
                />
              </div>

              {/* Large Freeform Textarea */}
              <textarea
                rows={13}
                value={rawContent}
                onChange={(e) => {
                  setRawContent(e.target.value);
                  triggerAutosave({
                    title,
                    rawContent: e.target.value,
                    folder,
                    projectId: noteProjectId,
                    tagsStr: tagsInput,
                  });
                }}
                placeholder='Ghi chú tự do không cần định dạng. Ví dụ: "Hôm nay họp với nhóm truyền thông. Tuần sau phải hoàn thành poster. Minh phụ trách thiết kế, Lan viết nội dung. Ngày 15 cần gửi bản thử. Ngân sách đang cần kiểm tra lại..."'
                className="w-full p-4 text-sm leading-relaxed rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              {/* Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Tạo lúc: {formatDateTimeVi(activeNote.createdAt)} ·{' '}
                    {draftStatus === 'saving'
                      ? 'Đang lưu bản nháp...'
                      : draftStatus === 'saved'
                        ? 'Đã tự động lưu bản nháp'
                        : 'Sẵn sàng'}
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-medium text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{uploadingFile ? 'Đang tải...' : 'Đính kèm ảnh / tài liệu'}</span>
                    <input type="file" className="hidden" onChange={handleUploadAttachment} disabled={uploadingFile} />
                  </label>
                </div>

                {activeNote.attachments.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeNote.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {att.mimeType.startsWith('image/') && (
                            <img
                              src={att.url}
                              alt={att.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                          )}
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 dark:text-blue-400 hover:underline truncate"
                          >
                            {att.name}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          className="text-red-600 hover:underline shrink-0"
                        >
                          Gỡ
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Primary AI Action Bar */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAnalyzeActiveNote}
                  disabled={analyzing || !rawContent.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{analyzing ? 'AI đang phân tích 8 nhóm...' : 'Phân tích ghi chú bằng AI'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDocStudioOpen(true)}
                  disabled={!rawContent.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <FileOutput className="w-4 h-4" />
                  <span>Chuyển thành Tài liệu</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Column 3: AI 8-Category Analysis Panel + Human-in-the-Loop Task Creation */}
        <section
          className={`xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-4 ${
            mobilePane !== 'ai' ? 'hidden xl:block' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI Phân tích 8 nhóm thông tin
            </h2>
            {activeAnalysis && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {formatDateTimeVi(activeAnalysis.createdAt)}
              </span>
            )}
          </div>

          {analyzing ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                Gemini đang đọc và phân loại toàn bộ ghi chú...
              </p>
              <p className="text-xs text-slate-500">
                Trích xuất nhiệm vụ, thời hạn, người phụ trách và phát hiện thông tin còn thiếu.
              </p>
            </div>
          ) : !activeAnalysis ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Chưa có bản phân tích AI cho ghi chú này
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Nhấn <strong>Phân tích ghi chú bằng AI</strong> để trích xuất 8 nhóm thông tin và kiểm tra những nội dung chưa rõ mà không tự suy đoán.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs max-h-[620px] overflow-y-auto pr-1">
              {/* Summary & Topics */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Tóm tắt nội dung</p>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{activeAnalysis.summary}</p>
                {activeAnalysis.detectedTopics.length > 0 && (
                  <p className="text-slate-500 dark:text-slate-400 pt-1">
                    Chủ đề: {activeAnalysis.detectedTopics.join(' · ')}
                  </p>
                )}
              </div>

              {/* Unclear & Missing Info Warning */}
              {(activeAnalysis.unclearItems.length > 0 || activeAnalysis.missingInfo.length > 0) && (
                <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 space-y-1.5">
                  <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Nội dung chưa rõ & Thông tin còn thiếu</span>
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900/90 dark:text-amber-200/90">
                    {activeAnalysis.unclearItems.map((u, i) => (
                      <li key={`u_${i}`}>Chưa rõ: {u}</li>
                    ))}
                    {activeAnalysis.missingInfo.map((m, i) => (
                      <li key={`m_${i}`}>Còn thiếu: {m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 1. Action Items with Human Confirmation */}
              <div className="space-y-2">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  1. Công việc cần thực hiện ({activeAnalysis.actionItems.length})
                </p>
                {activeAnalysis.actionItems.length === 0 ? (
                  <p className="text-slate-500">Không phát hiện nhiệm vụ cụ thể trong ghi chú.</p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {activeAnalysis.actionItems.map((item, idx) => (
                        <label
                          key={idx}
                          className="flex items-start gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <input
                            type="checkbox"
                            checked={selectedActionIndexes.includes(idx)}
                            onChange={() =>
                              setSelectedActionIndexes((prev) =>
                                prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
                              )
                            }
                            className="mt-0.5 rounded border-slate-300 text-blue-600"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Phụ trách: {item.assignee} · Hạn: {item.deadline} · Ưu tiên: {PRIORITY_LABELS[item.priority]}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                    <div className="pt-1 flex flex-col gap-2">
                      {projects.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('projects')}
                          className="text-left text-xs text-blue-600 hover:underline"
                        >
                          Hãy tạo ít nhất 1 dự án trước để lưu các công việc trích xuất này →
                        </button>
                      ) : (
                        <>
                          <select
                            aria-label="Dự án nhận công việc trích xuất"
                            value={targetTaskProjectId}
                            onChange={(e) => setTargetTaskProjectId(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                Thêm vào dự án: {p.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={addingTasks || selectedActionIndexes.length === 0}
                            onClick={handleConfirmCreateTasksFromAnalysis}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {addingTasks
                                ? 'Đang lưu công việc...'
                                : `Xác nhận thêm ${selectedActionIndexes.length} công việc vào dự án`}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Categories 2–8 */}
              {(
                [
                  { num: 2, label: 'Thông tin quan trọng', items: activeAnalysis.keyInfo },
                  { num: 3, label: 'Quyết định đã thống nhất', items: activeAnalysis.decisions },
                  { num: 4, label: 'Vấn đề cần giải quyết', items: activeAnalysis.issues },
                  { num: 5, label: 'Ý tưởng', items: activeAnalysis.ideas },
                  {
                    num: 6,
                    label: 'Thời hạn',
                    items: activeAnalysis.deadlines.map((d) => `${d.dateText}: ${d.description}`),
                  },
                  { num: 7, label: 'Người phụ trách', items: activeAnalysis.assignees },
                  { num: 8, label: 'Nội dung cần theo dõi', items: activeAnalysis.followUps },
                ] as const
              ).map((group) => (
                <div key={group.num} className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {group.num}. {group.label} ({group.items.length})
                  </p>
                  {group.items.length === 0 ? (
                    <p className="text-slate-400">Chưa ghi nhận trong ghi chú.</p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                      {group.items.map((text, i) => (
                        <li key={i} className="leading-relaxed">
                          {text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Notes-to-Document Conversion Studio Modal */}
      {user && (
        <NoteToDocStudioModal
          open={docStudioOpen}
          onClose={() => setDocStudioOpen(false)}
          selectedNotes={notesForDocStudio}
          projects={projects}
          userId={user.uid}
          onSavedToVault={() => {
            setDocStudioOpen(false);
            setActiveTab('documents');
          }}
          pushToast={pushToast}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa ghi chú"
        message={`Bạn có chắc muốn xóa ghi chú "${deleteTarget?.title || ''}"?`}
        confirmLabel="Xóa ghi chú"
        danger
        onConfirm={handleDeleteNoteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
