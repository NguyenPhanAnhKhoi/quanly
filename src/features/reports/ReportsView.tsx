import React, { useMemo, useState } from 'react';
import { Sparkles, Download, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { ReportPeriodType, ReportRecord } from '../../types/models';
import { createReportRecord, deleteReportRecord } from '../../services/firestoreService';
import { apiGenerateMultiSourceReport, downloadExportedFile } from '../../services/apiClient';
import { formatDateTimeVi, getTodayIso } from '../../utils/projectMetrics';
import { ConfirmDialog, EmptyState, MarkdownViewer } from '../../components/common/UiPrimitives';

const PERIOD_LABELS: Record<ReportPeriodType, string> = {
  daily: 'Báo cáo theo ngày',
  weekly: 'Báo cáo theo tuần',
  monthly: 'Báo cáo theo tháng',
  summary: 'Báo cáo tổng kết dự án',
};

export function ReportsView() {
  const { user, projects, tasks, smartNotes, documents, reports, selectedProjectId, pushToast } = useApp();

  const [periodType, setPeriodType] = useState<ReportPeriodType>('weekly');
  const [reportProjectId, setReportProjectId] = useState(selectedProjectId || '');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState(getTodayIso());
  const [generating, setGenerating] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<ReportRecord | null>(null);

  const scopedReports = useMemo(
    () => (selectedProjectId ? reports.filter((r) => r.projectId === selectedProjectId) : reports),
    [reports, selectedProjectId],
  );

  const activeReport = useMemo(
    () => scopedReports.find((r) => r.id === selectedReportId) || scopedReports[0] || null,
    [scopedReports, selectedReportId],
  );

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setGenerating(true);
    try {
      const proj = projects.find((p) => p.id === reportProjectId);
      const scopedTasks = reportProjectId ? tasks.filter((t) => t.projectId === reportProjectId) : tasks;
      const scopedNotes = reportProjectId ? smartNotes.filter((n) => n.projectId === reportProjectId) : smartNotes;
      const scopedDocs = reportProjectId ? documents.filter((d) => d.projectId === reportProjectId) : documents;

      const aiRes = await apiGenerateMultiSourceReport({
        periodType,
        startDate,
        endDate,
        projectName: proj?.name || 'Toàn bộ dự án',
        tasks: scopedTasks.map((t) => ({
          title: t.title,
          status: t.status,
          priority: t.priority,
          assigneeName: t.assigneeName,
          dueDate: t.dueDate,
        })),
        notes: scopedNotes.map((n) => ({
          title: n.title,
          rawContent: n.rawContent.slice(0, 1500),
          updatedAt: n.updatedAt,
        })),
        documents: scopedDocs.map((d) => ({
          title: d.title,
          docType: d.docType,
          aiSummary: d.aiSummary || d.contentMarkdown.slice(0, 500),
        })),
      });

      const id = await createReportRecord({
        ownerId: user.uid,
        projectId: proj ? proj.id : '',
        memberUids: proj ? proj.memberUids : [user.uid],
        title: aiRes.title,
        periodType,
        startDate,
        endDate,
        factualData: aiRes.factualData,
        aiAnalysis: aiRes.aiAnalysis,
        aiRecommendations: aiRes.aiRecommendations,
        unverifiedItems: aiRes.unverifiedItems,
        sourceRefs: aiRes.sourceRefs,
      });
      setSelectedReportId(id);
      pushToast('success', 'Đã tạo và lưu báo cáo đa nguồn tách rõ 4 lớp thông tin.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể tổng hợp báo cáo.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportReport = async (report: ReportRecord, format: 'pdf' | 'docx' | 'xlsx') => {
    const combinedMarkdown = [
      `# ${report.title}`,
      `Loại báo cáo: ${PERIOD_LABELS[report.periodType]} · Từ ${report.startDate} đến ${report.endDate}`,
      `## 1. Dữ liệu thực tế`,
      report.factualData,
      `## 2. Nội dung do AI phân tích`,
      report.aiAnalysis,
      `## 3. Đề xuất của AI`,
      report.aiRecommendations,
      `## 4. Thông tin chưa được xác minh`,
      report.unverifiedItems,
    ].join('\n\n');

    try {
      await downloadExportedFile(format, { title: report.title, contentMarkdown: combinedMarkdown });
      pushToast('success', `Đã xuất báo cáo định dạng .${format}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Xuất báo cáo thất bại.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteReportRecord(deleteTarget.id);
    setDeleteTarget(null);
    pushToast('success', 'Đã xóa báo cáo.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
          Báo cáo Tiến độ & Tổng hợp Đa nguồn
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tổng hợp tự động từ nhiệm vụ, Smart Notes và tài liệu, phân tách minh bạch 4 lớp: Dữ liệu thực tế, AI phân tích, Đề xuất AI và Thông tin chưa xác minh.
        </p>
      </div>

      {/* Report Generator Bar */}
      <form
        onSubmit={handleGenerateReport}
        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Loại báo cáo</label>
          <select
            value={periodType}
            onChange={(e) => setPeriodType(e.target.value as ReportPeriodType)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {Object.entries(PERIOD_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phạm vi dự án</label>
          <select
            value={reportProjectId}
            onChange={(e) => setReportProjectId(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">Toàn bộ dự án</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Từ ngày</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Đến ngày</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4" />
          <span>{generating ? 'Đang tổng hợp...' : 'Tạo báo cáo AI'}</span>
        </button>
      </form>

      {scopedReports.length === 0 ? (
        <EmptyState
          title="Chưa có báo cáo nào được lưu"
          description="Chọn loại báo cáo (ngày, tuần, tháng, tổng kết) và nhấn Tạo báo cáo AI để tổng hợp từ dữ liệu thực tế hiện có."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 divide-y divide-slate-200 dark:divide-slate-800">
            {scopedReports.map((r) => (
              <div
                key={r.id}
                className={`p-3.5 flex items-start justify-between gap-2 ${
                  activeReport?.id === r.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedReportId(r.id)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{r.title}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {PERIOD_LABELS[r.periodType]} · {formatDateTimeVi(r.createdAt)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(r)}
                  aria-label={`Xóa báo cáo ${r.title}`}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </aside>

          {activeReport && (
            <section className="lg:col-span-8 space-y-4">
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeReport.title}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {PERIOD_LABELS[activeReport.periodType]} · {activeReport.startDate} → {activeReport.endDate}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportReport(activeReport, 'pdf')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport(activeReport, 'docx')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Word</span>
                  </button>
                </div>
              </div>

              {/* 4 Distinct Transparent Layers */}
              <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900/60 space-y-2">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  1. Dữ liệu thực tế (Tổng hợp trực tiếp từ hệ thống)
                </p>
                <MarkdownViewer content={activeReport.factualData} />
              </div>

              <div className="p-5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900/60 space-y-2">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  2. Nội dung do AI phân tích
                </p>
                <MarkdownViewer content={activeReport.aiAnalysis} />
              </div>

              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  3. Đề xuất của AI (Cần người dùng xem xét)
                </p>
                <MarkdownViewer content={activeReport.aiRecommendations} />
              </div>

              <div className="p-5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  4. Thông tin chưa được xác minh / Còn thiếu
                </p>
                <MarkdownViewer content={activeReport.unverifiedItems} />
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa báo cáo"
        message={`Xóa báo cáo "${deleteTarget?.title || ''}" khỏi lịch sử?`}
        confirmLabel="Xóa"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
