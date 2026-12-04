import { GoogleGenAI, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Chưa cấu hình khóa GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa trong phần Settings > Secrets để sử dụng trợ lý AI.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Khóa API Gemini không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra khóa API trong bảng Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Hệ thống AI tạm thời vượt giới hạn lượt gọi. Vui lòng thử lại sau ít phút hoặc nâng cấp gói API Key trong Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `Lỗi kết nối dịch vụ AI Gemini: ${raw}`,
  };
}

export interface AnalyzedActionItem {
  title: string;
  assignee: string;
  deadline: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  notes: string;
}

export interface AnalyzedDeadline {
  dateText: string;
  description: string;
}

export interface SmartNoteAnalysisResult {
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

export function normalizeSmartNoteAnalysis(raw: Partial<SmartNoteAnalysisResult>): SmartNoteAnalysisResult {
  const safeStrArr = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? arr
          .map((item) => String(item ?? '').trim())
          .filter(Boolean)
          .slice(0, 30)
      : [];

  const validPriorities = new Set(['low', 'medium', 'high', 'urgent']);

  const actionItems: AnalyzedActionItem[] = Array.isArray(raw.actionItems)
    ? raw.actionItems
        .filter((item) => item && typeof item.title === 'string' && item.title.trim().length > 0)
        .slice(0, 30)
        .map((item) => ({
          title: String(item.title).trim(),
          assignee: item.assignee && String(item.assignee).trim() ? String(item.assignee).trim() : 'Chưa rõ',
          deadline: item.deadline && String(item.deadline).trim() ? String(item.deadline).trim() : 'Chưa rõ',
          priority: validPriorities.has(String(item.priority)) ? (item.priority as AnalyzedActionItem['priority']) : 'medium',
          notes: item.notes ? String(item.notes).trim() : '',
        }))
    : [];

  const deadlines: AnalyzedDeadline[] = Array.isArray(raw.deadlines)
    ? raw.deadlines
        .filter((item) => item && (item.dateText || item.description))
        .slice(0, 20)
        .map((item) => ({
          dateText: item.dateText && String(item.dateText).trim() ? String(item.dateText).trim() : 'Chưa rõ',
          description: String(item.description ?? '').trim(),
        }))
    : [];

  return {
    summary: typeof raw.summary === 'string' && raw.summary.trim() ? raw.summary.trim() : 'Không có đủ thông tin để tóm tắt.',
    detectedTopics: safeStrArr(raw.detectedTopics).slice(0, 15),
    actionItems,
    keyInfo: safeStrArr(raw.keyInfo),
    decisions: safeStrArr(raw.decisions).slice(0, 20),
    issues: safeStrArr(raw.issues).slice(0, 20),
    ideas: safeStrArr(raw.ideas).slice(0, 20),
    deadlines,
    assignees: safeStrArr(raw.assignees).slice(0, 20),
    followUps: safeStrArr(raw.followUps).slice(0, 20),
    unclearItems: safeStrArr(raw.unclearItems).slice(0, 20),
    missingInfo: safeStrArr(raw.missingInfo).slice(0, 20),
  };
}

export async function analyzeSmartNote(params: {
  title: string;
  rawContent: string;
  attachmentsText?: string;
  projectName?: string;
}): Promise<SmartNoteAnalysisResult> {
  const ai = getAiClient();
  const prompt = [
    `Dự án liên quan: ${params.projectName || 'Ghi chú cá nhân / Chưa gắn dự án'}`,
    `Tiêu đề ghi chú: ${params.title || '(Chưa đặt tiêu đề)'}`,
    '--- NỘI DUNG GHI CHÚ THÔ ---',
    params.rawContent,
    params.attachmentsText ? `\n--- NỘI DUNG TỆP ĐÍNH KÈM ---\n${params.attachmentsText}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là chuyên gia phân tích nghiệp vụ dự án phần mềm bằng tiếng Việt. ' +
        'Hãy đọc toàn bộ ghi chú thô và phân loại chính xác thành 8 nhóm thông tin cùng phần tóm tắt, chủ đề, nội dung chưa rõ và thông tin còn thiếu. ' +
        'NGUYÊN TẮC BẮT BUỘC: TUYỆT ĐỐI KHÔNG tự suy đoán hoặc bịa đặt tên người, ngày hạn, số liệu hay sự kiện không xuất hiện trong ghi chú. ' +
        'Nếu công việc không ghi rõ người phụ trách hoặc thời hạn, bắt buộc điền giá trị chính xác là "Chưa rõ" và liệt kê vào missingInfo hoặc unclearItems.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: 'Tóm tắt súc tích toàn bộ nội dung ghi chú bằng tiếng Việt' },
          detectedTopics: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Các chủ đề chính được đề cập' },
          actionItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                assignee: { type: Type.STRING, description: 'Tên người phụ trách hoặc "Chưa rõ"' },
                deadline: { type: Type.STRING, description: 'Thời hạn nguyên văn trong ghi chú hoặc "Chưa rõ"' },
                priority: { type: Type.STRING, enum: ['low', 'medium', 'high', 'urgent'] },
                notes: { type: Type.STRING },
              },
              required: ['title', 'assignee', 'deadline', 'priority', 'notes'],
            },
          },
          keyInfo: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Thông tin quan trọng' },
          decisions: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Quyết định đã thống nhất' },
          issues: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Vấn đề cần giải quyết / rủi ro' },
          ideas: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Ý tưởng mới đề xuất' },
          deadlines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dateText: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ['dateText', 'description'],
            },
          },
          assignees: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Danh sách người phụ trách được nhắc tới' },
          followUps: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Nội dung cần theo dõi thêm' },
          unclearItems: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Nội dung mơ hồ hoặc chưa rõ nghĩa' },
          missingInfo: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Thông tin còn thiếu (ví dụ thiếu hạn chót, thiếu người phụ trách, thiếu số liệu ngân sách)' },
        },
        required: [
          'summary',
          'detectedTopics',
          'actionItems',
          'keyInfo',
          'decisions',
          'issues',
          'ideas',
          'deadlines',
          'assignees',
          'followUps',
          'unclearItems',
          'missingInfo',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<SmartNoteAnalysisResult>;
  return normalizeSmartNoteAnalysis(parsed);
}

export interface StructuredTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface GeneratedDocumentResult {
  title: string;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  warnings: string[];
}

export async function generateDocumentFromNotes(params: {
  notes: Array<{ id: string; title: string; rawContent: string; createdAt?: string; projectName?: string }>;
  docType: string;
  style: string;
  length: string;
  audience: string;
  purpose: string;
  timeframe: string;
  customInstruction?: string;
}): Promise<GeneratedDocumentResult> {
  const ai = getAiClient();
  const notesText = params.notes
    .map(
      (n, idx) =>
        `[GHI CHÚ #${idx + 1} | ID: ${n.id} | Tiêu đề: ${n.title || 'Không tiêu đề'} | Ngày: ${n.createdAt || 'Chưa rõ'} | Dự án: ${n.projectName || 'Cá nhân'}]\n${n.rawContent}`,
    )
    .join('\n\n---\n\n');

  const prompt = [
    `Hãy chuyển đổi các ghi chú nguồn bên dưới thành tài liệu chuyên nghiệp theo cấu hình:`,
    `- Loại tài liệu: ${params.docType}`,
    `- Phong cách trình bày: ${params.style}`,
    `- Độ dài mong muốn: ${params.length}`,
    `- Đối tượng đọc: ${params.audience}`,
    `- Mục đích sử dụng: ${params.purpose}`,
    `- Khoảng thời gian báo cáo: ${params.timeframe || 'Theo nội dung ghi chú'}`,
    params.customInstruction ? `- Yêu cầu bổ sung của người dùng: ${params.customInstruction}` : '',
    '',
    '=== CÁC GHI CHÚ NGUỒN (CHỈ ĐƯỢC DÙNG DỮ LIỆU TỪ ĐÂY) ===',
    notesText,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là chuyên gia soạn thảo tài liệu và báo cáo quản trị dự án bằng tiếng Việt. ' +
        'Hãy biên soạn tài liệu có cấu trúc rõ ràng bằng Markdown (# Tiêu đề, ## Mục lớn, danh sách, bảng Markdown khi phù hợp) và đồng thời trích xuất các bảng dữ liệu vào mảng structuredTables (để người dùng xuất Excel .xlsx nếu cần). ' +
        'QUY TẮC TUYỆT ĐỐI: KHÔNG BỊA ĐẶT số liệu, tên người, ngày tháng hoặc sự kiện không có trong các ghi chú nguồn. ' +
        'Nếu tài liệu cần một mục mà ghi chú nguồn chưa cung cấp thông tin, hãy ghi rõ "[Chưa có dữ liệu trong ghi chú nguồn — cần bổ sung]" và liệt kê vào mảng warnings.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Tiêu đề chuyên nghiệp cho tài liệu' },
          contentMarkdown: { type: Type.STRING, description: 'Nội dung đầy đủ định dạng Markdown bằng tiếng Việt' },
          structuredTables: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
              },
              required: ['title', 'headers', 'rows'],
            },
          },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Các thông tin còn thiếu hoặc chưa rõ trong ghi chú nguồn',
          },
        },
        required: ['title', 'contentMarkdown', 'structuredTables', 'warnings'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<GeneratedDocumentResult>;
  return {
    title: parsed.title?.trim() || `${params.docType} — Tổng hợp từ ghi chú`,
    contentMarkdown: parsed.contentMarkdown?.trim() || '',
    structuredTables: Array.isArray(parsed.structuredTables) ? parsed.structuredTables.slice(0, 10) : [],
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String).slice(0, 20) : [],
  };
}

export async function editDocumentWithAi(params: {
  title: string;
  currentMarkdown: string;
  sourceNotesContext?: string;
  instruction: string;
}): Promise<{ contentMarkdown: string; structuredTables: StructuredTable[]; changeSummary: string }> {
  const ai = getAiClient();
  const prompt = [
    `Tiêu đề tài liệu: ${params.title}`,
    `Yêu cầu chỉnh sửa: ${params.instruction}`,
    '--- NỘI DUNG TÀI LIỆU HIỆN TẠI ---',
    params.currentMarkdown,
    params.sourceNotesContext
      ? `\n--- GHI CHÚ NGUỒN GỐC (ĐỂ ĐỐI CHIẾU, KHÔNG BỊA THÊM DỮ LIỆU NGOÀI NGUỒN) ---\n${params.sourceNotesContext}`
      : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là biên tập viên tài liệu dự án chuyên nghiệp bằng tiếng Việt. ' +
        'Thực hiện đúng yêu cầu chỉnh sửa của người dùng trên tài liệu hiện có. ' +
        'NGUYÊN TẮC BẮT BUỘC: KHÔNG được tự ý thêm số liệu, ngày tháng, kết quả hay sự kiện không có trong tài liệu gốc hoặc ghi chú nguồn.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          contentMarkdown: { type: Type.STRING },
          structuredTables: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              required: ['title', 'headers', 'rows'],
            },
          },
          changeSummary: { type: Type.STRING, description: 'Tóm tắt ngắn gọn các thay đổi đã thực hiện' },
        },
        required: ['contentMarkdown', 'structuredTables', 'changeSummary'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    contentMarkdown?: string;
    structuredTables?: StructuredTable[];
    changeSummary?: string;
  };
  return {
    contentMarkdown: parsed.contentMarkdown?.trim() || params.currentMarkdown,
    structuredTables: Array.isArray(parsed.structuredTables) ? parsed.structuredTables.slice(0, 10) : [],
    changeSummary: parsed.changeSummary?.trim() || 'Đã cập nhật nội dung tài liệu theo yêu cầu.',
  };
}

export interface ChatResponsePayload {
  reply: string;
  citedSources: Array<{ type: string; id: string; title: string }>;
  proposedTasks: Array<{
    title: string;
    description: string;
    assigneeName: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    dueDate: string;
    projectId: string;
  }>;
}

export async function chatWithProjectAssistant(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  workspaceContext: {
    projects: Array<{ id: string; name: string; status: string; objectives: string; startDate: string; endDate: string }>;
    tasks: Array<{ id: string; projectId: string; projectName: string; title: string; status: string; priority: string; assigneeName: string; dueDate: string }>;
    notes: Array<{ id: string; projectId: string; folder: string; title: string; rawContent: string; tags: string[]; updatedAt: string }>;
    documents: Array<{ id: string; projectId: string; title: string; docType: string; aiSummary: string; contentSnippet: string }>;
    milestones: Array<{ id: string; projectId: string; title: string; status: string; startDate: string; endDate: string }>;
  };
}): Promise<ChatResponsePayload> {
  const ai = getAiClient();
  const today = new Date().toISOString().slice(0, 10);

  const historyStr = params.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Người dùng' : 'Trợ lý AI'}: ${m.content}`)
    .join('\n');

  const contextJson = JSON.stringify(params.workspaceContext, null, 2).slice(0, 60000);

  const prompt = [
    `Ngày hiện tại: ${today}`,
    '=== DỮ LIỆU THỰC TẾ CỦA HỆ THỐNG (CHỈ ĐƯỢC DÙNG DỮ LIỆU NÀY) ===',
    contextJson,
    historyStr ? `\n=== LỊCH SỬ HỘI THOẠI ===\n${historyStr}` : '',
    `\n=== CÂU HỎI HIỆN TẠI CỦA NGƯỜI DÙNG ===\n${params.question}`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là Trợ lý AI Trung tâm của AI Project Hub, trả lời hoàn toàn bằng tiếng Việt chuyên nghiệp, rõ ràng. ' +
        'NGUYÊN TẮC CỐT LÕI: ' +
        '1. CHỈ dựa trên dữ liệu thực tế trong khối workspaceContext được cung cấp. Nếu danh sách dự án/công việc/ghi chú/tài liệu đang trống, hãy trả lời trung thực là hệ thống chưa có dữ liệu và hướng dẫn người dùng tạo dữ liệu thật — tuyệt đối KHÔNG bịa đặt. ' +
        '2. Luôn liệt kê nguồn liên quan (ghi chú, tài liệu, dự án, công việc) vào mảng citedSources. ' +
        '3. Bạn KHÔNG có quyền tự ghi hay xóa dữ liệu. Nếu người dùng yêu cầu đề xuất nhiệm vụ mới hoặc bạn phát hiện nhiệm vụ cần thêm từ ghi chú, hãy đưa vào mảng proposedTasks để người dùng xem xét và bấm xác nhận trước khi lưu.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING, description: 'Câu trả lời tiếng Việt chi tiết bằng Markdown' },
          citedSources: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, enum: ['project', 'task', 'note', 'document', 'milestone'] },
                id: { type: Type.STRING },
                title: { type: Type.STRING },
              },
              required: ['type', 'id', 'title'],
            },
          },
          proposedTasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                assigneeName: { type: Type.STRING },
                priority: { type: Type.STRING, enum: ['low', 'medium', 'high', 'urgent'] },
                dueDate: { type: Type.STRING, description: 'Định dạng YYYY-MM-DD hoặc để trống nếu chưa rõ' },
                projectId: { type: Type.STRING },
              },
              required: ['title', 'description', 'assigneeName', 'priority', 'dueDate', 'projectId'],
            },
          },
        },
        required: ['reply', 'citedSources', 'proposedTasks'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ChatResponsePayload>;
  return {
    reply: parsed.reply?.trim() || 'Không thể xử lý câu hỏi lúc này.',
    citedSources: Array.isArray(parsed.citedSources) ? parsed.citedSources.slice(0, 20) : [],
    proposedTasks: Array.isArray(parsed.proposedTasks) ? parsed.proposedTasks.slice(0, 15) : [],
  };
}

export interface AiPlanResult {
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

export async function generateAiPlan(params: {
  goal: string;
  projectName: string;
  startDate?: string;
  endDate?: string;
  teamSize?: string;
  constraints?: string;
  existingTasksSummary?: string;
}): Promise<AiPlanResult> {
  const ai = getAiClient();
  const prompt = [
    `Dự án: ${params.projectName}`,
    `Mục tiêu lớn cần lập kế hoạch: ${params.goal}`,
    `Thời gian dự kiến: ${params.startDate || 'Chưa xác định'} đến ${params.endDate || 'Chưa xác định'}`,
    `Nguồn lực / quy mô nhóm: ${params.teamSize || 'Chưa xác định'}`,
    `Ràng buộc / lưu ý bổ sung: ${params.constraints || 'Không có'}`,
    params.existingTasksSummary ? `Các công việc đã có trong dự án:\n${params.existingTasksSummary}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là Giám đốc Kỹ thuật và Quản lý Dự án Phần mềm cấp cao. Hãy phân rã mục tiêu thành các giai đoạn (phases) và công việc cụ thể (tasks) theo thứ tự ưu tiên, thời hạn gợi ý (YYYY-MM-DD nếu có khung thời gian đầu vào, nếu không để trống), sự phụ thuộc giữa công việc, nguồn lực đề xuất và các rủi ro trễ hạn. Trả lời 100% tiếng Việt.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          phases: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                startDate: { type: Type.STRING },
                endDate: { type: Type.STRING },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      priority: { type: Type.STRING, enum: ['low', 'medium', 'high', 'urgent'] },
                      suggestedDueDate: { type: Type.STRING },
                      dependencies: { type: Type.STRING },
                      suggestedResource: { type: Type.STRING },
                    },
                    required: ['title', 'description', 'priority', 'suggestedDueDate', 'dependencies', 'suggestedResource'],
                  },
                },
              },
              required: ['title', 'description', 'startDate', 'endDate', 'tasks'],
            },
          },
          risks: { type: Type.ARRAY, items: { type: Type.STRING } },
          dependencyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['summary', 'phases', 'risks', 'dependencyNotes'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<AiPlanResult>;
  return {
    summary: parsed.summary?.trim() || 'Đã lập kế hoạch dự thảo.',
    phases: Array.isArray(parsed.phases) ? parsed.phases.slice(0, 8) : [],
    risks: Array.isArray(parsed.risks) ? parsed.risks.map(String).slice(0, 15) : [],
    dependencyNotes: Array.isArray(parsed.dependencyNotes) ? parsed.dependencyNotes.map(String).slice(0, 15) : [],
  };
}

export async function summarizeDocumentWithAi(params: {
  title: string;
  content: string;
}): Promise<{ summary: string; extractedInfo: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Tiêu đề tài liệu: ${params.title}\n\nNội dung:\n${params.content.slice(0, 40000)}`,
    config: {
      systemInstruction:
        'Bạn là trợ lý phân tích tài liệu dự án tiếng Việt. Hãy tóm tắt ngắn gọn và trích xuất các thông tin quan trọng (mục tiêu, yêu cầu, mốc thời gian, quyết định, rủi ro) chỉ dựa trên nội dung tài liệu cung cấp. Không tự thêm thông tin ngoài nguồn.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: 'Tóm tắt súc tích tài liệu' },
          extractedInfo: { type: Type.STRING, description: 'Các ý chính, số liệu, quyết định và đầu mục trích xuất được dạng Markdown' },
        },
        required: ['summary', 'extractedInfo'],
      },
    },
  });
  const parsed = JSON.parse((response.text ?? '{}').trim()) as { summary?: string; extractedInfo?: string };
  return {
    summary: parsed.summary?.trim() || 'Chưa có đủ nội dung để tóm tắt.',
    extractedInfo: parsed.extractedInfo?.trim() || 'Không trích xuất được thông tin bổ sung.',
  };
}

export interface MultiSourceReportResult {
  title: string;
  factualData: string;
  aiAnalysis: string;
  aiRecommendations: string;
  unverifiedItems: string;
  sourceRefs: string[];
}

export async function generateMultiSourceReport(params: {
  periodType: 'daily' | 'weekly' | 'monthly' | 'summary';
  startDate: string;
  endDate: string;
  projectName: string;
  tasks: Array<{ title: string; status: string; priority: string; assigneeName: string; dueDate: string }>;
  notes: Array<{ title: string; rawContent: string; updatedAt: string }>;
  documents: Array<{ title: string; docType: string; aiSummary: string }>;
}): Promise<MultiSourceReportResult> {
  const ai = getAiClient();
  const periodLabel: Record<string, string> = {
    daily: 'Báo cáo theo ngày',
    weekly: 'Báo cáo theo tuần',
    monthly: 'Báo cáo theo tháng',
    summary: 'Báo cáo tổng kết dự án',
  };

  const prompt = [
    `Loại báo cáo: ${periodLabel[params.periodType] || params.periodType}`,
    `Dự án: ${params.projectName}`,
    `Khoảng thời gian: ${params.startDate} đến ${params.endDate}`,
    '--- DỮ LIỆU CÔNG VIỆC THỰC TẾ ---',
    JSON.stringify(params.tasks.slice(0, 100)),
    '--- DỮ LIỆU GHI CHÚ THỰC TẾ ---',
    JSON.stringify(params.notes.slice(0, 30)),
    '--- DỮ LIỆU TÀI LIỆU THỰC TẾ ---',
    JSON.stringify(params.documents.slice(0, 20)),
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là chuyên gia báo cáo quản trị dự án bằng tiếng Việt. Hãy tổng hợp dữ liệu từ nhiệm vụ, ghi chú và tài liệu thành 4 phần tách biệt tuyệt đối: ' +
        '1. factualData: CHỈ liệt kê dữ liệu, số liệu và sự kiện thực tế có trong đầu vào. ' +
        '2. aiAnalysis: Phân tích tiến độ, xu hướng, điểm nghẽn rút ra từ dữ liệu thực tế. ' +
        '3. aiRecommendations: Các đề xuất hành động cụ thể, có thể kiểm chứng. ' +
        '4. unverifiedItems: Liệt kê các thông tin còn thiếu, chưa rõ hạn, chưa rõ người phụ trách hoặc chưa có nguồn xác minh. ' +
        'TUYỆT ĐỐI không trộn lẫn suy luận vào factualData và không bịa đặt số liệu.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          factualData: { type: Type.STRING },
          aiAnalysis: { type: Type.STRING },
          aiRecommendations: { type: Type.STRING },
          unverifiedItems: { type: Type.STRING },
          sourceRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['title', 'factualData', 'aiAnalysis', 'aiRecommendations', 'unverifiedItems', 'sourceRefs'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<MultiSourceReportResult>;
  return {
    title: parsed.title?.trim() || `${periodLabel[params.periodType]} — ${params.projectName}`,
    factualData: parsed.factualData?.trim() || 'Chưa có dữ liệu thực tế trong khoảng thời gian này.',
    aiAnalysis: parsed.aiAnalysis?.trim() || 'Chưa đủ dữ liệu để phân tích.',
    aiRecommendations: parsed.aiRecommendations?.trim() || 'Hãy bổ sung nhiệm vụ và ghi chú để AI đưa ra đề xuất.',
    unverifiedItems: parsed.unverifiedItems?.trim() || 'Không ghi nhận mục chưa xác minh.',
    sourceRefs: Array.isArray(parsed.sourceRefs) ? parsed.sourceRefs.map(String).slice(0, 30) : [],
  };
}
