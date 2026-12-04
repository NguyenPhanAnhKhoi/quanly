import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressSeries,
  calculateProjectProgress,
  computeContentHash,
  computeSimpleDiff,
  filterSmartNotes,
  isTaskDueSoon,
  isTaskOverdue,
  sanitizeString,
} from './projectMetrics';
import type { SmartNote, Task } from '../types/models';

test('calculateProjectProgress returns 0% for empty task list and exact breakdown otherwise', () => {
  assert.deepEqual(calculateProjectProgress([]), {
    total: 0,
    done: 0,
    inProgress: 0,
    review: 0,
    todo: 0,
    percent: 0,
  });

  const sample: Array<Pick<Task, 'status'>> = [
    { status: 'DONE' },
    { status: 'DONE' },
    { status: 'IN PROGRESS' },
    { status: 'REVIEW' },
    { status: 'TODO' },
  ];
  assert.deepEqual(calculateProjectProgress(sample), {
    total: 5,
    done: 2,
    inProgress: 1,
    review: 1,
    todo: 1,
    percent: 40,
  });
});

test('isTaskOverdue and isTaskDueSoon handle DONE, missing dates, overdue, and upcoming tasks accurately', () => {
  const today = '2026-05-10';
  assert.equal(isTaskOverdue({ status: 'TODO', dueDate: '2026-05-09' }, today), true);
  assert.equal(isTaskOverdue({ status: 'DONE', dueDate: '2026-05-01' }, today), false);
  assert.equal(isTaskOverdue({ status: 'IN PROGRESS', dueDate: '2026-05-10' }, today), false);
  assert.equal(isTaskOverdue({ status: 'TODO', dueDate: '' }, today), false);

  assert.equal(isTaskDueSoon({ status: 'TODO', dueDate: '2026-05-10' }, today, 3), true);
  assert.equal(isTaskDueSoon({ status: 'IN PROGRESS', dueDate: '2026-05-13' }, today, 3), true);
  assert.equal(isTaskDueSoon({ status: 'TODO', dueDate: '2026-05-14' }, today, 3), false);
  assert.equal(isTaskDueSoon({ status: 'DONE', dueDate: '2026-05-11' }, today, 3), false);
  assert.equal(isTaskDueSoon({ status: 'TODO', dueDate: '2026-05-08' }, today, 3), false);
});

test('buildProgressSeries creates exact bucket counts for day, week, and month granularities', () => {
  const today = '2026-05-10';
  const tasks: Array<Pick<Task, 'status' | 'createdAt' | 'completedAt' | 'dueDate'>> = [
    { status: 'DONE', createdAt: '2026-05-10T08:00:00Z', completedAt: '2026-05-10T10:00:00Z', dueDate: '2026-05-12' },
    { status: 'TODO', createdAt: '2026-05-08T08:00:00Z', completedAt: '', dueDate: '2026-05-09' },
    { status: 'IN PROGRESS', createdAt: '2026-04-15T08:00:00Z', completedAt: '', dueDate: '2026-04-20' },
  ];

  const daySeries = buildProgressSeries(tasks, 'day', today);
  assert.equal(daySeries.length, 7);
  assert.equal(daySeries[daySeries.length - 1].completed, 1);
  assert.equal(daySeries[daySeries.length - 1].created, 1);
  assert.equal(daySeries[daySeries.length - 2].overdue, 1);

  const weekSeries = buildProgressSeries(tasks, 'week', today);
  assert.equal(weekSeries.length, 4);
  assert.equal(weekSeries[3].created, 2);
  assert.equal(weekSeries[3].completed, 1);

  const monthSeries = buildProgressSeries(tasks, 'month', today);
  assert.equal(monthSeries.length, 6);
  assert.equal(monthSeries[5].completed, 1);
  assert.equal(monthSeries[4].overdue, 1);
});

test('filterSmartNotes filters accurately by folder, project, tag, date range, and full-text search', () => {
  const notes: SmartNote[] = [
    {
      id: 'n1',
      ownerId: 'u1',
      projectId: 'p1',
      folder: 'meeting',
      title: 'Họp triển khai Q2',
      rawContent: 'Anh Minh phụ trách API thanh toán trước thứ 6',
      tags: ['hop', 'backend'],
      attachments: [],
      isPinned: false,
      latestAnalysisId: '',
      memberUids: ['u1'],
      createdAt: '2026-05-05T09:00:00Z',
      updatedAt: '2026-05-05T09:00:00Z',
    },
    {
      id: 'n2',
      ownerId: 'u1',
      projectId: '',
      folder: 'idea',
      title: 'Ý tưởng tối ưu tìm kiếm',
      rawContent: 'Thêm bộ lọc theo thẻ và trích xuất văn bản từ tệp đính kèm',
      tags: ['ui', 'search'],
      attachments: [
        {
          id: 'a1',
          name: 'spec-tim-kiem.txt',
          mimeType: 'text/plain',
          size: 120,
          url: '/api/files/spec.txt',
          extractedText: 'Elastic fuzzy Vietnamese matching',
          uploadedAt: '2026-05-08T09:00:00Z',
        },
      ],
      isPinned: true,
      latestAnalysisId: '',
      memberUids: ['u1'],
      createdAt: '2026-05-08T09:00:00Z',
      updatedAt: '2026-05-08T09:00:00Z',
    },
  ];

  assert.equal(filterSmartNotes(notes, { folder: 'meeting' }).length, 1);
  assert.equal(filterSmartNotes(notes, { projectId: 'unassigned' })[0].id, 'n2');
  assert.equal(filterSmartNotes(notes, { tag: 'BACKEND' })[0].id, 'n1');
  assert.equal(filterSmartNotes(notes, { query: 'fuzzy' })[0].id, 'n2');
  assert.equal(filterSmartNotes(notes, { dateFrom: '2026-05-06', dateTo: '2026-05-10' }).length, 1);
});

test('computeSimpleDiff, computeContentHash, and sanitizeString behave deterministically', () => {
  const diff = computeSimpleDiff('Dòng 1\nDòng 2\nDòng 3', 'Dòng 1\nDòng 2 sửa\nDòng 3');
  assert.ok(diff.some((d) => d.type === 'added' && d.text === 'Dòng 2 sửa'));
  assert.ok(diff.some((d) => d.type === 'removed' && d.text === 'Dòng 2'));

  assert.equal(computeContentHash('Xin chào'), computeContentHash('Xin chào'));
  assert.notEqual(computeContentHash('Xin chào'), computeContentHash('Xin chào!'));
  assert.equal(sanitizeString('   Xin chào Việt Nam   ', 8), 'Xin chào');
});
