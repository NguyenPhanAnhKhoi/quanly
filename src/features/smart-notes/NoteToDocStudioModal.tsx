import { useState } from 'react';
import { Sparkles, Copy, Download, Save, GitCompare, Eye, Edit3 } from 'lucide-react';
import {
  AI_EDIT_PRESETS,
  DOCUMENT_TYPES,
  type Project,
  type SmartNote,
  type StructuredTable,
} from '../../types/models';
import {
  apiEditDocumentWithAi,
  apiGenerateDocumentFromNotes,
  downloadExportedFile,
} from '../../services/apiClient';
import { createDocumentRecord } from '../../services/firestoreService';
import { computeSimpleDiff } from '../../utils/projectMetrics';
import { MarkdownViewer, Modal } from '../../components/common/UiPrimitives';

interface DraftVersionSnapshot {
  version: number;
  label: string;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  timestamp: string;
}

export function NoteToDocStudioModal({
  open,
  onClose,
  selectedNotes,
  projects,
  userId,
  onSavedToVault,
  pushToast,
}: {
  open: boolean;
  onClose: () => void;
  selectedNotes: SmartNote[];
  projects: Project[];
  userId: string;
  onSavedToVault: () => void;
  pushToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  // Step 1: 6 output customization parameters
  const [docType, setDocType] = useState(DOCUMENT_TYPES[0]);
  const [style, setStyle] = useState('Chuyên nghiệp, rõ ràng, có cấu trúc');
  const [length, setLength] = useState('Tiêu chuẩn (đầy đủ chi tiết)');
  const [audience, setAudience] = useState('Ban quản lý & Nhóm dự án');
  const [purpose, setPurpose] = useState('Báo cáo tiến độ và lưu trữ dự án');
  const [timeframe, setTimeframe] = useState('');
  const [customInstruction, setCustomInstruction] = useState('');

  // Generated Document & Version History State
  const [generating, setGenerating] = useState(false);
  const [editingAi, setEditingAi] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [savingVault, setSavingVault] = useState(false);

  const [docTitle, setDocTitle] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [structuredTables, setStructuredTables] = useState<StructuredTable[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [versions, setVersions] = useState<DraftVersionSnapshot[]>([]);
  const [customEditPrompt, setCustomEditPrompt] = useState('');

  const [editorMode, setEditorMode] = useState<'preview' | 'edit' | 'diff'>('preview');
  const [diffBaseIdx, setDiffBaseIdx] = useState(0);
  const [vaultProjectId, setVaultProjectId] = useState(selectedNotes[0]?.projectId || '');

  const sourceNotesContext = selectedNotes
    .map((n) => `[${n.title || 'Ghi chú'}]: ${n.rawContent}`)
    .join('\n---\n');

  const handleGenerate = async () => {
    if (selectedNotes.length === 0) {
      pushToast('error', 'Vui lòng chọn ít nhất một ghi chú nguồn.');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiGenerateDocumentFromNotes({
        notes: selectedNotes.map((n) => ({
          id: n.id,
          title: n.title,
          rawContent: n.rawContent,
          createdAt: n.createdAt,
          projectName: projects.find((p) => p.id === n.projectId)?.name || 'Cá nhân',
        })),
        docType,
        style,
        length,
        audience,
        purpose,
        timeframe,
        customInstruction,
      });

      setDocTitle(res.title);
      setContentMarkdown(res.contentMarkdown);
      setStructuredTables(res.structuredTables);
      setWarnings(res.warnings);
      setVersions([
        {
          version: 1,
          label: `Khởi tạo (${docType})`,
          contentMarkdown: res.contentMarkdown,
          structuredTables: res.structuredTables,
          timestamp: new Date().toLocaleTimeString('vi-VN'),
        },
      ]);
      setDiffBaseIdx(0);
      setEditorMode('preview');
      pushToast('success', 'AI đã chuyển đổi ghi chú thành tài liệu chuyên nghiệp.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tạo tài liệu từ ghi chú.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAiEdit = async (instruction: string, label: string) => {
    if (!contentMarkdown.trim()) return;
    setEditingAi(true);
    try {
      const res = await apiEditDocumentWithAi({
        title: docTitle || docType,
        currentMarkdown: contentMarkdown,
        sourceNotesContext,
        instruction,
      });
      setContentMarkdown(res.contentMarkdown);
      if (res.structuredTables.length > 0) setStructuredTables(res.structuredTables);
      setVersions((prev) => [
        ...prev,
        {
          version: prev.length + 1,
          label,
          contentMarkdown: res.contentMarkdown,
          structuredTables: res.structuredTables.length > 0 ? res.structuredTables : structuredTables,
          timestamp: new Date().toLocaleTimeString('vi-VN'),
        },
      ]);
      setCustomEditPrompt('');
      pushToast('success', res.changeSummary || 'Đã cập nhật tài liệu bằng AI.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Chỉnh sửa bằng AI thất bại.');
    } finally {
      setEditingAi(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'xlsx') => {
    if (!contentMarkdown.trim()) return;
    setExporting(format);
    try {
      await downloadExportedFile(format, {
        title: docTitle || docType,
        contentMarkdown,
        structuredTables,
      });
      pushToast('success', `Đã xuất tệp .${format} thành công.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : `Xuất tệp .${format} thất bại.`);
    } finally {
      setExporting(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${docTitle}\n\n${contentMarkdown}`);
      pushToast('success', 'Đã sao chép toàn bộ nội dung tài liệu vào bộ nhớ tạm.');
    } catch {
      pushToast('error', 'Trình duyệt không cho phép sao chép tự động.');
    }
  };

  const handleSaveToVault = async () => {
    if (!contentMarkdown.trim()) return;
    setSavingVault(true);
    try {
      const linkedProject = projects.find((p) => p.id === vaultProjectId);
      await createDocumentRecord({
        title: docTitle.trim() || `${docType} (${new Date().toLocaleDateString('vi-VN')})`,
        projectId: linkedProject ? linkedProject.id : '',
        ownerId: userId,
        accessLevel: linkedProject ? 'project' : 'private',
        allowedUids: linkedProject ? linkedProject.memberUids : [userId],
        docType,
        sourceType: 'ai_from_notes',
        sourceNoteIds: selectedNotes.map((n) => n.id),
        generationConfig: { docType, style, length, audience, purpose, timeframe, customInstruction },
        contentMarkdown,
        structuredTables,
        changeInstruction: `Chuyển đổi từ ${selectedNotes.length} ghi chú Smart Notes`,
      });
      pushToast('success', 'Đã lưu tài liệu vào Kho tài liệu (kèm lịch sử phiên bản).');
      onSavedToVault();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu vào Kho tài liệu.');
    } finally {
      setSavingVault(false);
    }
  };

  const diffLines =
    versions.length > 0
      ? computeSimpleDiff(versions[diffBaseIdx]?.contentMarkdown || '', contentMarkdown)
      : [];

  return (
    <Modal
      open={open}
      title={`Biến Ghi chú thành Tài liệu chuyên nghiệp (${selectedNotes.length} ghi chú nguồn)`}
      onClose={onClose}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-6">
        {/* Customization Panel (6 parameters + custom instruction) */}
        <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              1. Tùy chỉnh đầu ra tài liệu
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Nguồn: {selectedNotes.map((n) => n.title || 'Không tiêu đề').join(' · ')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Loại tài liệu (12 mẫu chuẩn)
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phong cách trình bày
              </label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="Chuyên nghiệp, rõ ràng, có cấu trúc">Chuyên nghiệp, rõ ràng</option>
                <option value="Văn phong hành chính trang trọng">Văn phong hành chính trang trọng</option>
                <option value="Ngắn gọn kiểu điều hành (Executive Summary)">Ngắn gọn kiểu điều hành</option>
                <option value="Kỹ thuật chi tiết kèm bảng theo dõi">Kỹ thuật chi tiết kèm bảng</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Độ dài
              </label>
              <select
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="Ngắn gọn (1 trang)">Ngắn gọn (1 trang)</option>
                <option value="Tiêu chuẩn (đầy đủ chi tiết)">Tiêu chuẩn (đầy đủ chi tiết)</option>
                <option value="Chuyên sâu toàn diện">Chuyên sâu toàn diện</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Đối tượng đọc
              </label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mục đích sử dụng
              </label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Khoảng thời gian báo cáo
              </label>
              <input
                type="text"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                placeholder="Ví dụ: Tuần 1 tháng 12/2026"
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="Yêu cầu bổ sung (ví dụ: có bảng phân công theo từng thành viên và mục cần kiểm tra lại ngân sách)..."
              className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? 'AI đang soạn thảo...' : contentMarkdown ? 'Tạo lại tài liệu' : 'Tạo tài liệu bằng AI'}</span>
            </button>
          </div>
        </section>

        {/* Generated Result + AI Edit Controls + Export */}
        {contentMarkdown && (
          <section className="space-y-4">
            {warnings.length > 0 && (
              <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">Thông tin còn thiếu / chưa có trong ghi chú nguồn (AI không tự bịa):</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Title + Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                aria-label="Tiêu đề tài liệu"
                className="flex-1 min-w-[240px] px-3 py-2 text-base font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
                    editorMode === 'preview' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Xem trước</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('edit')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
                    editorMode === 'edit' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Sửa tay</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('diff')}
                  disabled={versions.length < 2}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md disabled:opacity-40 ${
                    editorMode === 'diff' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>So sánh ({versions.length})</span>
                </button>
              </div>
            </div>

            {/* AI Editing Presets */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                2. Chỉnh sửa tài liệu bằng AI (giữ nguyên dữ liệu gốc, không thêm sự kiện không có nguồn)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {AI_EDIT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={editingAi}
                    onClick={() => handleAiEdit(preset.instruction, preset.label)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customEditPrompt}
                  onChange={(e) => setCustomEditPrompt(e.target.value)}
                  placeholder="Nhập yêu cầu chỉnh sửa khác cho AI..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={editingAi || !customEditPrompt.trim()}
                  onClick={() => handleAiEdit(customEditPrompt, 'Yêu cầu tùy chỉnh')}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 whitespace-nowrap"
                >
                  {editingAi ? 'Đang sửa...' : 'Áp dụng lệnh AI'}
                </button>
              </div>
            </div>

            {/* Document Body / Diff */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-950 max-h-[380px] overflow-y-auto">
              {editorMode === 'preview' && <MarkdownViewer content={contentMarkdown} />}
              {editorMode === 'edit' && (
                <textarea
                  rows={14}
                  value={contentMarkdown}
                  onChange={(e) => setContentMarkdown(e.target.value)}
                  className="w-full font-mono text-xs leading-relaxed bg-transparent focus:outline-none text-slate-800 dark:text-slate-200"
                />
              )}
              {editorMode === 'diff' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">So sánh bản hiện tại với:</span>
                    <select
                      value={diffBaseIdx}
                      onChange={(e) => setDiffBaseIdx(Number(e.target.value))}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {versions.map((v, idx) => (
                        <option key={v.version} value={idx}>
                          v{v.version} — {v.label} ({v.timestamp})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="font-mono text-xs space-y-0.5">
                    {diffLines.map((line, i) => (
                      <div
                        key={i}
                        className={`px-2 py-0.5 rounded ${
                          line.type === 'added'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                            : line.type === 'removed'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 line-through'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  '}
                        {line.text || ' '}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Export & Save Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  disabled={Boolean(exporting)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting === 'pdf' ? 'Đang xuất...' : 'Xuất PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('docx')}
                  disabled={Boolean(exporting)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting === 'docx' ? 'Đang xuất...' : 'Xuất Word (.docx)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('xlsx')}
                  disabled={Boolean(exporting)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting === 'xlsx' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Chọn dự án lưu tài liệu"
                  value={vaultProjectId}
                  onChange={(e) => setVaultProjectId(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Lưu riêng tư (Cá nhân)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Dự án: {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSaveToVault}
                  disabled={savingVault}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingVault ? 'Đang lưu...' : 'Lưu vào Kho tài liệu'}</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </Modal>
  );
}
