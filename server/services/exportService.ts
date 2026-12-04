import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  BorderStyle,
} from 'docx';
import * as XLSX from 'xlsx';
import type { StructuredTable } from './geminiService.ts';

const FONT_REGULAR_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

function stripMarkdownSyntax(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function extractMarkdownTables(markdown: string): StructuredTable[] {
  const lines = markdown.split('\n');
  const tables: StructuredTable[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith('|') && line.endsWith('|') && i + 1 < lines.length) {
      const separator = lines[i + 1].trim();
      if (/^\|[\s\-:|]+\|$/.test(separator)) {
        const headers = line
          .slice(1, -1)
          .split('|')
          .map((cell) => stripMarkdownSyntax(cell));
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          const row = lines[i]
            .trim()
            .slice(1, -1)
            .split('|')
            .map((cell) => stripMarkdownSyntax(cell));
          rows.push(row);
          i += 1;
        }
        tables.push({
          title: `Bảng ${tables.length + 1}`,
          headers,
          rows,
        });
        continue;
      }
    }
    i += 1;
  }

  return tables;
}

export async function exportToPdfBuffer(params: {
  title: string;
  contentMarkdown: string;
  structuredTables?: StructuredTable[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const hasRegular = fs.existsSync(FONT_REGULAR_PATH);
    const hasBold = fs.existsSync(FONT_BOLD_PATH);
    if (hasRegular) doc.registerFont('VN-Regular', FONT_REGULAR_PATH);
    if (hasBold) doc.registerFont('VN-Bold', FONT_BOLD_PATH);

    const regularFont = hasRegular ? 'VN-Regular' : 'Helvetica';
    const boldFont = hasBold ? 'VN-Bold' : 'Helvetica-Bold';

    doc.font(boldFont).fontSize(18).fillColor('#0F172A').text(params.title || 'Tài liệu Dự án');
    doc.moveDown(0.3);
    doc
      .font(regularFont)
      .fontSize(9)
      .fillColor('#64748B')
      .text(`Xuất từ AI Project Hub · ${new Date().toLocaleString('vi-VN')}`);
    doc.moveDown(0.8);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#CBD5E1').stroke();
    doc.moveDown(0.8);

    const lines = (params.contentMarkdown || '').split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        doc.moveDown(0.35);
        continue;
      }
      if (line.startsWith('|') && /^\|[\s\-:|]+\|$/.test(line)) {
        continue;
      }
      if (line.startsWith('### ')) {
        doc.moveDown(0.3);
        doc.font(boldFont).fontSize(12).fillColor('#1E293B').text(stripMarkdownSyntax(line.slice(4)));
        doc.moveDown(0.2);
      } else if (line.startsWith('## ')) {
        doc.moveDown(0.45);
        doc.font(boldFont).fontSize(13.5).fillColor('#0F172A').text(stripMarkdownSyntax(line.slice(3)));
        doc.moveDown(0.25);
      } else if (line.startsWith('# ')) {
        doc.moveDown(0.5);
        doc.font(boldFont).fontSize(15).fillColor('#0F172A').text(stripMarkdownSyntax(line.slice(2)));
        doc.moveDown(0.3);
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        doc
          .font(regularFont)
          .fontSize(10.5)
          .fillColor('#1E293B')
          .text(`•  ${stripMarkdownSyntax(line.slice(2))}`, { indent: 12, lineGap: 3 });
      } else if (line.startsWith('|') && line.endsWith('|')) {
        const rowText = line
          .slice(1, -1)
          .split('|')
          .map((c) => stripMarkdownSyntax(c))
          .join('   |   ');
        doc.font(regularFont).fontSize(9.5).fillColor('#334155').text(rowText, { lineGap: 2 });
      } else {
        doc.font(regularFont).fontSize(10.5).fillColor('#1E293B').text(stripMarkdownSyntax(line), { lineGap: 3 });
      }
    }

    const extraTables = params.structuredTables ?? [];
    if (extraTables.length > 0) {
      doc.moveDown(0.8);
      for (const tbl of extraTables) {
        doc.font(boldFont).fontSize(12).fillColor('#0F172A').text(tbl.title || 'Bảng tổng hợp');
        doc.moveDown(0.25);
        if (tbl.headers.length > 0) {
          doc.font(boldFont).fontSize(9.5).fillColor('#1E293B').text(tbl.headers.join('  |  '));
          doc.moveDown(0.15);
        }
        for (const r of tbl.rows) {
          doc.font(regularFont).fontSize(9.5).fillColor('#334155').text(r.join('  |  '), { lineGap: 2 });
        }
        doc.moveDown(0.5);
      }
    }

    doc.end();
  });
}

export async function exportToDocxBuffer(params: {
  title: string;
  contentMarkdown: string;
  structuredTables?: StructuredTable[];
}): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: params.title || 'Tài liệu Dự án',
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Xuất từ AI Project Hub · ${new Date().toLocaleString('vi-VN')}`,
          color: '64748B',
          size: 18,
        }),
      ],
      spacing: { after: 240 },
    }),
  ];

  const lines = (params.contentMarkdown || '').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || (line.startsWith('|') && line.endsWith('|'))) {
      continue;
    }
    if (line.startsWith('### ')) {
      children.push(new Paragraph({ text: stripMarkdownSyntax(line.slice(4)), heading: HeadingLevel.HEADING_3 }));
    } else if (line.startsWith('## ')) {
      children.push(new Paragraph({ text: stripMarkdownSyntax(line.slice(3)), heading: HeadingLevel.HEADING_2 }));
    } else if (line.startsWith('# ')) {
      children.push(new Paragraph({ text: stripMarkdownSyntax(line.slice(2)), heading: HeadingLevel.HEADING_1 }));
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      children.push(
        new Paragraph({
          text: stripMarkdownSyntax(line.slice(2)),
          bullet: { level: 0 },
        }),
      );
    } else {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: stripMarkdownSyntax(line), size: 22 })],
          spacing: { after: 120 },
        }),
      );
    }
  }

  const allTables =
    params.structuredTables && params.structuredTables.length > 0
      ? params.structuredTables
      : extractMarkdownTables(params.contentMarkdown || '');

  for (const tbl of allTables) {
    if (!tbl.headers.length && !tbl.rows.length) continue;
    children.push(new Paragraph({ text: tbl.title || 'Bảng dữ liệu', heading: HeadingLevel.HEADING_3 }));

    const tableRows: TableRow[] = [];
    if (tbl.headers.length > 0) {
      tableRows.push(
        new TableRow({
          children: tbl.headers.map(
            (h) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: String(h), bold: true, size: 20 })] })],
              }),
          ),
        }),
      );
    }

    for (const r of tbl.rows) {
      tableRows.push(
        new TableRow({
          children: r.map(
            (cell) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: String(cell ?? ''), size: 20 })] })],
              }),
          ),
        }),
      );
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
          left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
          right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
          insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
        },
      }),
    );
  }

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBuffer(doc);
}

export function exportToXlsxBuffer(params: {
  title: string;
  contentMarkdown: string;
  structuredTables?: StructuredTable[];
}): Buffer {
  const wb = XLSX.utils.book_new();
  const tables =
    params.structuredTables && params.structuredTables.length > 0
      ? params.structuredTables
      : extractMarkdownTables(params.contentMarkdown || '');

  if (tables.length > 0) {
    tables.forEach((tbl, index) => {
      const sheetData = [tbl.headers, ...tbl.rows];
      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      const safeName = (tbl.title || `Bang_${index + 1}`)
        .replace(/[\\/?*[\]:]/g, ' ')
        .trim()
        .slice(0, 28);
      XLSX.utils.book_append_sheet(wb, ws, safeName || `Bang_${index + 1}`);
    });
  } else {
    const lines = (params.contentMarkdown || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = [['STT', 'Nội dung'], ...lines.map((line, idx) => [String(idx + 1), stripMarkdownSyntax(line)])];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Tong_hop');
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
