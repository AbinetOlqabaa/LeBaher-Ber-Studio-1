import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  countAmharicWords,
  detectAmharicChapterHeader,
  splitAmharicParagraphs,
} from '../../src/shared/manuscriptUtils';
import type { ParagraphRecord } from '../../src/shared/types';

export interface ExtractedManuscriptDoc {
  fileName: string;
  sourceFormat: 'PDF' | 'DOCX' | 'TXT';
  chapterNumber: number | null;
  title: string | null;
  rawText: string;
  paragraphs: ParagraphRecord[];
  wordCount: number;
  sha256: string;
  error?: string;
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function decodeTextBuffer(buf: Buffer): string {
  // Handle UTF-16 LE / BE BOM if present, otherwise UTF-8
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  return buf.toString('utf8');
}

/**
 * Extracts text from a PDF preserving Amharic Unicode and true paragraph breaks using pdfjs-dist.
 */
export async function extractTextFromPdfBuffer(buf: Buffer): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const doc = await loadingTask.promise;
  const allBlocks: string[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = content.items as Array<{ str?: string; transform?: number[]; width?: number }>;

    const lines: { x: number; y: number; text: string }[] = [];
    for (const item of items) {
      if (item.str === undefined) continue;
      const x = item.transform ? Math.round(item.transform[4]) : 0;
      const y = item.transform ? Math.round(item.transform[5]) : 0;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - y) <= 4) {
        last.text += item.str;
      } else {
        lines.push({ x, y, text: item.str });
      }
    }

    // Determine normal left margin for body lines on this page
    const filteredLines = lines
      .map((l) => ({ ...l, text: l.text.trim() }))
      .filter((l) => l.text.length > 0 && !/^\d{1,3}$/.test(l.text) && l.text !== 'ለባሕር በር');

    if (filteredLines.length === 0) continue;

    // Group lines into paragraphs based on vertical Y-gaps (> 15.5pt) or centered/indented headings
    const pageBlocks: { text: string; indented: boolean }[] = [];
    let currentLines: string[] = [];
    let blockIndented = filteredLines[0].x > 96;

    for (let i = 0; i < filteredLines.length; i++) {
      const curr = filteredLines[i];
      if (i > 0) {
        const prev = filteredLines[i - 1];
        const yGap = prev.y - curr.y;
        const isHeadingChange = curr.x > 160 || prev.x > 160;
        if ((yGap > 15.5 || isHeadingChange) && currentLines.length > 0) {
          pageBlocks.push({
            text: currentLines.join(' ').replace(/\s{2,}/g, ' ').trim(),
            indented: blockIndented,
          });
          currentLines = [];
          blockIndented = curr.x > 96;
        }
      }
      currentLines.push(curr.text);
    }
    if (currentLines.length > 0) {
      pageBlocks.push({
        text: currentLines.join(' ').replace(/\s{2,}/g, ' ').trim(),
        indented: blockIndented,
      });
    }

    for (let b = 0; b < pageBlocks.length; b++) {
      const block = pageBlocks[b];
      if (
        b === 0 &&
        allBlocks.length > 0 &&
        !block.indented &&
        !/[።?!.”»]$/.test(allBlocks[allBlocks.length - 1])
      ) {
        allBlocks[allBlocks.length - 1] = `${allBlocks[allBlocks.length - 1]} ${block.text}`.replace(/\s{2,}/g, ' ');
      } else {
        allBlocks.push(block.text);
      }
    }
  }

  return allBlocks.join('\n\n');
}

export async function extractSingleFile(
  fileName: string,
  buffer: Buffer
): Promise<ExtractedManuscriptDoc> {
  const ext = path.extname(fileName).toLowerCase();
  const sha256 = sha256Buffer(buffer);
  let rawText = '';
  let sourceFormat: 'PDF' | 'DOCX' | 'TXT' = 'TXT';

  try {
    if (ext === '.pdf') {
      sourceFormat = 'PDF';
      rawText = await extractTextFromPdfBuffer(buffer);
    } else if (ext === '.docx') {
      sourceFormat = 'DOCX';
      const result = await mammoth.extractRawText({ buffer });
      rawText = result.value;
    } else if (ext === '.txt') {
      sourceFormat = 'TXT';
      rawText = decodeTextBuffer(buffer);
    } else {
      return {
        fileName,
        sourceFormat: 'TXT',
        chapterNumber: null,
        title: null,
        rawText: '',
        paragraphs: [],
        wordCount: 0,
        sha256,
        error: `Unsupported file extension "${ext}". Accepted formats: PDF, DOCX, TXT, ZIP.`,
      };
    }

    const cleanedRaw = rawText.trim();
    if (!cleanedRaw) {
      return {
        fileName,
        sourceFormat,
        chapterNumber: null,
        title: null,
        rawText: '',
        paragraphs: [],
        wordCount: 0,
        sha256,
        error: `No readable text could be extracted from "${fileName}". The document may be empty or scanned without selectable Unicode text.`,
      };
    }

    const paragraphs = splitAmharicParagraphs(cleanedRaw);
    const detected = detectAmharicChapterHeader(cleanedRaw, fileName);
    const wordCount = countAmharicWords(paragraphs.map((p) => p.text).join(' '));

    return {
      fileName,
      sourceFormat,
      chapterNumber: detected.chapterNumber,
      title: detected.title,
      rawText: cleanedRaw,
      paragraphs,
      wordCount,
      sha256,
    };
  } catch (err) {
    return {
      fileName,
      sourceFormat,
      chapterNumber: null,
      title: null,
      rawText: '',
      paragraphs: [],
      wordCount: 0,
      sha256,
      error: `Failed to parse "${fileName}": ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function extractManuscriptUpload(
  fileName: string,
  buffer: Buffer
): Promise<ExtractedManuscriptDoc[]> {
  const ext = path.extname(fileName).toLowerCase();
  if (ext !== '.zip') {
    return [await extractSingleFile(fileName, buffer)];
  }

  try {
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();
    const docs: ExtractedManuscriptDoc[] = [];

    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const base = path.basename(entry.entryName);
      if (base.startsWith('.') || base.startsWith('__MACOSX')) continue;
      const entryExt = path.extname(base).toLowerCase();
      if (!['.pdf', '.docx', '.txt'].includes(entryExt)) continue;
      const data = entry.getData();
      docs.push(await extractSingleFile(base, data));
    }

    if (docs.length === 0) {
      return [
        {
          fileName,
          sourceFormat: 'TXT',
          chapterNumber: null,
          title: null,
          rawText: '',
          paragraphs: [],
          wordCount: 0,
          sha256: sha256Buffer(buffer),
          error: `ZIP archive "${fileName}" contained no PDF, DOCX, or TXT chapter files.`,
        },
      ];
    }

    return docs;
  } catch (err) {
    return [
      {
        fileName,
        sourceFormat: 'TXT',
        chapterNumber: null,
        title: null,
        rawText: '',
        paragraphs: [],
        wordCount: 0,
        sha256: sha256Buffer(buffer),
        error: `Corrupted or unreadable ZIP file "${fileName}": ${err instanceof Error ? err.message : String(err)}`,
      },
    ];
  }
}

export function saveOriginalUploadFile(targetDir: string, fileName: string, buffer: Buffer): string {
  fs.mkdirSync(targetDir, { recursive: true });
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._\-\u1200-\u137F]/g, '_');
  const fullPath = path.join(targetDir, safeName);
  fs.writeFileSync(fullPath, buffer);
  return safeName;
}
