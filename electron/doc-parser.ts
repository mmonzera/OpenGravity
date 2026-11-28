import * as fs from 'fs';
import * as path from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mammoth = require('mammoth');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const XLSX = require('xlsx');
// NEVER require('pdf-parse') directly at root — it runs a broken debug script when !module.parent.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

export interface ParsedAttachment {
  id: string;
  name: string;
  path?: string;
  size: number;
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
  docMeta?: {
    format: string;
    pages?: number;
    sheets?: number;
    truncated?: boolean;
  };
}

export interface WorkspaceFileEntry {
  relativePath: string;
  fullPath: string;
  size: number;
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const MAX_TEXT_CHARS = 120000;
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-electron',
  'release',
  '.next',
  '.nuxt',
  'build',
  'coverage',
  '__pycache__',
  '.venv',
]);

function makeId(prefix = 'att'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function capText(raw: string): { text: string; truncated: boolean } {
  const cleaned = raw.replace(/\u0000/g, '').trim();
  if (cleaned.length <= MAX_TEXT_CHARS) {
    return { text: cleaned, truncated: false };
  }
  return {
    text: cleaned.slice(0, MAX_TEXT_CHARS) + '\n\n...[document truncated at 120,000 characters]',
    truncated: true,
  };
}

function spreadsheetToMarkdown(buffer: Buffer, ext: string): { text: string; sheets: number; truncated: boolean } {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetNames: string[] = workbook.SheetNames || [];
  const sections: string[] = [];

  for (const sheetName of sheetNames.slice(0, 12)) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!rows.length) {
      sections.push(`### Sheet: ${sheetName}\n_(empty sheet)_`);
      continue;
    }

    const limitedRows = rows.slice(0, 250);
    const maxCols = Math.min(
      24,
      limitedRows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 1)
    );

    const formatRow = (row: any[]) =>
      `| ${Array.from({ length: maxCols }, (_, i) =>
        String(row?.[i] ?? '')
          .replace(/\|/g, '\\|')
          .replace(/\r?\n/g, ' ')
          .slice(0, 160)
      ).join(' | ')} |`;

    const header = formatRow(limitedRows[0] || []);
    const separator = `| ${Array.from({ length: maxCols }, () => '---').join(' | ')} |`;
    const body = limitedRows.slice(1).map(formatRow).join('\n');

    let block = `### Sheet: ${sheetName} (${rows.length} rows)\n${header}\n${separator}`;
    if (body) block += `\n${body}`;
    if (rows.length > 250) {
      block += `\n\n_...(${rows.length - 250} additional rows omitted)_`;
    }
    sections.push(block);
  }

  if (sheetNames.length > 12) {
    sections.push(`_(${sheetNames.length - 12} additional sheets omitted)_`);
  }

  const combined = sections.join('\n\n') || `(${ext.toUpperCase()} workbook contained no cells)`;
  const capped = capText(combined);
  return {
    text: capped.text,
    sheets: sheetNames.length,
    truncated: capped.truncated,
  };
}

export async function parseFileFromBuffer(
  name: string,
  buffer: Buffer,
  mimeHint?: string,
  filePath?: string
): Promise<ParsedAttachment> {
  const ext = path.extname(name).toLowerCase();
  const size = buffer.length;

  if (ext === '.svg' || mimeHint === 'image/svg+xml') {
    const capped = capText(buffer.toString('utf-8'));
    return {
      id: makeId('svg'),
      name,
      path: filePath,
      size,
      mimeType: 'image/svg+xml',
      dataUrl: `data:image/svg+xml;base64,${buffer.toString('base64')}`,
      textContent: capped.text,
      docMeta: { format: 'SVG', truncated: capped.truncated },
    };
  }

  if (IMAGE_EXTS.has(ext) || mimeHint?.startsWith('image/')) {
    const mime =
      mimeHint && mimeHint.startsWith('image/')
        ? mimeHint
        : ext === '.jpg'
        ? 'image/jpeg'
        : `image/${ext.slice(1) || 'png'}`;
    return {
      id: makeId('img'),
      name,
      path: filePath,
      size,
      mimeType: mime,
      dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
    };
  }

  if (ext === '.pdf') {
    try {
      const parsed = await pdfParse(buffer);
      const normalized = String(parsed?.text || '').replace(/\n{3,}/g, '\n\n');
      const capped = capText(normalized);
      return {
        id: makeId('pdf'),
        name,
        path: filePath,
        size,
        mimeType: 'application/pdf',
        textContent: capped.text || '(No selectable text found in PDF)',
        docMeta: {
          format: 'PDF',
          pages: typeof parsed?.numpages === 'number' ? parsed.numpages : undefined,
          truncated: capped.truncated,
        },
      };
    } catch (err: any) {
      return {
        id: makeId('pdf'),
        name,
        path: filePath,
        size,
        mimeType: 'application/pdf',
        textContent: `[Failed to extract PDF text: ${err?.message || String(err)}]`,
        docMeta: { format: 'PDF' },
      };
    }
  }

  if (ext === '.docx') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const capped = capText(String(result?.value || ''));
      return {
        id: makeId('docx'),
        name,
        path: filePath,
        size,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        textContent: capped.text || '(Empty DOCX document)',
        docMeta: {
          format: 'DOCX',
          truncated: capped.truncated,
        },
      };
    } catch (err: any) {
      return {
        id: makeId('docx'),
        name,
        path: filePath,
        size,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        textContent: `[Failed to extract DOCX text: ${err?.message || String(err)}]`,
        docMeta: { format: 'DOCX' },
      };
    }
  }

  if (ext === '.xlsx' || ext === '.xls' || ext === '.csv' || ext === '.tsv') {
    try {
      const sheetData = spreadsheetToMarkdown(buffer, ext.slice(1));
      return {
        id: makeId('sheet'),
        name,
        path: filePath,
        size,
        mimeType: mimeHint || 'text/csv',
        textContent: sheetData.text,
        docMeta: {
          format: ext.slice(1).toUpperCase(),
          sheets: sheetData.sheets,
          truncated: sheetData.truncated,
        },
      };
    } catch (err: any) {
      const fallback = capText(buffer.toString('utf-8'));
      return {
        id: makeId('sheet'),
        name,
        path: filePath,
        size,
        mimeType: 'text/plain',
        textContent: fallback.text || `[Spreadsheet parse error: ${err?.message || String(err)}]`,
        docMeta: { format: ext.slice(1).toUpperCase(), truncated: fallback.truncated },
      };
    }
  }

  const capped = capText(buffer.toString('utf-8'));
  return {
    id: makeId('txt'),
    name,
    path: filePath,
    size,
    mimeType: mimeHint || 'text/plain',
    textContent: capped.text,
    docMeta: ext ? { format: ext.slice(1).toUpperCase(), truncated: capped.truncated } : undefined,
  };
}

export async function parseFileFromPath(filePath: string): Promise<ParsedAttachment | null> {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  if (stat.isDirectory()) return null;
  const buffer = fs.readFileSync(filePath);
  return parseFileFromBuffer(path.basename(filePath), buffer, undefined, filePath);
}

export function listWorkspaceFiles(workspaceRoot: string, maxFiles = 400): WorkspaceFileEntry[] {
  const root = workspaceRoot && fs.existsSync(workspaceRoot) ? path.resolve(workspaceRoot) : process.cwd();
  const results: WorkspaceFileEntry[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 5 || results.length >= maxFiles) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.DS_Store')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else {
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            relativePath: path.relative(root, fullPath).replace(/\\/g, '/'),
            fullPath,
            size: stat.size,
          });
        } catch {
          // ignore unreadable entries
        }
      }
    }
  };

  walk(root, 0);
  return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}
