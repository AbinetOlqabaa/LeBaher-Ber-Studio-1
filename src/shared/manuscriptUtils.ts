import type { NarrationSegment, ParagraphRecord } from './types';

const AMHARIC_UNITS: Record<string, number> = {
  'አንድ': 1,
  'ሁለት': 2,
  'ሦስት': 3,
  'ሶስት': 3,
  'አራት': 4,
  'አምስት': 5,
  'ስድስት': 6,
  'ሰባት': 7,
  'ስምንት': 8,
  'ዘጠኝ': 9,
  'አሥር': 10,
  'አስር': 10,
};

const AMHARIC_TENS: Record<string, number> = {
  'አሥራ': 10,
  'አስራ': 10,
  'ሃያ': 20,
  'ሠላሳ': 30,
  'ሰላሳ': 30,
  'አርባ': 40,
  'ሃምሳ': 50,
  'አምሳ': 50,
  'ስድሳ': 60,
  'ስልሳ': 60,
};

const GEEZ_DIGITS: Record<string, number> = {
  '፩': 1, '፪': 2, '፫': 3, '፬': 4, '፭': 5, '፮': 6, '፯': 7, '፰': 8, '፱': 9,
  '፲': 10, '፳': 20, '፴': 30, '፵': 40, '፶': 50, '፷': 60, '፸': 70, '፹': 80, '፺': 90, '፻': 100,
};

/**
 * Browser- and Node-safe deterministic hash (FNV-1a 64-bit hex-like) for quick checksum verification.
 */
export function computeDeterministicChecksum(text: string): string {
  const normalized = text.normalize('NFC');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i << 5) | (i >>> 2));
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function parseAmharicOrGeezNumber(token: string): number | null {
  const cleaned = token.trim().replace(/[.:፡።]/g, '');
  if (/^\d+$/.test(cleaned)) {
    const n = Number.parseInt(cleaned, 10);
    return n > 0 && n <= 500 ? n : null;
  }

  // Ge'ez numerals e.g. ፭ or ፷፩
  let geezTotal = 0;
  let hasGeez = false;
  for (const ch of cleaned) {
    if (GEEZ_DIGITS[ch] !== undefined) {
      geezTotal += GEEZ_DIGITS[ch];
      hasGeez = true;
    } else {
      hasGeez = false;
      break;
    }
  }
  if (hasGeez && geezTotal > 0) return geezTotal;

  // Amharic word numbers
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    if (AMHARIC_UNITS[parts[0]]) return AMHARIC_UNITS[parts[0]];
    if (AMHARIC_TENS[parts[0]]) return AMHARIC_TENS[parts[0]];
  } else if (parts.length === 2) {
    const ten = AMHARIC_TENS[parts[0]];
    const unit = AMHARIC_UNITS[parts[1]];
    if (ten !== undefined && unit !== undefined) return ten + unit;
  }
  return null;
}

export function detectAmharicChapterHeader(
  rawText: string,
  fallbackFileName?: string
): { chapterNumber: number | null; title: string | null } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\d+$/.test(l));

  let chapterNumber: number | null = null;
  let title: string | null = null;

  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    const line = lines[i];
    if (/^መቅድም$/.test(line)) {
      chapterNumber = 0;
      if (i + 1 < lines.length && lines[i + 1].length <= 120) {
        title = lines[i + 1];
      }
      break;
    }
    if (/^ማሳረጊያ$/.test(line)) {
      chapterNumber = 61;
      if (i + 1 < lines.length && lines[i + 1].length <= 120) {
        title = lines[i + 1];
      }
      break;
    }
    const amMatch = line.match(/^ምዕራፍ\s+(.+)$/);
    if (amMatch) {
      const parsed = parseAmharicOrGeezNumber(amMatch[1]);
      if (parsed !== null) {
        chapterNumber = parsed;
        if (i + 1 < lines.length && lines[i + 1].length <= 120) {
          title = lines[i + 1];
        }
        break;
      }
    }
    const enMatch = line.match(/^chapter\s+(\d+)(?:\s*[:\-–]\s*(.+))?$/i);
    if (enMatch) {
      chapterNumber = Number.parseInt(enMatch[1], 10);
      if (enMatch[2]) {
        title = enMatch[2].trim();
      } else if (i + 1 < lines.length && lines[i + 1].length <= 120) {
        title = lines[i + 1];
      }
      break;
    }
  }

  if (chapterNumber === null && fallbackFileName) {
    const fileNum = fallbackFileName.match(/(?:^|[^0-9])(\d{1,2})(?:[^0-9]|$)/);
    if (fileNum) {
      const parsed = Number.parseInt(fileNum[1], 10);
      if (parsed >= 0 && parsed <= 61) chapterNumber = parsed;
    }
  }

  if (title === null && fallbackFileName) {
    const fnTitle = fallbackFileName.match(/^\d{2}_[^-]+-\s*(.+)\.(?:docx|pdf|txt)$/i);
    if (fnTitle) {
      title = fnTitle[1].trim();
    }
  }

  return { chapterNumber, title };
}

/**
 * Cleans PDF page headers/footers (standalone page numbers and repeated book footer "ለባሕር በር")
 * while preserving every literary paragraph in exact original Amharic Unicode order.
 */
export function splitAmharicParagraphs(rawText: string): ParagraphRecord[] {
  const normalized = rawText.replace(/\r\n/g, '\n').normalize('NFC');
  const rawBlocks = normalized.split(/\n{2,}/);
  const paragraphs: ParagraphRecord[] = [];

  for (const block of rawBlocks) {
    const cleanedLines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) return false;
        if (/^\d{1,3}$/.test(line)) return false; // standalone PDF page number
        if (line === 'ለባሕር በር') return false; // repeated page footer
        return true;
      });

    if (cleanedLines.length === 0) continue;
    const text = cleanedLines.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (!text) continue;

    const index = paragraphs.length;
    paragraphs.push({
      paragraphId: `p_${String(index + 1).padStart(3, '0')}`,
      index,
      text,
      checksum: computeDeterministicChecksum(text),
    });
  }

  return paragraphs;
}

/**
 * Splits a paragraph into TTS-ready chunks at sentence boundaries (።, ?!.) without ever
 * splitting a word or corrupting an Amharic Unicode character sequence.
 */
export function segmentParagraphForTTS(text: string, maxChars = 420): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  // Split after Amharic sentence-ending punctuation (።) or standard punctuation, keeping quote marks attached
  const sentenceRegex = /[^።?!.]+[።?!.]+(?:[”"»'])?/g;
  const matches = trimmed.match(sentenceRegex);
  const sentences = matches && matches.length > 0
    ? matches.map((s) => s.trim())
    : [trimmed];

  // Capture any trailing fragment not ending with punctuation
  const matchedJoined = matches ? matches.join('') : '';
  if (matches && matchedJoined.length < trimmed.length) {
    const remainder = trimmed.slice(matchedJoined.length).trim();
    if (remainder) sentences.push(remainder);
  }

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!current) {
      if (sentence.length <= maxChars) {
        current = sentence;
      } else {
        // Split very long sentence on Amharic clause punctuation (፣ or ;) or word boundary
        const words = sentence.split(/\s+/);
        let sub = '';
        for (const word of words) {
          if (!sub) {
            sub = word;
          } else if (sub.length + 1 + word.length <= maxChars) {
            sub += ' ' + word;
          } else {
            chunks.push(sub);
            sub = word;
          }
        }
        if (sub) current = sub;
      }
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current += ' ' + sentence;
    } else {
      chunks.push(current);
      if (sentence.length <= maxChars) {
        current = sentence;
      } else {
        const words = sentence.split(/\s+/);
        let sub = '';
        for (const word of words) {
          if (!sub) {
            sub = word;
          } else if (sub.length + 1 + word.length <= maxChars) {
            sub += ' ' + word;
          } else {
            chunks.push(sub);
            sub = word;
          }
        }
        current = sub;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function detectMissingChapters(
  uploadedNumbers: number[],
  totalChapters = 61,
  minChapter = 1
): number[] {
  const present = new Set(uploadedNumbers);
  const missing: number[] = [];
  const end = minChapter === 0 ? totalChapters - 1 : totalChapters;
  for (let i = minChapter; i <= end; i++) {
    if (!present.has(i)) missing.push(i);
  }
  return missing;
}

export function countAmharicWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

export function verifyManuscriptIntegrity(
  originalParagraphs: ParagraphRecord[],
  segments: NarrationSegment[]
): { passed: boolean; issues: string[] } {
  const issues: string[] = [];
  const segByParagraph = new Map<string, string[]>();

  for (const seg of segments) {
    const existing = segByParagraph.get(seg.paragraphId) ?? [];
    existing.push(seg.originalText.trim());
    segByParagraph.set(seg.paragraphId, existing);
  }

  for (const p of originalParagraphs) {
    const segTexts = segByParagraph.get(p.paragraphId);
    if (!segTexts || segTexts.length === 0) {
      issues.push(`Missing paragraph ${p.paragraphId} in narration script.`);
      continue;
    }
    const reconstructed = segTexts.join(' ').replace(/\s{2,}/g, ' ').trim();
    const originalClean = p.text.replace(/\s{2,}/g, ' ').trim();
    if (reconstructed !== originalClean) {
      issues.push(`Text discrepancy in ${p.paragraphId}: original literary wording was altered.`);
    }
  }

  if (segments.length === 0 && originalParagraphs.length > 0) {
    issues.push('Narration script contains zero segments.');
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}
