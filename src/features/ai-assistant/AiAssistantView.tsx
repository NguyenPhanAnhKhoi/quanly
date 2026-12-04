import React, { useMemo, useState } from 'react';
import { Send, Plus, Trash2, Sparkles, CheckCircle2, Compass, MessageSquare } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  PRIORITY_LABELS,
  type AiChatMessage,
  type ProposedTaskDraft,
} from '../../types/models';
import {
  createAiConversation,
  createMilestone,
  createTask,
  deleteAiConversation,
  updateAiConversation,
} from '../../services/firestoreService';
import {
  apiChatWithAssistant,
  apiGenerateAiPlan,
  type ApiPlanResponse,
} from '../../services/apiClient';
import { formatDateTimeVi, getTodayIso } from '../../utils/projectMetrics';
import { MarkdownViewer } from '../../components/common/UiPrimitives';

const QUICK_PROMPTS = [
  'Những công việc nào tôi đã ghi chú nhưng chưa thực hiện?',
  'Phát hiện các nhiệm vụ đang quá hạn hoặc có nguy cơ trễ hạn cao.',
  'Những vấn đề nào từ ghi chú và công việc hiện tại cần ưu tiên xử lý?',
  'Tóm tắt tổng thể tiến độ các dự án và ghi chú mới nhất của tôi.',
];

export function AiAssistantView() {
  const {
    user,
    profile,
    projects,
    milestones,
    tasks,
    smartNotes,
    documents,
    aiConversations,
    selectedProjectId,
    setActiveTab,
    pushToast,
  } = useApp();

  const [mode, setMode] = useState<'chat' | 'planning'>('chat');
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [approvingTaskKey, setApprovingTaskKey] = useState<string | null>(null);

  // AI Planning state
  const [planProjectId, setPlanProjectId] = useState(selectedProjectId || projects[0]?.id || '');
  const [planGoal, setPlanGoal] = useState('');
  const [planStart, setPlanStart] = useState(getTodayIso());
  const [planEnd, setPlanEnd] = useState('');
  const [planTeamSize, setPlanTeamSize] = useState('');
  const [planConstraints, setPlanConstraints] = useState('');
  const [planning, setPlanning] = useState(false);
  const [planResult, setPlanResult] = useState<ApiPlanResponse | null>(null);
  const [selectedPlanPhaseIndexes, setSelectedPlanPhaseIndexes] = useState<number[]>([]);
  const [applyingPlan, setApplyingPlan] = useState(false);

  const activeConv = useMemo(
    () => aiConversations.find((c) => c.id === activeConvId) || aiConversations[0] || null,
    [aiConversations, activeConvId],
  );

  const buildWorkspaceContext = () => {
    const scopedProjects = selectedProjectId
      ? projects.filter((p) => p.id === selectedProjectId)
      : projects;
    const scopedTasks = selectedProjectId ? tasks.filter((t) => t.projectId === selectedProjectId) : tasks;
    const scopedNotes = selectedProjectId
      ? smartNotes.filter((n) => n.projectId === selectedProjectId || !n.projectId)
      : smartNotes;
    const scopedDocs = selectedProjectId
      ? documents.filter((d) => d.projectId === selectedProjectId || !d.projectId)
      : documents;
    const scopedMilestones = selectedProjectId
      ? milestones.filter((m) => m.projectId === selectedProjectId)
      : milestones;

    return {
      projects: scopedProjects.slice(0, 20).map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        objectives: p.objectives.slice(0, 500),
        startDate: p.startDate,
        endDate: p.endDate,
      })),
      tasks: scopedTasks.slice(0, 80).map((t) => ({
        id: t.id,
        projectId: t.projectId,
        projectName: t.projectName,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assigneeName: t.assigneeName,
        dueDate: t.dueDate,
      })),
      notes: scopedNotes.slice(0, 30).map((n) => ({
        id: n.id,
        projectId: n.projectId,
        folder: n.folder,
        title: n.title,
        rawContent: n.rawContent.slice(0, 2000),
        tags: n.tags,
        updatedAt: n.updatedAt,
      })),
      documents: scopedDocs.slice(0, 20).map((d) => ({
        id: d.id,
        projectId: d.projectId,
        title: d.title,
        docType: d.docType,
        aiSummary: d.aiSummary.slice(0, 600),
        contentSnippet: d.contentMarkdown.slice(0, 1000),
      })),
      milestones: scopedMilestones.slice(0, 30).map((m) => ({
        id: m.id,
        projectId: m.projectId,
        title: m.title,
        status: m.status,
        startDate: m.startDate,
        endDate: m.endDate,
      })),
    };
  };

  const handleSendQuestion = async (customText?: string) => {
    if (!user) return;
    const qText = (customText ?? question).trim();
    if (!qText) return;

    setSending(true);
    setQuestion('');
    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: qText,
      createdAt: new Date().toISOString(),
    };

    try {
      const history = (activeConv?.messages || []).map((m) => ({ role: m.role, content: m.content }));
      const aiRes = await apiChatWithAssistant({
        question: qText,
        history,
        workspaceContext: buildWorkspaceContext(),
      });

      const assistantMsg: AiChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: aiRes.reply,
        citedSources: aiRes.citedSources,
        proposedTasks: aiRes.proposedTasks,
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...(activeConv?.messages || []), userMsg, assistantMsg];

      if (activeConv) {
        await updateAiConversation(activeConv.id, {
          title: activeConv.title,
          projectId: selectedProjectId,
          messages: nextMessages,
        });
      } else {
        const newId = await createAiConversation({
          userId: user.uid,
          projectId: selectedProjectId,
          title: qText.slice(0, 70),
          messages: nextMessages,
        });
        setActiveConvId(newId);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Trợ lý AI gặp lỗi khi xử lý câu hỏi.');
    } finally {
      setSending(false);
    }
  };

  const handleNewConversation = async () => {
    if (!user) return;
    const id = await createAiConversation({
      userId: user.uid,
      projectId: selectedProjectId,
      title: `Hội thoại ${new Date().toLocaleTimeString('vi-VN')}`,
      messages: [],
    });
    setActiveConvId(id);
  };

  const handleConfirmSingleProposedTask = async (taskDraft: ProposedTaskDraft, key: string) => {
    if (!user) return;
    const proj =
      projects.find((p) => p.id === taskDraft.projectId) ||
      projects.find((p) => p.id === selectedProjectId) ||
      projects[0];
    if (!proj) {
      pushToast('error', 'Vui lòng tạo ít nhất 1 dự án trước khi lưu nhiệm vụ đề xuất.');
      setActiveTab('projects');
      return;
    }
    setApprovingTaskKey(key);
    try {
      await createTask({
        projectId: proj.id,
        projectName: proj.name,
        title: taskDraft.title,
        description: taskDraft.description,
        assigneeName: taskDraft.assigneeName === 'Chưa rõ' ? '' : taskDraft.assigneeName,
        priority: taskDraft.priority,
        startDate: getTodayIso(),
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(taskDraft.dueDate) ? taskDraft.dueDate : '',
        status: 'TODO',
        ownerId: user.uid,
        memberUids: proj.memberUids,
        actorName: profile?.displayName || user.displayName || 'Người dùng',
      });
      pushToast('success', `Đã thêm nhiệm vụ "${taskDraft.title}" vào dự án "${proj.name}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Không thể lưu nhiệm vụ.');
    } finally {
      setApprovingTaskKey(null);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planGoal.trim()) {
      pushToast('error', 'Vui lòng mô tả mục tiêu cần lập kế hoạch.');
      return;
    }
    const proj = projects.find((p) => p.id === planProjectId);
    const existingSummary = proj
      ? tasks
          .filter((t) => t.projectId === proj.id)
          .slice(0, 30)
          .map((t) => `- ${t.title} (${t.status}, hạn: ${t.dueDate || 'chưa đặt'})`)
          .join('\n')
      : '';

    setPlanning(true);
    try {
      const res = await apiGenerateAiPlan({
        goal: planGoal,
        projectName: proj?.name || 'Dự án mới',
        startDate: planStart,
        endDate: planEnd,
        teamSize: planTeamSize,
        constraints: planConstraints,
        existingTasksSummary: existingSummary,
      });
      setPlanResult(res);
      setSelectedPlanPhaseIndexes(res.phases.map((_, i) => i));
      pushToast('success', 'AI đã lập bản kế hoạch dự thảo. Hãy kiểm tra và xác nhận trước khi áp dụng.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'AI Planning thất bại.');
    } finally {
      setPlanning(false);
    }
  };

  const handleApplyPlanToProject = async () => {
    if (!user || !planResult) return;
    const proj = projects.find((p) => p.id === planProjectId);
    if (!proj) {
      pushToast('error', 'Vui lòng chọn một dự án hợp lệ để áp dụng kế hoạch.');
      return;
    }
    if (selectedPlanPhaseIndexes.length === 0) {
      pushToast('error', 'Hãy chọn ít nhất 1 giai đoạn để thêm vào dự án.');
      return;
    }
    setApplyingPlan(true);
    try {
      const existingCount = milestones.filter((m) => m.projectId === proj.id).length;
      let createdTaskCount = 0;
      for (let idx = 0; idx < selectedPlanPhaseIndexes.length; idx += 1) {
        const phase = planResult.phases[selectedPlanPhaseIndexes[idx]];
        if (!phase) continue;
        const msId = await createMilestone({
          projectId: proj.id,
          title: phase.title,
          description: phase.description,
          order: existingCount + idx + 1,
          startDate: /^\d{4}-\d{2}-\d{2}$/.test(phase.startDate) ? phase.startDate : '',
          endDate: /^\d{4}-\d{2}-\d{2}$/.test(phase.endDate) ? phase.endDate : '',
          status: 'planned',
          ownerId: user.uid,
          memberUids: proj.memberUids,
          actorName: profile?.displayName || user.displayName || 'Người dùng',
        });

        for (const t of phase.tasks) {
          await createTask({
            projectId: proj.id,
            projectName: proj.name,
            milestoneId: msId,
            title: t.title,
            description: `${t.description}${t.dependencies ? `\nPhụ thuộc: ${t.dependencies}` : ''}${t.suggestedResource ? `\nNguồn lực gợi ý: ${t.suggestedResource}` : ''}`,
            assigneeName: '',
            priority: t.priority,
            startDate: /^\d{4}-\d{2}-\d{2}$/.test(phase.startDate) ? phase.startDate : getTodayIso(),
            dueDate: /^\d{4}-\d{2}-\d{2}$/.test(t.suggestedDueDate) ? t.suggestedDueDate : '',
            status: 'TODO',
            ownerId: user.uid,
            memberUids: proj.memberUids,
            actorName: profile?.displayName || user.displayName || 'Người dùng',
          });
          createdTaskCount += 1;
        }
      }
      pushToast(
        'success',
        `Đã áp dụng ${selectedPlanPhaseIndexes.length} giai đoạn và ${createdTaskCount} nhiệm vụ vào "${proj.name}".`,
      );
      setPlanResult(null);
      setActiveTab('roadmap');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Áp dụng kế hoạch thất bại.');
    } finally {
      setApplyingPlan(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Trợ lý AI Trung tâm & AI Planning
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Kết nối Gemini API thực tế với dữ liệu dự án, Smart Notes và Kho tài liệu. AI chỉ đọc dữ liệu và luôn chờ bạn duyệt trước khi lưu.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md ${
              mode === 'chat' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Trò chuyện AI</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('planning')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md ${
              mode === 'planning' ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>AI Lập kế hoạch (Planning)</span>
          </button>
        </div>
      </div>

      {mode === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Conversation History Sidebar */}
          <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-3 space-y-3">
            <button
              type="button"
              onClick={handleNewConversation}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Cuộc trò chuyện mới</span>
            </button>
            <div className="space-y-1 max-h-[480px] overflow-y-auto">
              {aiConversations.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">Chưa có lịch sử hội thoại.</p>
              ) : (
                aiConversations.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs ${
                      activeConv?.id === c.id
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveConvId(c.id)}
                      className="flex-1 text-left truncate"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAiConversation(c.id)}
                      aria-label={`Xóa hội thoại ${c.title}`}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* Chat Canvas */}
          <section className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col min-h-[560px]">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>
                Ngữ cảnh dữ liệu thật đang kết nối: {projects.length} dự án · {tasks.length} công việc · {smartNotes.length} Smart Notes · {documents.length} tài liệu
              </span>
            </div>

            <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[460px]">
              {(!activeConv || activeConv.messages.length === 0) && (
                <div className="space-y-4 py-6">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Đặt câu hỏi bằng tiếng Việt hoặc chọn nhanh gợi ý phân tích:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {QUICK_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        disabled={sending}
                        onClick={() => handleSendQuestion(p)}
                        className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300 leading-relaxed transition-colors"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeConv?.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl p-4 text-sm ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <MarkdownViewer content={msg.content} />
                    )}

                    {/* Source Citations */}
                    {msg.citedSources && msg.citedSources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Nguồn trích dẫn: </span>
                        {msg.citedSources.map((s) => `${s.title} (${s.type})`).join(' · ')}
                      </div>
                    )}

                    {/* Human-in-the-loop Proposed Tasks */}
                    {msg.proposedTasks && msg.proposedTasks.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Đề xuất nhiệm vụ từ AI (cần bạn xác nhận mới lưu vào dự án):
                        </p>
                        {msg.proposedTasks.map((pt, idx) => {
                          const key = `${msg.id}_${idx}`;
                          return (
                            <div
                              key={key}
                              className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">{pt.title}</p>
                                <p className="text-slate-500 dark:text-slate-400">
                                  Phụ trách: {pt.assigneeName || 'Chưa rõ'} · Hạn: {pt.dueDate || 'Chưa rõ'} · Ưu tiên:{' '}
                                  {PRIORITY_LABELS[pt.priority]}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={approvingTaskKey === key}
                                onClick={() => handleConfirmSingleProposedTask(pt, key)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{approvingTaskKey === key ? 'Đang lưu...' : 'Xác nhận thêm'}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <span className="mt-1 text-[10px] font-mono text-slate-400">
                    {formatDateTimeVi(msg.createdAt)}
                  </span>
                </div>
              ))}

              {sending && (
                <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                  Trợ lý AI Gemini đang đối chiếu dữ liệu dự án & Smart Notes...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendQuestion();
              }}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={sending}
                placeholder="Hỏi về dự án, công việc trễ hạn, ghi chú hoặc yêu cầu tổng hợp báo cáo..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={sending || !question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>Gửi</span>
              </button>
            </form>
          </section>
        </div>
      ) : (
        /* AI Planning Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGeneratePlan}
            className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nhập mục tiêu để AI lập kế hoạch triển khai
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dự án áp dụng
              </label>
              <select
                value={planProjectId}
                onChange={(e) => setPlanProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">-- Chọn dự án --</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mục tiêu lớn *
              </label>
              <textarea
                rows={4}
                required
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                placeholder="Ví dụ: Xây dựng và ra mắt cổng đăng ký sự kiện trực tuyến trong 6 tuần gồm đăng nhập, quản lý vé và báo cáo thống kê."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ngày bắt đầu
                </label>
                <input
                  type="date"
                  value={planStart}
                  onChange={(e) => setPlanStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hạn đích
                </label>
                <input
                  type="date"
                  value={planEnd}
                  onChange={(e) => setPlanEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Quy mô nhóm / nguồn lực hiện có
              </label>
              <input
                type="text"
                value={planTeamSize}
                onChange={(e) => setPlanTeamSize(e.target.value)}
                placeholder="Ví dụ: 1 PM, 2 Frontend, 1 Backend, 1 QA"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ràng buộc / lưu ý
              </label>
              <textarea
                rows={2}
                value={planConstraints}
                onChange={(e) => setPlanConstraints(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={planning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{planning ? 'AI đang phân rã kế hoạch...' : 'Lập kế hoạch dự thảo bằng AI'}</span>
            </button>
          </form>

          <section className="lg:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-5">
            {!planResult ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bản kế hoạch dự thảo sẽ hiển thị tại đây để bạn xét duyệt
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  AI sẽ chia mục tiêu thành các giai đoạn, đầu việc, thứ tự ưu tiên, phụ thuộc và phân tích rủi ro trễ hạn. Không có dữ liệu nào được lưu cho đến khi bạn nhấn Xác nhận.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Đề xuất kế hoạch triển khai (Chờ xác nhận)
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{planResult.summary}</p>
                </div>

                <div className="space-y-3">
                  {planResult.phases.map((phase, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2.5"
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedPlanPhaseIndexes.includes(idx)}
                          onChange={() =>
                            setSelectedPlanPhaseIndexes((prev) =>
                              prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
                            )
                          }
                          className="mt-1 rounded border-slate-300 text-blue-600"
                        />
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Giai đoạn {idx + 1}: {phase.title}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            {phase.startDate || 'Chưa rõ'} → {phase.endDate || 'Chưa rõ'} · {phase.tasks.length} công việc
                          </p>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{phase.description}</p>
                        </div>
                      </label>
                      <ul className="pl-6 space-y-1.5 text-xs">
                        {phase.tasks.map((t, ti) => (
                          <li key={ti} className="text-slate-700 dark:text-slate-300">
                            <span className="font-medium text-slate-900 dark:text-slate-100">{t.title}</span> — Ưu tiên:{' '}
                            {PRIORITY_LABELS[t.priority]} · Hạn gợi ý: {t.suggestedDueDate || 'Chưa rõ'}
                            {t.dependencies ? ` · Phụ thuộc: ${t.dependencies}` : ''}
                            {t.suggestedResource ? ` · Nguồn lực: ${t.suggestedResource}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {planResult.risks.length > 0 && (
                  <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 text-xs space-y-1">
                    <p className="font-semibold text-amber-900 dark:text-amber-200">Phân tích nguy cơ trễ hạn & Rủi ro:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-900/90 dark:text-amber-200/90">
                      {planResult.risks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPlanResult(null)}
                    className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Hủy bản nháp
                  </button>
                  <button
                    type="button"
                    disabled={applyingPlan || !planProjectId || selectedPlanPhaseIndexes.length === 0}
                    onClick={handleApplyPlanToProject}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {applyingPlan
                        ? 'Đang thêm vào dự án...'
                        : `Xác nhận áp dụng ${selectedPlanPhaseIndexes.length} giai đoạn vào dự án`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
