import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import multer from 'multer';
import {
  analyzeSmartNote,
  chatWithProjectAssistant,
  editDocumentWithAi,
  formatGeminiError,
  generateAiPlan,
  generateDocumentFromNotes,
  generateMultiSourceReport,
  summarizeDocumentWithAi,
} from '../services/geminiService.ts';
import { exportToDocxBuffer, exportToPdfBuffer, exportToXlsxBuffer } from '../services/exportService.ts';

function resolveWritableUploadsDir(): string {
  const preferred = path.resolve(process.cwd(), 'uploads');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'ai-project-hub-uploads');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const UPLOADS_DIR = resolveWritableUploadsDir();

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const TEXT_EXTRACTABLE_EXTS = new Set(['.txt', '.md', '.csv', '.json']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    const safeId = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, safeId);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || TEXT_EXTRACTABLE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Định dạng tệp không được hỗ trợ. Hỗ trợ ảnh (PNG/JPG/WEBP/GIF) và tài liệu (PDF/TXT/MD/CSV/JSON/DOCX/XLSX).'));
    }
  },
});

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'AI Project Hub API',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  // ---------------------------------------------------------
  // File Upload & Serving (Safe Path Confinement)
  // ---------------------------------------------------------
  router.post('/files/upload', (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Tải tệp lên thất bại.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Vui lòng chọn tệp để tải lên.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      let extractedText = '';
      if (TEXT_EXTRACTABLE_EXTS.has(ext) || file.mimetype.startsWith('text/')) {
        try {
          extractedText = fs.readFileSync(file.path, 'utf-8').slice(0, 15000);
        } catch {
          extractedText = '';
        }
      }

      res.json({
        id: crypto.randomUUID(),
        name: file.originalname.slice(0, 180),
        storedName: file.filename,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
        url: `/api/files/${encodeURIComponent(file.filename)}`,
        extractedText,
        uploadedAt: new Date().toISOString(),
      });
    });
  });

  router.get('/files/:fileName', (req, res) => {
    const rawName = String(req.params.fileName || '');
    if (!/^[a-zA-Z0-9._\-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Tên tệp không hợp lệ.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Không tìm thấy tệp đính kèm.' });
      return;
    }
    res.sendFile(resolved);
  });

  // ---------------------------------------------------------
  // Gemini AI Endpoints (Server-Side Protected, Read-Only)
  // ---------------------------------------------------------
  router.post('/ai/analyze-note', async (req, res) => {
    try {
      const { title, rawContent, attachmentsText, projectName } = req.body ?? {};
      if (typeof rawContent !== 'string' || !rawContent.trim()) {
        res.status(400).json({ error: 'Nội dung ghi chú đang trống. Vui lòng nhập nội dung trước khi phân tích.' });
        return;
      }
      const result = await analyzeSmartNote({
        title: String(title ?? ''),
        rawContent: rawContent.slice(0, 50000),
        attachmentsText: typeof attachmentsText === 'string' ? attachmentsText.slice(0, 15000) : undefined,
        projectName: typeof projectName === 'string' ? projectName.slice(0, 160) : undefined,
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/generate-document', async (req, res) => {
    try {
      const { notes, docType, style, length, audience, purpose, timeframe, customInstruction } = req.body ?? {};
      if (!Array.isArray(notes) || notes.length === 0) {
        res.status(400).json({ error: 'Vui lòng chọn ít nhất một ghi chú để tạo tài liệu.' });
        return;
      }
      const result = await generateDocumentFromNotes({
        notes: notes.slice(0, 20).map((n) => ({
          id: String(n?.id ?? ''),
          title: String(n?.title ?? ''),
          rawContent: String(n?.rawContent ?? '').slice(0, 15000),
          createdAt: String(n?.createdAt ?? ''),
          projectName: String(n?.projectName ?? ''),
        })),
        docType: String(docType || 'Báo cáo công việc'),
        style: String(style || 'Chuyên nghiệp, rõ ràng'),
        length: String(length || 'Tiêu chuẩn'),
        audience: String(audience || 'Quản lý dự án & Nhóm triển khai'),
        purpose: String(purpose || 'Báo cáo và lưu trữ nội bộ'),
        timeframe: String(timeframe || ''),
        customInstruction: typeof customInstruction === 'string' ? customInstruction.slice(0, 2000) : undefined,
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/edit-document', async (req, res) => {
    try {
      const { title, currentMarkdown, sourceNotesContext, instruction } = req.body ?? {};
      if (typeof currentMarkdown !== 'string' || !currentMarkdown.trim()) {
        res.status(400).json({ error: 'Không có nội dung tài liệu để chỉnh sửa.' });
        return;
      }
      if (typeof instruction !== 'string' || !instruction.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập hoặc chọn yêu cầu chỉnh sửa.' });
        return;
      }
      const result = await editDocumentWithAi({
        title: String(title || 'Tài liệu'),
        currentMarkdown: currentMarkdown.slice(0, 80000),
        sourceNotesContext: typeof sourceNotesContext === 'string' ? sourceNotesContext.slice(0, 25000) : undefined,
        instruction: instruction.slice(0, 2000),
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/chat', async (req, res) => {
    try {
      const { question, history, workspaceContext } = req.body ?? {};
      if (typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập câu hỏi cho Trợ lý AI.' });
        return;
      }
      const result = await chatWithProjectAssistant({
        question: question.slice(0, 4000),
        history: Array.isArray(history) ? history.slice(-12) : [],
        workspaceContext: workspaceContext ?? {
          projects: [],
          tasks: [],
          notes: [],
          documents: [],
          milestones: [],
        },
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/plan', async (req, res) => {
    try {
      const { goal, projectName, startDate, endDate, teamSize, constraints, existingTasksSummary } = req.body ?? {};
      if (typeof goal !== 'string' || !goal.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập mục tiêu cần lập kế hoạch.' });
        return;
      }
      const result = await generateAiPlan({
        goal: goal.slice(0, 4000),
        projectName: String(projectName || 'Dự án mới'),
        startDate: typeof startDate === 'string' ? startDate : undefined,
        endDate: typeof endDate === 'string' ? endDate : undefined,
        teamSize: typeof teamSize === 'string' ? teamSize : undefined,
        constraints: typeof constraints === 'string' ? constraints.slice(0, 2000) : undefined,
        existingTasksSummary: typeof existingTasksSummary === 'string' ? existingTasksSummary.slice(0, 8000) : undefined,
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/summarize-document', async (req, res) => {
    try {
      const { title, content } = req.body ?? {};
      if (typeof content !== 'string' || !content.trim()) {
        res.status(400).json({ error: 'Tài liệu chưa có nội dung văn bản để AI tóm tắt.' });
        return;
      }
      const result = await summarizeDocumentWithAi({
        title: String(title || 'Tài liệu'),
        content: content.slice(0, 50000),
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/ai/generate-report', async (req, res) => {
    try {
      const { periodType, startDate, endDate, projectName, tasks, notes, documents } = req.body ?? {};
      const validPeriods = new Set(['daily', 'weekly', 'monthly', 'summary']);
      const result = await generateMultiSourceReport({
        periodType: validPeriods.has(periodType) ? periodType : 'weekly',
        startDate: String(startDate || ''),
        endDate: String(endDate || ''),
        projectName: String(projectName || 'Tất cả dự án'),
        tasks: Array.isArray(tasks) ? tasks : [],
        notes: Array.isArray(notes) ? notes : [],
        documents: Array.isArray(documents) ? documents : [],
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ---------------------------------------------------------
  // Binary Export Routes (PDF / DOCX / XLSX with UTF-8 Vietnamese)
  // ---------------------------------------------------------
  router.post('/export/pdf', async (req, res) => {
    try {
      const { title, contentMarkdown, structuredTables } = req.body ?? {};
      const buf = await exportToPdfBuffer({
        title: String(title || 'Tai_lieu'),
        contentMarkdown: String(contentMarkdown || ''),
        structuredTables: Array.isArray(structuredTables) ? structuredTables : [],
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="tai-lieu-ai-project-hub.pdf"');
      res.send(buf);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Xuất PDF thất bại.' });
    }
  });

  router.post('/export/docx', async (req, res) => {
    try {
      const { title, contentMarkdown, structuredTables } = req.body ?? {};
      const buf = await exportToDocxBuffer({
        title: String(title || 'Tai_lieu'),
        contentMarkdown: String(contentMarkdown || ''),
        structuredTables: Array.isArray(structuredTables) ? structuredTables : [],
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="tai-lieu-ai-project-hub.docx"');
      res.send(buf);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Xuất Word (.docx) thất bại.' });
    }
  });

  router.post('/export/xlsx', (req, res) => {
    try {
      const { title, contentMarkdown, structuredTables } = req.body ?? {};
      const buf = exportToXlsxBuffer({
        title: String(title || 'Bang_du_lieu'),
        contentMarkdown: String(contentMarkdown || ''),
        structuredTables: Array.isArray(structuredTables) ? structuredTables : [],
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="bang-du-lieu-ai-project-hub.xlsx"');
      res.send(buf);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Xuất Excel (.xlsx) thất bại.' });
    }
  });

  return router;
}
