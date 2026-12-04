import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import {
  DEFAULT_DASHBOARD_WIDGETS,
  type ActivityLog,
  type AiChatMessage,
  type AiConversation,
  type AttachmentItem,
  type DocumentAccessLevel,
  type DocumentGenerationConfig,
  type DocumentRecord,
  type DocumentSourceType,
  type DocumentVersion,
  type Milestone,
  type MilestoneStatus,
  type NoteAnalysis,
  type NoteFolder,
  type NotificationItem,
  type NotificationType,
  type Project,
  type ProjectRole,
  type ProjectStatus,
  type ReportPeriodType,
  type ReportRecord,
  type SmartNote,
  type StructuredTable,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type UserProfile,
} from '../types/models';
import { sanitizeString } from '../utils/projectMetrics';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

// ---------------------------------------------------------
// User Profile
// ---------------------------------------------------------
export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        displayName: data.displayName || user.displayName || 'Người dùng',
        email: data.email || user.email || '',
        photoURL: data.photoURL || user.photoURL || '',
        theme: data.theme === 'dark' ? 'dark' : 'light',
        dashboardWidgets: Array.isArray(data.dashboardWidgets) && data.dashboardWidgets.length > 0
          ? data.dashboardWidgets
          : DEFAULT_DASHBOARD_WIDGETS,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    }

    const payload = {
      uid: user.uid,
      displayName: sanitizeString(user.displayName || user.email?.split('@')[0] || 'Người dùng', 120),
      email: sanitizeString(user.email || '', 200),
      photoURL: sanitizeString(user.photoURL || '', 500),
      theme: 'light' as const,
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'theme' | 'dashboardWidgets'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = sanitizeString(updates.displayName, 120);
    if (updates.theme !== undefined) payload.theme = updates.theme;
    if (updates.dashboardWidgets !== undefined) payload.dashboardWidgets = updates.dashboardWidgets.slice(0, 20);
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------
// Realtime Subscriptions (Strictly scoped to authenticated UID)
// ---------------------------------------------------------
export function subscribeProjects(uid: string, cb: (items: Project[]) => void): Unsubscribe {
  const q = query(collection(db, 'projects'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: Project[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: data.name || '',
            description: data.description || '',
            objectives: data.objectives || '',
            scope: data.scope || '',
            startDate: data.startDate || '',
            endDate: data.endDate || '',
            status: data.status || 'active',
            ownerId: data.ownerId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            memberRoles: data.memberRoles || {},
            memberDirectory: data.memberDirectory || {},
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'projects'),
  );
}

export function subscribeMilestones(uid: string, cb: (items: Milestone[]) => void): Unsubscribe {
  const q = query(collection(db, 'milestones'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: Milestone[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            projectId: data.projectId || '',
            title: data.title || '',
            description: data.description || '',
            order: typeof data.order === 'number' ? data.order : 0,
            startDate: data.startDate || '',
            endDate: data.endDate || '',
            status: data.status || 'planned',
            ownerId: data.ownerId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => a.order - b.order);
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'milestones'),
  );
}

export function subscribeTasks(uid: string, cb: (items: Task[]) => void): Unsubscribe {
  const q = query(collection(db, 'tasks'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: Task[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            projectId: data.projectId || '',
            projectName: data.projectName || '',
            milestoneId: data.milestoneId || '',
            title: data.title || '',
            description: data.description || '',
            assigneeName: data.assigneeName || '',
            assigneeId: data.assigneeId || '',
            priority: data.priority || 'medium',
            startDate: data.startDate || '',
            dueDate: data.dueDate || '',
            status: data.status || 'TODO',
            attachments: Array.isArray(data.attachments) ? data.attachments : [],
            notes: data.notes || '',
            sourceNoteId: data.sourceNoteId || '',
            ownerId: data.ownerId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            completedAt: data.completedAt || '',
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'tasks'),
  );
}

export function subscribeSmartNotes(uid: string, cb: (items: SmartNote[]) => void): Unsubscribe {
  const q = query(collection(db, 'smartNotes'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: SmartNote[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: data.ownerId || '',
            projectId: data.projectId || '',
            folder: data.folder || 'personal',
            title: data.title || '',
            rawContent: data.rawContent || '',
            tags: Array.isArray(data.tags) ? data.tags : [],
            attachments: Array.isArray(data.attachments) ? data.attachments : [],
            isPinned: Boolean(data.isPinned),
            latestAnalysisId: data.latestAnalysisId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
        });
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'smartNotes'),
  );
}

export function subscribeNoteAnalyses(uid: string, cb: (items: NoteAnalysis[]) => void): Unsubscribe {
  const q = query(collection(db, 'noteAnalyses'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: NoteAnalysis[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            noteId: data.noteId || '',
            ownerId: data.ownerId || '',
            projectId: data.projectId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            noteContentHash: data.noteContentHash || '',
            summary: data.summary || '',
            detectedTopics: Array.isArray(data.detectedTopics) ? data.detectedTopics : [],
            actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
            keyInfo: Array.isArray(data.keyInfo) ? data.keyInfo : [],
            decisions: Array.isArray(data.decisions) ? data.decisions : [],
            issues: Array.isArray(data.issues) ? data.issues : [],
            ideas: Array.isArray(data.ideas) ? data.ideas : [],
            deadlines: Array.isArray(data.deadlines) ? data.deadlines : [],
            assignees: Array.isArray(data.assignees) ? data.assignees : [],
            followUps: Array.isArray(data.followUps) ? data.followUps : [],
            unclearItems: Array.isArray(data.unclearItems) ? data.unclearItems : [],
            missingInfo: Array.isArray(data.missingInfo) ? data.missingInfo : [],
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'noteAnalyses'),
  );
}

export function subscribeDocuments(uid: string, cb: (items: DocumentRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'documents'), where('allowedUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: DocumentRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title || '',
            projectId: data.projectId || '',
            ownerId: data.ownerId || '',
            accessLevel: data.accessLevel || 'private',
            allowedUids: Array.isArray(data.allowedUids) ? data.allowedUids : [],
            docType: data.docType || 'Tài liệu dự án',
            sourceType: data.sourceType || 'manual',
            sourceNoteIds: Array.isArray(data.sourceNoteIds) ? data.sourceNoteIds : [],
            generationConfig: data.generationConfig || {},
            currentVersion: typeof data.currentVersion === 'number' ? data.currentVersion : 1,
            contentMarkdown: data.contentMarkdown || '',
            structuredTables: Array.isArray(data.structuredTables) ? data.structuredTables : [],
            aiSummary: data.aiSummary || '',
            aiExtractedInfo: data.aiExtractedInfo || '',
            fileAttachment: data.fileAttachment,
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'documents'),
  );
}

export function subscribeDocumentVersions(
  docId: string,
  uid: string,
  cb: (items: DocumentVersion[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'documents', docId, 'versions'),
    where('allowedUids', 'array-contains', uid),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: DocumentVersion[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            docId: data.docId || docId,
            ownerId: data.ownerId || '',
            allowedUids: Array.isArray(data.allowedUids) ? data.allowedUids : [],
            versionNumber: typeof data.versionNumber === 'number' ? data.versionNumber : 1,
            contentMarkdown: data.contentMarkdown || '',
            structuredTables: Array.isArray(data.structuredTables) ? data.structuredTables : [],
            changeInstruction: data.changeInstruction || '',
            editorType: (data.editorType === 'ai_assisted' ? 'ai_assisted' : 'user') as DocumentVersion['editorType'],
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.versionNumber - a.versionNumber);
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `documents/${docId}/versions`),
  );
}

export function subscribeReports(uid: string, cb: (items: ReportRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'reports'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: ReportRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: data.ownerId || '',
            projectId: data.projectId || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            title: data.title || '',
            periodType: data.periodType || 'weekly',
            startDate: data.startDate || '',
            endDate: data.endDate || '',
            factualData: data.factualData || '',
            aiAnalysis: data.aiAnalysis || '',
            aiRecommendations: data.aiRecommendations || '',
            unverifiedItems: data.unverifiedItems || '',
            sourceRefs: Array.isArray(data.sourceRefs) ? data.sourceRefs : [],
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports'),
  );
}

export function subscribeActivities(uid: string, cb: (items: ActivityLog[]) => void): Unsubscribe {
  const q = query(collection(db, 'activities'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: ActivityLog[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            projectId: data.projectId || '',
            actorId: data.actorId || '',
            actorName: data.actorName || '',
            actionType: data.actionType || '',
            targetType: data.targetType || '',
            targetTitle: data.targetTitle || '',
            memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100);
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'activities'),
  );
}

export function subscribeNotifications(uid: string, cb: (items: NotificationItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: NotificationItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId || uid,
            projectId: data.projectId || '',
            type: data.type || 'system',
            title: data.title || '',
            message: data.message || '',
            targetTab: data.targetTab || 'dashboard',
            isRead: Boolean(data.isRead),
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'notifications'),
  );
}

export function subscribeAiConversations(uid: string, cb: (items: AiConversation[]) => void): Unsubscribe {
  const q = query(collection(db, 'aiConversations'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: AiConversation[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId || uid,
            projectId: data.projectId || '',
            title: data.title || 'Cuộc trò chuyện mới',
            messages: Array.isArray(data.messages) ? data.messages : [],
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'aiConversations'),
  );
}

// ---------------------------------------------------------
// CRUD Operations (Strictly Validated for firestore.rules)
// ---------------------------------------------------------
export async function logProjectActivity(params: {
  projectId: string;
  actorId: string;
  actorName: string;
  actionType: string;
  targetType: string;
  targetTitle: string;
  memberUids: string[];
}): Promise<void> {
  if (!params.projectId) return;
  const id = makeId('act');
  try {
    await setDoc(doc(db, 'activities', id), {
      projectId: params.projectId,
      actorId: params.actorId,
      actorName: sanitizeString(params.actorName, 120),
      actionType: sanitizeString(params.actionType, 64),
      targetType: sanitizeString(params.targetType, 64),
      targetTitle: sanitizeString(params.targetTitle, 240),
      memberUids: params.memberUids.slice(0, 50),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activities/${id}`);
  }
}

export async function createProject(params: {
  name: string;
  description: string;
  objectives: string;
  scope: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  owner: { uid: string; displayName: string; email: string };
}): Promise<string> {
  const id = makeId('proj');
  try {
    await setDoc(doc(db, 'projects', id), {
      name: sanitizeString(params.name, 160),
      description: sanitizeString(params.description, 4000),
      objectives: sanitizeString(params.objectives, 4000),
      scope: sanitizeString(params.scope, 4000),
      startDate: sanitizeString(params.startDate, 32),
      endDate: sanitizeString(params.endDate, 32),
      status: params.status,
      ownerId: params.owner.uid,
      memberUids: [params.owner.uid],
      memberRoles: { [params.owner.uid]: 'owner' },
      memberDirectory: {
        [params.owner.uid]: {
          displayName: sanitizeString(params.owner.displayName, 120),
          email: sanitizeString(params.owner.email, 200),
          role: 'owner',
        },
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logProjectActivity({
      projectId: id,
      actorId: params.owner.uid,
      actorName: params.owner.displayName,
      actionType: 'tạo mới',
      targetType: 'Dự án',
      targetTitle: params.name,
      memberUids: [params.owner.uid],
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${id}`);
  }
}

export async function updateProjectInfo(
  projectId: string,
  updates: {
    name: string;
    description: string;
    objectives: string;
    scope: string;
    startDate: string;
    endDate: string;
    status: ProjectStatus;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      name: sanitizeString(updates.name, 160),
      description: sanitizeString(updates.description, 4000),
      objectives: sanitizeString(updates.objectives, 4000),
      scope: sanitizeString(updates.scope, 4000),
      startDate: sanitizeString(updates.startDate, 32),
      endDate: sanitizeString(updates.endDate, 32),
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function updateProjectMembers(
  projectId: string,
  memberUids: string[],
  memberRoles: Record<string, ProjectRole>,
  memberDirectory: Record<string, { displayName: string; email: string; role: ProjectRole }>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      memberUids: memberUids.slice(0, 50),
      memberRoles,
      memberDirectory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

export async function createMilestone(params: {
  projectId: string;
  title: string;
  description: string;
  order: number;
  startDate: string;
  endDate: string;
  status: MilestoneStatus;
  ownerId: string;
  memberUids: string[];
  actorName: string;
}): Promise<string> {
  const id = makeId('ms');
  try {
    await setDoc(doc(db, 'milestones', id), {
      projectId: params.projectId,
      title: sanitizeString(params.title, 160),
      description: sanitizeString(params.description, 2000),
      order: Math.max(0, Math.min(500, Math.floor(params.order))),
      startDate: sanitizeString(params.startDate, 32),
      endDate: sanitizeString(params.endDate, 32),
      status: params.status,
      ownerId: params.ownerId,
      memberUids: params.memberUids.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logProjectActivity({
      projectId: params.projectId,
      actorId: params.ownerId,
      actorName: params.actorName,
      actionType: 'thêm giai đoạn',
      targetType: 'Lộ trình',
      targetTitle: params.title,
      memberUids: params.memberUids,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `milestones/${id}`);
  }
}

export async function updateMilestone(
  milestoneId: string,
  updates: {
    title: string;
    description: string;
    order: number;
    startDate: string;
    endDate: string;
    status: MilestoneStatus;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'milestones', milestoneId), {
      title: sanitizeString(updates.title, 160),
      description: sanitizeString(updates.description, 2000),
      order: Math.max(0, Math.min(500, Math.floor(updates.order))),
      startDate: sanitizeString(updates.startDate, 32),
      endDate: sanitizeString(updates.endDate, 32),
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `milestones/${milestoneId}`);
  }
}

export async function deleteMilestone(milestoneId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'milestones', milestoneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `milestones/${milestoneId}`);
  }
}

export async function createTask(params: {
  projectId: string;
  projectName: string;
  milestoneId?: string;
  title: string;
  description: string;
  assigneeName: string;
  assigneeId?: string;
  priority: TaskPriority;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  attachments?: AttachmentItem[];
  notes?: string;
  sourceNoteId?: string;
  ownerId: string;
  memberUids: string[];
  actorName: string;
}): Promise<string> {
  const id = makeId('task');
  try {
    await setDoc(doc(db, 'tasks', id), {
      projectId: params.projectId,
      projectName: sanitizeString(params.projectName, 160),
      milestoneId: sanitizeString(params.milestoneId || '', 128),
      title: sanitizeString(params.title, 200),
      description: sanitizeString(params.description, 5000),
      assigneeName: sanitizeString(params.assigneeName, 120),
      assigneeId: sanitizeString(params.assigneeId || '', 128),
      priority: params.priority,
      startDate: sanitizeString(params.startDate, 32),
      dueDate: sanitizeString(params.dueDate, 32),
      status: params.status,
      attachments: (params.attachments || []).slice(0, 10),
      notes: sanitizeString(params.notes || '', 4000),
      sourceNoteId: sanitizeString(params.sourceNoteId || '', 128),
      ownerId: params.ownerId,
      memberUids: params.memberUids.slice(0, 50),
      completedAt: params.status === 'DONE' ? new Date().toISOString() : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logProjectActivity({
      projectId: params.projectId,
      actorId: params.ownerId,
      actorName: params.actorName,
      actionType: 'tạo nhiệm vụ',
      targetType: 'Công việc',
      targetTitle: params.title,
      memberUids: params.memberUids,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tasks/${id}`);
  }
}

export async function updateTask(
  taskId: string,
  updates: {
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
    completedAt: string;
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      projectName: sanitizeString(updates.projectName, 160),
      milestoneId: sanitizeString(updates.milestoneId, 128),
      title: sanitizeString(updates.title, 200),
      description: sanitizeString(updates.description, 5000),
      assigneeName: sanitizeString(updates.assigneeName, 120),
      assigneeId: sanitizeString(updates.assigneeId, 128),
      priority: updates.priority,
      startDate: sanitizeString(updates.startDate, 32),
      dueDate: sanitizeString(updates.dueDate, 32),
      status: updates.status,
      attachments: updates.attachments.slice(0, 10),
      notes: sanitizeString(updates.notes, 4000),
      completedAt: sanitizeString(updates.completedAt, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      status,
      completedAt: status === 'DONE' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`);
  }
}

// ---------------------------------------------------------
// Smart Notes & Note Analyses (CORE)
// ---------------------------------------------------------
export async function createSmartNote(params: {
  ownerId: string;
  projectId: string;
  folder: NoteFolder;
  title: string;
  rawContent: string;
  tags: string[];
  attachments: AttachmentItem[];
  memberUids: string[];
}): Promise<string> {
  const id = makeId('note');
  const members = Array.from(new Set([params.ownerId, ...params.memberUids])).slice(0, 50);
  try {
    await setDoc(doc(db, 'smartNotes', id), {
      ownerId: params.ownerId,
      projectId: sanitizeString(params.projectId, 128),
      folder: params.folder,
      title: sanitizeString(params.title, 200),
      rawContent: sanitizeString(params.rawContent, 50000),
      tags: params.tags.map((t) => sanitizeString(t, 40)).filter(Boolean).slice(0, 15),
      attachments: params.attachments.slice(0, 10),
      isPinned: false,
      latestAnalysisId: '',
      memberUids: members,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `smartNotes/${id}`);
  }
}

export async function updateSmartNote(
  noteId: string,
  updates: {
    projectId: string;
    folder: NoteFolder;
    title: string;
    rawContent: string;
    tags: string[];
    attachments: AttachmentItem[];
    isPinned: boolean;
    memberUids: string[];
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'smartNotes', noteId), {
      projectId: sanitizeString(updates.projectId, 128),
      folder: updates.folder,
      title: sanitizeString(updates.title, 200),
      rawContent: sanitizeString(updates.rawContent, 50000),
      tags: updates.tags.map((t) => sanitizeString(t, 40)).filter(Boolean).slice(0, 15),
      attachments: updates.attachments.slice(0, 10),
      isPinned: updates.isPinned,
      memberUids: updates.memberUids.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `smartNotes/${noteId}`);
  }
}

export async function deleteSmartNote(noteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'smartNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `smartNotes/${noteId}`);
  }
}

export async function saveNoteAnalysis(params: Omit<NoteAnalysis, 'id' | 'createdAt'>): Promise<string> {
  const id = makeId('ana');
  try {
    await setDoc(doc(db, 'noteAnalyses', id), {
      noteId: params.noteId,
      ownerId: params.ownerId,
      projectId: sanitizeString(params.projectId, 128),
      memberUids: Array.from(new Set([params.ownerId, ...params.memberUids])).slice(0, 50),
      noteContentHash: sanitizeString(params.noteContentHash, 128),
      summary: sanitizeString(params.summary, 4000),
      detectedTopics: params.detectedTopics.slice(0, 15),
      actionItems: params.actionItems.slice(0, 30),
      keyInfo: params.keyInfo.slice(0, 30),
      decisions: params.decisions.slice(0, 20),
      issues: params.issues.slice(0, 20),
      ideas: params.ideas.slice(0, 20),
      deadlines: params.deadlines.slice(0, 20),
      assignees: params.assignees.slice(0, 20),
      followUps: params.followUps.slice(0, 20),
      unclearItems: params.unclearItems.slice(0, 20),
      missingInfo: params.missingInfo.slice(0, 20),
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'smartNotes', params.noteId), {
      latestAnalysisId: id,
      updatedAt: serverTimestamp(),
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `noteAnalyses/${id}`);
  }
}

// ---------------------------------------------------------
// Documents & Version History
// ---------------------------------------------------------
export async function createDocumentRecord(params: {
  title: string;
  projectId: string;
  ownerId: string;
  accessLevel: DocumentAccessLevel;
  allowedUids: string[];
  docType: string;
  sourceType: DocumentSourceType;
  sourceNoteIds: string[];
  generationConfig: DocumentGenerationConfig;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  fileAttachment?: AttachmentItem;
  changeInstruction?: string;
}): Promise<string> {
  const id = makeId('doc');
  const allowed = Array.from(new Set([params.ownerId, ...params.allowedUids])).slice(0, 50);
  try {
    const payload: Record<string, unknown> = {
      title: sanitizeString(params.title, 240),
      projectId: sanitizeString(params.projectId, 128),
      ownerId: params.ownerId,
      accessLevel: params.accessLevel,
      allowedUids: allowed,
      docType: sanitizeString(params.docType, 80),
      sourceType: params.sourceType,
      sourceNoteIds: params.sourceNoteIds.slice(0, 30),
      generationConfig: params.generationConfig || {},
      currentVersion: 1,
      contentMarkdown: sanitizeString(params.contentMarkdown, 100000),
      structuredTables: (params.structuredTables || []).slice(0, 10),
      aiSummary: '',
      aiExtractedInfo: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.fileAttachment) {
      payload.fileAttachment = params.fileAttachment;
    }

    await setDoc(doc(db, 'documents', id), payload);

    const verId = makeId('ver');
    await setDoc(doc(db, 'documents', id, 'versions', verId), {
      docId: id,
      ownerId: params.ownerId,
      allowedUids: allowed,
      versionNumber: 1,
      contentMarkdown: sanitizeString(params.contentMarkdown, 100000),
      structuredTables: (params.structuredTables || []).slice(0, 10),
      changeInstruction: sanitizeString(params.changeInstruction || 'Khởi tạo phiên bản 1', 1000),
      editorType: params.sourceType === 'ai_from_notes' ? 'ai_assisted' : 'user',
      createdAt: serverTimestamp(),
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${id}`);
  }
}

export async function updateDocumentWithVersion(params: {
  docId: string;
  ownerId: string;
  allowedUids: string[];
  title: string;
  docType: string;
  nextVersion: number;
  contentMarkdown: string;
  structuredTables: StructuredTable[];
  changeInstruction: string;
  editorType: 'user' | 'ai_assisted';
}): Promise<void> {
  const allowed = Array.from(new Set([params.ownerId, ...params.allowedUids])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'documents', params.docId), {
      title: sanitizeString(params.title, 240),
      docType: sanitizeString(params.docType, 80),
      currentVersion: params.nextVersion,
      contentMarkdown: sanitizeString(params.contentMarkdown, 100000),
      structuredTables: params.structuredTables.slice(0, 10),
      updatedAt: serverTimestamp(),
    });

    const verId = makeId('ver');
    await setDoc(doc(db, 'documents', params.docId, 'versions', verId), {
      docId: params.docId,
      ownerId: params.ownerId,
      allowedUids: allowed,
      versionNumber: params.nextVersion,
      contentMarkdown: sanitizeString(params.contentMarkdown, 100000),
      structuredTables: params.structuredTables.slice(0, 10),
      changeInstruction: sanitizeString(params.changeInstruction, 1000),
      editorType: params.editorType,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${params.docId}`);
  }
}

export async function updateDocumentAiSummary(
  docId: string,
  aiSummary: string,
  aiExtractedInfo: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'documents', docId), {
      aiSummary: sanitizeString(aiSummary, 4000),
      aiExtractedInfo: sanitizeString(aiExtractedInfo, 8000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
}

export async function updateDocumentAccess(
  docId: string,
  accessLevel: DocumentAccessLevel,
  allowedUids: string[],
  projectId: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'documents', docId), {
      accessLevel,
      allowedUids: allowedUids.slice(0, 50),
      projectId: sanitizeString(projectId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
}

export async function deleteDocumentRecord(docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `documents/${docId}`);
  }
}

// ---------------------------------------------------------
// Reports, Notifications & AI Conversations
// ---------------------------------------------------------
export async function createReportRecord(params: {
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
}): Promise<string> {
  const id = makeId('rep');
  try {
    await setDoc(doc(db, 'reports', id), {
      ownerId: params.ownerId,
      projectId: sanitizeString(params.projectId, 128),
      memberUids: Array.from(new Set([params.ownerId, ...params.memberUids])).slice(0, 50),
      title: sanitizeString(params.title, 200),
      periodType: params.periodType,
      startDate: sanitizeString(params.startDate, 32),
      endDate: sanitizeString(params.endDate, 32),
      factualData: sanitizeString(params.factualData, 30000),
      aiAnalysis: sanitizeString(params.aiAnalysis, 20000),
      aiRecommendations: sanitizeString(params.aiRecommendations, 20000),
      unverifiedItems: sanitizeString(params.unverifiedItems, 10000),
      sourceRefs: params.sourceRefs.slice(0, 30),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function deleteReportRecord(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}

export async function createNotificationItem(params: {
  userId: string;
  projectId?: string;
  type: NotificationType;
  title: string;
  message: string;
  targetTab: string;
}): Promise<string> {
  const id = makeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      userId: params.userId,
      projectId: sanitizeString(params.projectId || '', 128),
      type: params.type,
      title: sanitizeString(params.title, 200),
      message: sanitizeString(params.message, 1000),
      targetTab: sanitizeString(params.targetTab, 64),
      isRead: false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function deleteNotificationItem(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function createAiConversation(params: {
  userId: string;
  projectId: string;
  title: string;
  messages: AiChatMessage[];
}): Promise<string> {
  const id = makeId('conv');
  try {
    await setDoc(doc(db, 'aiConversations', id), {
      userId: params.userId,
      projectId: sanitizeString(params.projectId, 128),
      title: sanitizeString(params.title, 200),
      messages: params.messages.slice(-100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `aiConversations/${id}`);
  }
}

export async function updateAiConversation(
  convId: string,
  updates: { title: string; projectId: string; messages: AiChatMessage[] },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'aiConversations', convId), {
      title: sanitizeString(updates.title, 200),
      projectId: sanitizeString(updates.projectId, 128),
      messages: updates.messages.slice(-100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiConversations/${convId}`);
  }
}

export async function deleteAiConversation(convId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'aiConversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aiConversations/${convId}`);
  }
}
