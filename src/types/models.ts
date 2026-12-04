export type NavTab =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'smart-notes'
  | 'ai-assistant'
  | 'roadmap'
  | 'reports'
  | 'documents'
  | 'calendar'
  | 'settings';

export type ProjectRole = 'owner' | 'admin' | 'member' | 'viewer';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived';
export type MilestoneStatus = 'planned' | 'active' | 'completed' | 'delayed';
export type TaskStatus = 'TODO' | 'IN PROGRESS' | 'REVIEW' | 'DONE';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type NoteFolder = 'personal' | 'meeting' | 'project' | 'idea' | 'action_required' | 'archived';
export type DocumentAccessLevel = 'private' | 'project' | 'restricted';
export type DocumentSourceType = 'uploaded' | 'ai_from_notes' | 'manual';
export type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'summary';
export type NotificationType = 'deadline_soon' | 'overdue' | 'task_assigned' | 'milestone' | 'system';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  extractedText?: string;
  uploadedAt: string;
}

export interface StructuredTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  theme: 'light' | 'dark';
  dashboardWidgets: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectMemberInfo {
  uid: string;
  displayName: string;
  email: string;
  role: ProjectRole;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  objectives: string;
  scope: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  ownerId: string;
  memberUids: string[];
  memberRoles: Record<string, ProjectRole>;
  memberDirectory: Record<string, { displayName: string; email: string; role: ProjectRole }>;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description: string;
  order: number;
  startDate: string;
  endDate: string;
  status: MilestoneStatus;
  ownerId: string;
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectName: string;
  milestoneId: string;
  title: string;
  description: string;
  assigneeName: string;
  assigneeId: string;
  priority: TaskPriority;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  attachments: AttachmentItem[];
  notes: string;
  sourceNoteId: string;
  ownerId: string;
  memberUids: string[];
  completedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SmartNote {
  id: string;
  ownerId: string;
  projectId: string;
  folder: NoteFolder;
  title: string;
  rawContent: string;
  tags: string[];
  attachments: AttachmentItem[];
  isPinned: boolean;
  latestAnalysisId: string;
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AnalyzedActionItem {
  title: string;
  assignee: string;
  deadline: string;
  priority: TaskPriority;
  notes: string;
}

export interface AnalyzedDeadline {
  dateText: string;
  description: string;
}

export interface NoteAnalysis {
  id: string;
  noteId: string;
  ownerId: string;
  projectId: string;
  memberUids: string[];
  noteContentHash: string;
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
  createdAt: string;
}

export interface DocumentGenerationConfig {
  docType?: string;
  style?: string;
  length?: string;
  audience?: string;
  purpose?: string;
  timeframe?: string;
  customInstruction?: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  projectId: string;
  ownerId: string;
  accessLevel: DocumentAccessLevel;
  allowedUids: string[];
  docType: string;
  sourceType: DocumentSourceType;
  sourceNoteIds: string[];
  generationConfig: DocumentGenerationConfig;
  currentVersion: number;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  aiSummary: string;
  aiExtractedInfo: string;
  fileAttachment?: AttachmentItem;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  docId: string;
  ownerId: string;
  allowedUids: string[];
  versionNumber: number;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  changeInstruction: string;
  editorType: 'user' | 'ai_assisted';
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  ownerId: string;
  projectId: string;
  memberUids: string[];
  title: string;
  periodType: ReportPeriodType;
  startDate: string;
  endDate: string;
  factualData: string;
  aiAnalysis: string;
  aiRecommendations: string;
  unverifiedItems: string;
  sourceRefs: string[];
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  projectId: string;
  actorId: string;
  actorName: string;
  actionType: string;
  targetType: string;
  targetTitle: string;
  memberUids: string[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  projectId: string;
  type: NotificationType;
  title: string;
  message: string;
  targetTab: NavTab;
  isRead: boolean;
  createdAt: string;
}

export interface ChatSourceCitation {
  type: string;
  id: string;
  title: string;
}

export interface ProposedTaskDraft {
  title: string;
  description: string;
  assigneeName: string;
  priority: TaskPriority;
  dueDate: string;
  projectId: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedSources?: ChatSourceCitation[];
  proposedTasks?: ProposedTaskDraft[];
  createdAt: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  projectId: string;
  title: string;
  messages: AiChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_DASHBOARD_WIDGETS: string[] = [
  'kpis',
  'progress_chart',
  'recent_notes',
  'recent_docs',
  'upcoming_schedule',
  'alerts',
];

export const NOTE_FOLDER_LABELS: Record<NoteFolder, string> = {
  personal: 'Ghi chú cá nhân',
  meeting: 'Ghi chú cuộc họp',
  project: 'Ghi chú dự án',
  idea: 'Ý tưởng',
  action_required: 'Công việc cần xử lý',
  archived: 'Ghi chú đã lưu trữ',
};

export const DOCUMENT_TYPES: string[] = [
  'Báo cáo công việc',
  'Báo cáo tiến độ dự án',
  'Báo cáo tổng kết',
  'Biên bản cuộc họp',
  'Kế hoạch triển khai',
  'Kế hoạch tổ chức sự kiện',
  'Bảng phân công nhiệm vụ',
  'Bảng theo dõi tiến độ',
  'Bảng tổng hợp thông tin',
  'Bản đề xuất',
  'Nội dung thuyết trình',
  'Danh sách công việc cần làm',
];

export const AI_EDIT_PRESETS: Array<{ label: string; instruction: string }> = [
  { label: 'Viết lại chuyên nghiệp hơn', instruction: 'Viết lại toàn bộ tài liệu với văn phong chuyên nghiệp, mạch lạc và chuẩn quản trị hơn, giữ nguyên toàn bộ dữ liệu gốc.' },
  { label: 'Rút gọn', instruction: 'Rút gọn nội dung ngắn gọn, súc tích hơn nhưng không bỏ sót thông tin, quyết định hay thời hạn quan trọng.' },
  { label: 'Mở rộng nội dung', instruction: 'Trình bày rõ ràng, diễn giải chi tiết hơn bố cục và ý nghĩa từng mục dựa trên đúng thông tin có trong nguồn, không bịa thêm số liệu.' },
  { label: 'Chuyển thành bảng', instruction: 'Tổ chức lại các thông tin, đầu việc hoặc hạng mục chính thành bảng Markdown và structuredTables rõ ràng, dễ theo dõi.' },
  { label: 'Sắp xếp lại bố cục', instruction: 'Sắp xếp lại thứ tự các mục theo logic ưu tiên từ tổng quan đến chi tiết hành động.' },
  { label: 'Sửa lỗi diễn đạt', instruction: 'Rà soát và sửa toàn bộ lỗi chính tả, ngữ pháp, lặp từ và câu văn tối nghĩa tiếng Việt.' },
  { label: 'Văn phong hành chính', instruction: 'Chuyển đổi sang văn phong hành chính - báo cáo trang trọng, chuẩn mực công sở Việt Nam.' },
  { label: 'Bổ sung phần đánh giá', instruction: 'Bổ sung mục Đánh giá hiện trạng dựa hoàn toàn trên dữ liệu thực tế hiện có trong tài liệu, tách rõ nhận định với số liệu gốc.' },
  { label: 'Tạo phần kết luận', instruction: 'Bổ sung mục Kết luận & Bước tiếp theo súc tích ở cuối tài liệu.' },
];

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'TODO',
  'IN PROGRESS': 'IN PROGRESS',
  REVIEW: 'REVIEW',
  DONE: 'DONE',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Đang lập kế hoạch',
  active: 'Đang hoạt động',
  on_hold: 'Tạm dừng',
  completed: 'Đã hoàn thành',
  archived: 'Đã lưu trữ',
};

export const ROLE_LABELS: Record<ProjectRole, string> = {
  owner: 'Chủ dự án',
  admin: 'Quản trị',
  member: 'Thành viên',
  viewer: 'Người xem',
};
