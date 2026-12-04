import test from 'node:test';
import assert from 'node:assert/strict';
import { formatGeminiError, normalizeSmartNoteAnalysis } from './geminiService';
import {
  exportToDocxBuffer,
  exportToPdfBuffer,
  exportToXlsxBuffer,
  extractMarkdownTables,
} from './exportService';

test('normalizeSmartNoteAnalysis enforces "Chưa rõ" for missing assignee/deadline and sanitizes invalid priority', () => {
  const normalized = normalizeSmartNoteAnalysis({
    summary: '  Họp kế hoạch phát hành  ',
    actionItems: [
      {
        title: 'Kiểm thử luồng thanh toán',
        assignee: '',
        deadline: '   ',
        priority: 'invalid' as 'medium',
        notes: 'Cần xác nhận lại hạn',
      },
      {
        title: '   ',
        assignee: 'An',
        deadline: '2026-06-01',
        priority: 'high',
        notes: '',
      },
    ],
    deadlines: [{ dateText: '', description: 'Chốt giao diện trang chủ' }],
    missingInfo: ['Thiếu người phụ trách kiểm thử'],
  });

  assert.equal(normalized.summary, 'Họp kế hoạch phát hành');
  assert.equal(normalized.actionItems.length, 1);
  assert.equal(normalized.actionItems[0].assignee, 'Chưa rõ');
  assert.equal(normalized.actionItems[0].deadline, 'Chưa rõ');
  assert.equal(normalized.actionItems[0].priority, 'medium');
  assert.equal(normalized.deadlines[0].dateText, 'Chưa rõ');
  assert.deepEqual(normalized.missingInfo, ['Thiếu người phụ trách kiểm thử']);
});

test('formatGeminiError maps missing key, permission denied, and quota errors to clear Vietnamese messages', () => {
  const missingKey = formatGeminiError(new Error('Chưa cấu hình khóa GEMINI_API_KEY'));
  assert.equal(missingKey.status, 503);

  const invalidKey = formatGeminiError(new Error('API_KEY_INVALID 403'));
  assert.equal(invalidKey.status, 403);
  assert.ok(invalidKey.message.includes('không hợp lệ'));

  const quota = formatGeminiError(new Error('RESOURCE_EXHAUSTED 429'));
  assert.equal(quota.status, 429);
  assert.ok(quota.message.includes('vượt giới hạn'));
});

test('extractMarkdownTables parses Vietnamese Markdown tables accurately', () => {
  const md = [
    '# Báo cáo tuần',
    '',
    '| Công việc | Người phụ trách | Trạng thái |',
    '| --- | --- | --- |',
    '| Thiết kế DB | Nguyễn An | DONE |',
    '| Viết API xuất PDF | Trần Bình | IN PROGRESS |',
  ].join('\n');

  const tables = extractMarkdownTables(md);
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0].headers, ['Công việc', 'Người phụ trách', 'Trạng thái']);
  assert.equal(tables[0].rows.length, 2);
  assert.equal(tables[0].rows[1][1], 'Trần Bình');
});

test('export services produce valid PDF, DOCX, and XLSX buffers with Vietnamese diacritics', async () => {
  const payload = {
    title: 'Báo cáo Tiến độ Dự án — Quý 2',
    contentMarkdown: [
      '# Tổng quan triển khai',
      'Hệ thống quản lý dự án tích hợp trợ lý AI tiếng Việt.',
      '- Hoàn thành xác thực Google và phân quyền Firestore.',
      '- Tích hợp chuyển đổi ghi chú thành tài liệu chuyên nghiệp.',
      '',
      '| Hạng mục | Tiến độ |',
      '| --- | --- |',
      '| Smart Notes | 100% |',
    ].join('\n'),
  };

  const pdfBuf = await exportToPdfBuffer(payload);
  assert.ok(pdfBuf.length > 500);
  assert.equal(pdfBuf.subarray(0, 4).toString('ascii'), '%PDF');

  const docxBuf = await exportToDocxBuffer(payload);
  assert.ok(docxBuf.length > 1000);
  assert.equal(docxBuf.subarray(0, 2).toString('ascii'), 'PK');

  const xlsxBuf = exportToXlsxBuffer(payload);
  assert.ok(xlsxBuf.length > 1000);
  assert.equal(xlsxBuf.subarray(0, 2).toString('ascii'), 'PK');
});
