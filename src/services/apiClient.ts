import type {
  AnalyzedActionItem,
  AnalyzedDeadline,
  AttachmentItem,
  ChatSourceCitation,
  ProposedTaskDraft,
  ReportPeriodType,
  StructuredTable,
} from '../types/models';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Yêu cầu thất bại (mã ${res.status}).`);
  }
  return data as T;
}

export async function uploadAttachmentFile(file: File): Promise<AttachmentItem> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/files/upload', {
    method: 'POST',
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Tải tệp lên thất bại.');
  }
  return data as AttachmentItem;
}

export interface ApiNoteAnalysisResponse {
  summary: string;
  detectedTopics: string[];
  actionItems: AnalyzedActionItem[];
  keyInfo: string[];
  decisions: string[];
  issues: string[];
  ideas: string[];
  deadlines: AnalyzedDeadline[];
  assignees: string[];
  followUps: string[];
  unclearItems: string[];
  missingInfo: string[];
}

export function apiAnalyzeSmartNote(payload: {
  title: string;
  rawContent: string;
  attachmentsText?: string;
  projectName?: string;
}): Promise<ApiNoteAnalysisResponse> {
  return postJson<ApiNoteAnalysisResponse>('/api/ai/analyze-note', payload);
}

export interface ApiGeneratedDocResponse {
  title: string;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  warnings: string[];
}

export function apiGenerateDocumentFromNotes(payload: {
  notes: Array<{ id: string; title: string; rawContent: string; createdAt?: string; projectName?: string }>;
  docType: string;
  style: string;
  length: string;
  audience: string;
  purpose: string;
  timeframe: string;
  customInstruction?: string;
}): Promise<ApiGeneratedDocResponse> {
  return postJson<ApiGeneratedDocResponse>('/api/ai/generate-document', payload);
}

export function apiEditDocumentWithAi(payload: {
  title: string;
  currentMarkdown: string;
  sourceNotesContext?: string;
  instruction: string;
}): Promise<{ contentMarkdown: string; structuredTables: StructuredTable[]; changeSummary: string }> {
  return postJson('/api/ai/edit-document', payload);
}

export function apiChatWithAssistant(payload: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspaceContext: unknown;
}): Promise<{
  reply: string;
  citedSources: ChatSourceCitation[];
  proposedTasks: ProposedTaskDraft[];
}> {
  return postJson('/api/ai/chat', payload);
}

export interface ApiPlanResponse {
  summary: string;
  phases: Array<{
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    tasks: Array<{
      title: string;
      description: string;
      priority: 'low' | 'medium' | 'high' | 'urgent';
      suggestedDueDate: string;
      dependencies: string;
      suggestedResource: string;
    }>;
  }>;
  risks: string[];
  dependencyNotes: string[];
}

export function apiGenerateAiPlan(payload: {
  goal: string;
  projectName: string;
  startDate?: string;
  endDate?: string;
  teamSize?: string;
  constraints?: string;
  existingTasksSummary?: string;
}): Promise<ApiPlanResponse> {
  return postJson<ApiPlanResponse>('/api/ai/plan', payload);
}

export function apiSummarizeDocument(payload: {
  title: string;
  content: string;
}): Promise<{ summary: string; extractedInfo: string }> {
  return postJson('/api/ai/summarize-document', payload);
}

export function apiGenerateMultiSourceReport(payload: {
  periodType: ReportPeriodType;
  startDate: string;
  endDate: string;
  projectName: string;
  tasks: Array<{ title: string; status: string; priority: string; assigneeName: string; dueDate: string }>;
  notes: Array<{ title: string; rawContent: string; updatedAt: string }>;
  documents: Array<{ title: string; docType: string; aiSummary: string }>;
}): Promise<{
  title: string;
  factualData: string;
  aiAnalysis: string;
  aiRecommendations: string;
  unverifiedItems: string;
  sourceRefs: string[];
}> {
  return postJson('/api/ai/generate-report', payload);
}

export async function downloadExportedFile(
  format: 'pdf' | 'docx' | 'xlsx',
  payload: { title: string; contentMarkdown: string; structuredTables?: StructuredTable[] },
): Promise<void> {
  const res = await fetch(`/api/export/${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Xuất tệp .${format} thất bại.`);
  }
  const blob = await res.blob();
  const safeBase =
    payload.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 60) || 'tai-lieu-ai-project-hub';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
