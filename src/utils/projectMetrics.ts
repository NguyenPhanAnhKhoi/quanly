import type { NoteFolder, SmartNote, Task } from '../types/models';

export function getTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskOverdue(task: Pick<Task, 'status' | 'dueDate'>, todayIso = getTodayIso()): boolean {
  if (task.status === 'DONE' || !task.dueDate) return false;
  return task.dueDate < todayIso;
}

export function isTaskDueSoon(
  task: Pick<Task, 'status' | 'dueDate'>,
  todayIso = getTodayIso(),
  withinDays = 3,
): boolean {
  if (task.status === 'DONE' || !task.dueDate) return false;
  if (task.dueDate < todayIso) return false;
  const start = new Date(`${todayIso}T00:00:00Z`).getTime();
  const due = new Date(`${task.dueDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(due)) return false;
  const diffDays = Math.round((due - start) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= withinDays;
}

export function calculateProjectProgress(tasks: Array<Pick<Task, 'status'>>): {
  total: number;
  done: number;
  inProgress: number;
  review: number;
  todo: number;
  percent: number;
} {
  const total = tasks.length;
  let done = 0;
  let inProgress = 0;
  let review = 0;
  let todo = 0;

  for (const t of tasks) {
    if (t.status === 'DONE') done += 1;
    else if (t.status === 'IN PROGRESS') inProgress += 1;
    else if (t.status === 'REVIEW') review += 1;
    else todo += 1;
  }

  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, inProgress, review, todo, percent };
}

export interface ProgressSeriesPoint {
  label: string;
  completed: number;
  created: number;
  overdue: number;
}

export function buildProgressSeries(
  tasks: Array<Pick<Task, 'status' | 'createdAt' | 'completedAt' | 'dueDate'>>,
  granularity: 'day' | 'week' | 'month',
  todayIso = getTodayIso(),
): ProgressSeriesPoint[] {
  const baseDate = new Date(`${todayIso}T12:00:00Z`);
  const points: ProgressSeriesPoint[] = [];

  if (granularity === 'day') {
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(baseDate);
      d.setUTCDate(d.getUTCDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      points.push({
        label,
        created: tasks.filter((t) => (t.createdAt || '').slice(0, 10) === iso).length,
        completed: tasks.filter((t) => t.status === 'DONE' && (t.completedAt || '').slice(0, 10) === iso).length,
        overdue: tasks.filter((t) => t.status !== 'DONE' && t.dueDate && t.dueDate === iso && iso < todayIso).length,
      });
    }
  } else if (granularity === 'week') {
    for (let w = 3; w >= 0; w -= 1) {
      const end = new Date(baseDate);
      end.setUTCDate(end.getUTCDate() - w * 7);
      const start = new Date(end);
      start.setUTCDate(start.getUTCDate() - 6);
      const startIso = start.toISOString().slice(0, 10);
      const endIso = end.toISOString().slice(0, 10);
      const label = `Tuần ${4 - w}`;
      points.push({
        label,
        created: tasks.filter((t) => {
          const c = (t.createdAt || '').slice(0, 10);
          return c >= startIso && c <= endIso;
        }).length,
        completed: tasks.filter((t) => {
          const c = (t.completedAt || '').slice(0, 10);
          return t.status === 'DONE' && c >= startIso && c <= endIso;
        }).length,
        overdue: tasks.filter((t) => t.status !== 'DONE' && t.dueDate >= startIso && t.dueDate <= endIso && t.dueDate < todayIso).length,
      });
    }
  } else {
    for (let m = 5; m >= 0; m -= 1) {
      const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - m, 1));
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = `T${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(-2)}`;
      points.push({
        label,
        created: tasks.filter((t) => (t.createdAt || '').startsWith(ym)).length,
        completed: tasks.filter((t) => t.status === 'DONE' && (t.completedAt || '').startsWith(ym)).length,
        overdue: tasks.filter((t) => t.status !== 'DONE' && (t.dueDate || '').startsWith(ym) && t.dueDate < todayIso).length,
      });
    }
  }

  return points;
}

export interface SmartNoteFilterCriteria {
  query?: string;
  folder?: NoteFolder | 'all';
  projectId?: string;
  tag?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function filterSmartNotes(notes: SmartNote[], criteria: SmartNoteFilterCriteria): SmartNote[] {
  const q = (criteria.query || '').trim().toLowerCase();
  const tagFilter = (criteria.tag || '').trim().toLowerCase();

  return notes.filter((note) => {
    if (criteria.folder && criteria.folder !== 'all' && note.folder !== criteria.folder) {
      return false;
    }
    if (criteria.projectId && criteria.projectId !== 'all') {
      if (criteria.projectId === 'unassigned') {
        if (note.projectId) return false;
      } else if (note.projectId !== criteria.projectId) {
        return false;
      }
    }
    if (tagFilter && !note.tags.some((t) => t.toLowerCase() === tagFilter)) {
      return false;
    }
    const noteDay = (note.createdAt || '').slice(0, 10);
    if (criteria.dateFrom && noteDay && noteDay < criteria.dateFrom) {
      return false;
    }
    if (criteria.dateTo && noteDay && noteDay > criteria.dateTo) {
      return false;
    }
    if (q) {
      const inTitle = note.title.toLowerCase().includes(q);
      const inBody = note.rawContent.toLowerCase().includes(q);
      const inTags = note.tags.some((t) => t.toLowerCase().includes(q));
      const inAttachments = note.attachments.some(
        (a) => a.name.toLowerCase().includes(q) || (a.extractedText || '').toLowerCase().includes(q),
      );
      if (!inTitle && !inBody && !inTags && !inAttachments) return false;
    }
    return true;
  });
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

export function computeSimpleDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      result.push({ type: 'same', text: oldLines[i] });
      i += 1;
      j += 1;
    } else if (j < newLines.length && !oldLines.slice(i, i + 5).includes(newLines[j])) {
      result.push({ type: 'added', text: newLines[j] });
      j += 1;
    } else if (i < oldLines.length) {
      result.push({ type: 'removed', text: oldLines[i] });
      i += 1;
    }
  }

  return result;
}

export function computeContentHash(content: string): string {
  let hash = 5381;
  for (let i = 0; i < content.length; i += 1) {
    hash = ((hash << 5) + hash + content.charCodeAt(i)) >>> 0;
  }
  return `h_${hash.toString(16)}_${content.length}`;
}

export function formatDateVi(value?: string): string {
  if (!value) return 'Chưa đặt';
  const dateOnly = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(dateOnly.getTime())) return value;
  return dateOnly.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeVi(value?: string): string {
  if (!value) return 'Chưa rõ';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizeString(value: string | undefined | null, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}
