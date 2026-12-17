import fs from 'node:fs';
import path from 'node:path';
import type {
  AudioInventoryItem,
  ChapterAnalysis,
  ChapterInventoryItem,
  CharacterProfile,
  ModelConfiguration,
  NarrationSegment,
  ParagraphRecord,
  ProcessingHistoryEntry,
  ProjectState,
  PronunciationEntry,
  QAReport,
  SoundDesignCue,
  VoiceTestSample,
} from '../../src/shared/types';
import { extractSingleFile, saveOriginalUploadFile } from './ingestion';
import { computeDeterministicChecksum, countAmharicWords } from '../../src/shared/manuscriptUtils';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), 'workspace_data');
export const DEFAULT_PROJECT_ID = 'lebaher_ber';
const MANUSCRIPTS_DIR = path.resolve(process.cwd(), 'manuscripts');
const SAMPLE_CH5_PDF = path.resolve(
  process.cwd(),
  'public/assets/aistudio/05___________-____________73c0fd14.pdf'
);

export function getProjectDir(projectId = DEFAULT_PROJECT_ID): string {
  return path.join(WORKSPACE_ROOT, 'projects', projectId);
}

export function getChapterDir(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): string {
  return path.join(getProjectDir(projectId), 'chapters', `ch_${String(chapterNumber).padStart(2, '0')}`);
}

export function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function buildInitialCharacters(): CharacterProfile[] {
  return [
    {
      id: 'NARRATOR',
      characterCode: 'NARRATOR',
      canonicalName: 'Main Narrator (ዋና ተራኪ)',
      alternativeSpellings: ['ዋና ተራኪ'],
      gender: 'Male',
      age: 'Mature adult (creative direction)',
      ageIsInference: false,
      personality: 'Sophisticated, literary, warm, composed, emotionally controlled observer.',
      background: 'Permanent literary audiobook narrator across all 61 chapters of ለባሕር በር.',
      relationships: 'Third-person literary narrator framing all scenes and character perspectives.',
      speechCharacteristics: 'Articulate educated Ethiopian Amharic, measured cadence, natural phrasing.',
      voiceId: 'Charon',
      pitch: 'Medium to medium-low',
      vocalTexture: 'Warm, resonant, literary baritone',
      speakingSpeed: 0.96,
      accent: 'Educated Addis Ababa / standard literary Ethiopian Amharic',
      emotionalRange: 'Controlled tension, quiet nostalgia, atmospheric suspense, analytical clarity',
      pronunciationNotes: 'Maintain clear Ethiopic gemination and natural clause pauses at ። and ፣.',
      consistencyRules: 'Permanent narrator identity across all 61 chapters. Never switch to character voice during descriptive narration or indirect reported speech.',
      isNarrator: true,
      provisional: true,
      sourceChapters: [5],
    },
    {
      id: 'CHAR_001',
      characterCode: 'CHARACTER 001',
      canonicalName: 'ቴዎድሮስ አስፋው',
      alternativeSpellings: ['ቴዎድሮስ'],
      gender: 'Male',
      age: 'Not established in Chapter 5 (adult scholar; childhood memory 31 years after 1984 E.C.)',
      ageIsInference: true,
      personality: 'Intellectual, reserved, thoughtful, analytical, emotionally restrained.',
      background: 'Scholar who published port-policy criticism; grandson of Dejazmach Dejen; visited Assab at age 11 in 1984 E.C.',
      relationships: 'Working partner and emerging emotional bond with ሰላም ታደሰ; son of an eyewitness father, grandson of Dejazmach Dejen.',
      speechCharacteristics: 'Articulate, measured, economical with words; deeper voice when memories surface.',
      voiceId: 'Fenrir',
      pitch: 'Medium-low',
      vocalTexture: 'Warm resonance, dry measured restraint',
      speakingSpeed: 0.95,
      accent: 'Educated Highland Ethiopian Amharic',
      emotionalRange: 'Stoic reserve, quiet vulnerability when recalling Assab and his father',
      pronunciationNotes: 'Pronounce ቴዎድሮስ (Tewodros) with authentic Amharic cadence.',
      consistencyRules: 'Preserve medium-low controlled scholar delivery across all chapters.',
      isNarrator: false,
      provisional: true,
      sourceChapters: [5],
    },
    {
      id: 'CHAR_002',
      characterCode: 'CHARACTER 002',
      canonicalName: 'ሰላም ታደሰ',
      alternativeSpellings: ['ሰላም'],
      gender: 'Female',
      age: '38 (established in Chapter 5)',
      ageIsInference: false,
      personality: 'Intelligent, analytical, determined, confident, composed, and observant.',
      background: 'Co-creator/custodian of the Saba numerical system (የሳባ ሥነ-አኃዝ ውቅር); University of Cape Town postgraduate alumna.',
      relationships: 'Colleague and trusted partner to ቴዎድሮስ አስፋው.',
      speechCharacteristics: 'Thoughtful, precise, firm, natural, unhurried.',
      voiceId: 'Kore',
      pitch: 'Medium',
      vocalTexture: 'Clear articulation, confident poised timbre',
      speakingSpeed: 1.0,
      accent: 'Educated Northern / Tigray-influenced standard Amharic clarity',
      emotionalRange: 'Composed resolve, understated dry wit, quiet empathy',
      pronunciationNotes: 'English shirt text "HACK THE PLANET" and technical terms ("Parent system", "Hard disk") pronounced naturally within Amharic syntax.',
      consistencyRules: 'Maintain composed, clear female register throughout all 61 chapters.',
      isNarrator: false,
      provisional: true,
      sourceChapters: [5],
    },
    {
      id: 'CHAR_SYSTEM',
      characterCode: 'CHARACTER 003 (PROVISIONAL)',
      canonicalName: 'የምጽዋ/ዓሰብ ሰርቨር መልእክት (Server Terminal)',
      alternativeSpellings: ['ፓረንት ሲስተም', 'Parent system'],
      gender: 'Neutral / Synthetic',
      age: 'Timeless (sealed since 1979 E.C.)',
      ageIsInference: false,
      personality: 'Patient, enigmatic, resonant machine intelligence greeting the descendant of Solomon.',
      background: 'Legacy server network discovered inside the coastal concrete facility south of Assab.',
      relationships: 'Addresses ቴዎድሮስ as "የሰለሞን ዘር" (seed of Solomon).',
      speechCharacteristics: 'Slow, deliberate, faintly resonant synthetic cadence.',
      voiceId: 'Zephyr',
      pitch: 'Medium-neutral, crisp',
      vocalTexture: 'Clean, slightly detached digital precision',
      speakingSpeed: 0.9,
      accent: 'Standard neutral Amharic',
      emotionalRange: 'Eerie patience, solemn recognition',
      pronunciationNotes: 'Deliver "በደህና ተመለስክ፣ የሰለሞን ዘር። ስጠብቅህ ነበር።" with calm deliberate spacing.',
      consistencyRules: 'Used strictly for direct terminal text display/voice in Chapter 5 unless expanded later.',
      isNarrator: false,
      provisional: true,
      sourceChapters: [5],
    },
  ];
}

function buildInitialPronunciations(): PronunciationEntry[] {
  return [
    { id: 'pron_01', term: 'ለባሕር በር', category: 'LITERARY', phoneticGuide: 'Le-ba-hir Ber (aspirated h in ሕር)', notes: 'Novel title; preserve solemn cadence.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_02', term: 'የምጽዋ መናፍስት', category: 'LITERARY', phoneticGuide: 'Ye-Mits-wa Me-na-fist', notes: 'Chapter 5 title; Massawa.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_03', term: 'ቴዎድሮስ አስፋው', category: 'CHARACTER_NAME', phoneticGuide: 'Te-wo-dros As-faw', notes: 'Primary male protagonist.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_04', term: 'ሰላም ታደሰ', category: 'CHARACTER_NAME', phoneticGuide: 'Se-lam Tad-de-se (geminate d)', notes: 'Primary female protagonist.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_05', term: 'ደጃዝማች ደጀን', category: 'CHARACTER_NAME', phoneticGuide: 'De-jaz-mach De-jen', notes: 'Historical military title.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_06', term: 'ሐሰን አል-ፋይዳ', category: 'CHARACTER_NAME', phoneticGuide: 'Ha-sen Al-Fay-da', notes: 'Name referenced at Eritrea border crossing.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_07', term: 'ዓሰብ', category: 'PLACE_NAME', phoneticGuide: 'A-seb', notes: 'Red Sea port city.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_08', term: 'ዳሎል', category: 'PLACE_NAME', phoneticGuide: 'Da-lol', notes: 'Danakil depression rift valley.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_09', term: 'እንጦጦ', category: 'PLACE_NAME', phoneticGuide: 'In-to-to (ejective t)', notes: 'Mountains above Addis Ababa.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_10', term: 'የሳባ ሥነ-አኃዝ ውቅር', category: 'TECHNICAL', phoneticGuide: 'Ye-Sa-ba Si-ne A-haz Wi-qir', notes: 'Saba numerical architecture.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_11', term: 'ፓረንት ሲስተም', category: 'FOREIGN_WORD', phoneticGuide: 'Pa-rent Sis-tem (Parent system)', notes: 'Amharic transliteration paired with English parenthetical.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_12', term: 'ሀርድ ዲስክ', category: 'FOREIGN_WORD', phoneticGuide: 'Hard Disk', notes: 'Transliterated hardware term.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_13', term: 'HACK THE PLANET', category: 'FOREIGN_WORD', phoneticGuide: 'Hack the Planet (natural English articulation)', notes: 'T-shirt inscription.', uncertain: false, sourceChapters: [5] },
    { id: 'pron_14', term: 'እ.ኤ.አ. በ2018ቱ', category: 'TECHNICAL', phoneticGuide: 'Be-hu-let shi as-ra sim-mint-tu (E.C./Gregorian marker)', notes: 'Check natural reading of እ.ኤ.አ. ("እንደ አውሮፓውያን አቆጣጠር" or "እ-ኤ-አ").', uncertain: true, sourceChapters: [5] },
  ];
}

function buildInitialMusicLicenses() {
  return [
    {
      trackId: 'amb_highland_wind',
      category: 'neutral_ambience',
      title: 'Ethiopian Highland Night Wind (Synthesized)',
      license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
      source: 'Server FFmpeg lavfi pink-noise filtered ambient generator',
      commercialUseAllowed: true,
      vocalsPresent: false,
    },
    {
      trackId: 'amb_red_sea_waves',
      category: 'reflection',
      title: 'Red Sea Nocturnal Surf & Salt Breeze (Synthesized)',
      license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
      source: 'Server FFmpeg lavfi modulated low-frequency surf synthesis',
      commercialUseAllowed: true,
      vocalsPresent: false,
    },
    {
      trackId: 'amb_border_suspense',
      category: 'suspense',
      title: 'Dusk Checkpoint Low Pulse Drone (Synthesized)',
      license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
      source: 'Server FFmpeg lavfi harmonic minor sub-drone',
      commercialUseAllowed: true,
      vocalsPresent: false,
    },
    {
      trackId: 'amb_server_vault',
      category: 'mystery',
      title: 'Subterranean Server Hum & Resonance (Synthesized)',
      license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
      source: 'Server FFmpeg lavfi 60Hz/120Hz clean harmonic room tone',
      commercialUseAllowed: true,
      vocalsPresent: false,
    },
  ];
}

export async function ensureProjectInitialized(projectId = DEFAULT_PROJECT_ID): Promise<void> {
  const dir = getProjectDir(projectId);
  const manifestPath = path.join(dir, 'PROJECT_MANIFEST.json');
  const hasManuscriptFolderDocx =
    projectId === DEFAULT_PROJECT_ID &&
    fs.existsSync(MANUSCRIPTS_DIR) &&
    fs.readdirSync(MANUSCRIPTS_DIR).some((f) => f.toLowerCase().endsWith('.docx'));

  if (fs.existsSync(manifestPath)) {
    if (hasManuscriptFolderDocx) {
      await syncWorkspaceManuscriptsFolder(projectId);
    }
    return;
  }

  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'originals'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'exports'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ambience'), { recursive: true });

  const now = new Date().toISOString();
  const totalSections = hasManuscriptFolderDocx ? 62 : 61;
  const startIdx = hasManuscriptFolderDocx ? 0 : 1;

  const chapters: ChapterInventoryItem[] = [];
  for (let n = startIdx; n <= 61; n++) {
    chapters.push({
      id: `ch_${String(n).padStart(2, '0')}`,
      chapterNumber: n,
      title:
        n === 0
          ? 'መቅድም — ነባሩ ባሕር'
          : n === 5
          ? 'የምጽዋ መናፍስት'
          : n === 61 && hasManuscriptFolderDocx
          ? 'ማሳረጊያ — ለባሕር በር'
          : `ምዕራፍ ${n} (ያልተጫነ / Not Uploaded)`,
      status: 'NOT_STARTED',
      checksum: '',
      sourceFormat: 'MISSING',
      originalFileName: null,
      paragraphCount: 0,
      wordCount: 0,
      segmentCount: 0,
      completedSegments: 0,
      failedSegments: 0,
      durationSec: 0,
      hasMasterWav: false,
      hasListeningMp3: false,
      needsReviewCount: 0,
      lastUpdated: now,
    });
  }

  // Fallback sample Chapter 5 ingestion for non-default test workspaces or when manuscripts/ is absent
  const history: ProcessingHistoryEntry[] = [];
  if (!hasManuscriptFolderDocx && fs.existsSync(SAMPLE_CH5_PDF)) {
    const pdfBuf = fs.readFileSync(SAMPLE_CH5_PDF);
    const extracted = await extractSingleFile('05_የምጽዋ_መናፍስት.pdf', pdfBuf);
    if (!extracted.error && extracted.paragraphs.length > 0) {
      const savedOrigName = saveOriginalUploadFile(path.join(dir, 'originals'), '05_የምጽዋ_መናፍስት.pdf', pdfBuf);
      const chDir = getChapterDir(5, projectId);
      fs.mkdirSync(path.join(chDir, 'segments'), { recursive: true });
      fs.mkdirSync(path.join(chDir, 'master'), { recursive: true });

      writeJsonAtomic(path.join(chDir, 'text.json'), {
        chapterNumber: 5,
        title: extracted.title || 'የምጽዋ መናፍስት',
        checksum: extracted.sha256,
        originalFileName: savedOrigName,
        rawText: extracted.rawText,
        paragraphs: extracted.paragraphs,
        ingestedAt: now,
      });

      const ch5Item = chapters.find((c) => c.chapterNumber === 5);
      if (ch5Item) {
        ch5Item.title = extracted.title || 'የምጽዋ መናፍስት';
        ch5Item.status = 'INGESTED';
        ch5Item.checksum = extracted.sha256;
        ch5Item.sourceFormat = 'PDF';
        ch5Item.originalFileName = savedOrigName;
        ch5Item.paragraphCount = extracted.paragraphs.length;
        ch5Item.wordCount = countAmharicWords(extracted.paragraphs.map((p) => p.text).join(' '));
        ch5Item.lastUpdated = now;

        history.push({
          id: `hist_${Date.now()}`,
          timestamp: now,
          phase: 'PHASE 1: Manuscript Ingestion',
          chapterNumber: 5,
          segmentId: null,
          level: 'SUCCESS',
          message: `Ingested Chapter 5 (${ch5Item.title}) from attached PDF (${ch5Item.paragraphCount} paragraphs, ${ch5Item.wordCount} words, SHA-256 ${extracted.sha256.slice(0, 12)}…).`,
        });
      }
    }
  }

  const state: ProjectState = {
    projectId,
    title: 'ለባሕር በር',
    totalChapters: totalSections,
    languageMode: 'bilingual',
    currentPhase: 'PHASE 1: Manuscript Ingestion',
    currentTask: 'Chapter 5 ingested and ready for pilot analysis & voice calibration',
    isAutonomousRunning: false,
    lastCheckpointAt: now,
    lastCompletedSegmentId: null,
    totalAudioDurationSec: 0,
    totalStorageBytes: 0,
    pendingTasksCount: 1,
    failedSegmentsCount: 0,
    quotaRecoveryMessage: null,
  };

  const models: ModelConfiguration = {
    textModel: 'gemini-4-hydrogen',
    ttsModel: 'gemini-3.8-flash-tts',
    ttsFallbackModel: 'gemini-3.8-flash-lite-tts',
    transcriptionModel: 'gemini-3.5-transcribe',
    availableModels: [
      { id: 'gemini-4-hydrogen', role: 'text', available: true, note: 'Primary literary analysis & Amharic script engine' },
      { id: 'gemini-3.5-flash-lite', role: 'text', available: true, note: 'Fast text fallback' },
      { id: 'gemini-3.8-flash-tts', role: 'tts', available: true, note: 'Flagship expressive voice & character direction TTS' },
      { id: 'gemini-3.8-flash-lite-tts', role: 'tts', available: true, note: 'High-efficiency TTS comparison & bulk production' },
      { id: 'gemini-3.5-transcribe', role: 'transcription', available: true, note: 'Independent audio transcription QA pass' },
    ],
    quotaStatus: 'UNKNOWN',
    lastError: null,
    lastCheckedAt: now,
  };

  writeJsonAtomic(manifestPath, {
    formatVersion: '1.0.0',
    projectId,
    title: 'ለባሕር በር',
    totalChapters: totalSections,
    createdAt: now,
    updatedAt: now,
    pilotChapter: 5,
  });
  writeJsonAtomic(path.join(dir, 'PROJECT_STATE.json'), state);
  writeJsonAtomic(path.join(dir, 'CHAPTER_INVENTORY.json'), chapters);
  writeJsonAtomic(path.join(dir, 'CHARACTER_BIBLE.json'), buildInitialCharacters());
  writeJsonAtomic(path.join(dir, 'PRONUNCIATION_DICTIONARY.json'), buildInitialPronunciations());
  writeJsonAtomic(path.join(dir, 'MODEL_CONFIGURATION.json'), models);
  writeJsonAtomic(path.join(dir, 'PROCESSING_HISTORY.json'), history);
  writeJsonAtomic(path.join(dir, 'AUDIO_INVENTORY.json'), []);
  writeJsonAtomic(path.join(dir, 'VOICE_TESTS.json'), []);
  writeJsonAtomic(path.join(dir, 'MUSIC_LICENSES.json'), buildInitialMusicLicenses());

  if (hasManuscriptFolderDocx) {
    await syncWorkspaceManuscriptsFolder(projectId);
  }
}

export async function syncWorkspaceManuscriptsFolder(projectId = DEFAULT_PROJECT_ID): Promise<{
  syncedCount: number;
  skippedCount: number;
  totalSections: number;
}> {
  if (!fs.existsSync(MANUSCRIPTS_DIR)) {
    return { syncedCount: 0, skippedCount: 0, totalSections: getChapterInventory(projectId).length };
  }

  const docxFiles = fs
    .readdirSync(MANUSCRIPTS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.docx'))
    .sort();

  if (docxFiles.length === 0) {
    return { syncedCount: 0, skippedCount: 0, totalSections: getChapterInventory(projectId).length };
  }

  const dir = getProjectDir(projectId);
  const now = new Date().toISOString();
  const inventory = getChapterInventory(projectId);

  // Ensure Chapter 0 (Prologue) slot exists when syncing full novel manuscripts
  if (!inventory.some((c) => c.chapterNumber === 0)) {
    inventory.unshift({
      id: 'ch_00',
      chapterNumber: 0,
      title: 'መቅድም — ነባሩ ባሕር',
      status: 'NOT_STARTED',
      checksum: '',
      sourceFormat: 'MISSING',
      originalFileName: null,
      paragraphCount: 0,
      wordCount: 0,
      segmentCount: 0,
      completedSegments: 0,
      failedSegments: 0,
      durationSec: 0,
      hasMasterWav: false,
      hasListeningMp3: false,
      needsReviewCount: 0,
      lastUpdated: now,
    });
  }

  // Archive the master full-book PDF into originals if present and not yet archived
  const fullPdfName = fs.readdirSync(MANUSCRIPTS_DIR).find((f) => f.toLowerCase().endsWith('.pdf'));
  if (fullPdfName) {
    const destOrigPdf = path.join(dir, 'originals', fullPdfName.replace(/[^a-zA-Z0-9._\-\u1200-\u137F]/g, '_'));
    if (!fs.existsSync(destOrigPdf)) {
      fs.copyFileSync(path.join(MANUSCRIPTS_DIR, fullPdfName), destOrigPdf);
    }
  }

  let syncedCount = 0;
  let skippedCount = 0;

  for (const fileName of docxFiles) {
    const fullPath = path.join(MANUSCRIPTS_DIR, fileName);
    const buf = fs.readFileSync(fullPath);
    const extracted = await extractSingleFile(fileName, buf);
    if (extracted.error || extracted.chapterNumber === null || extracted.paragraphs.length === 0) {
      continue;
    }

    const chNum = extracted.chapterNumber;
    const item = inventory.find((c) => c.chapterNumber === chNum);
    if (!item) continue;

    // Never re-ingest or overwrite a section whose exact DOCX checksum is already stored
    if (item.sourceFormat === 'DOCX' && item.checksum === extracted.sha256 && item.paragraphCount > 0) {
      skippedCount++;
      continue;
    }

    const savedOrigName = saveOriginalUploadFile(path.join(dir, 'originals'), fileName, buf);
    const chDir = getChapterDir(chNum, projectId);
    fs.mkdirSync(path.join(chDir, 'segments'), { recursive: true });
    fs.mkdirSync(path.join(chDir, 'master'), { recursive: true });

    const cleanTitle = extracted.title || item.title;
    writeJsonAtomic(path.join(chDir, 'text.json'), {
      chapterNumber: chNum,
      title: cleanTitle,
      checksum: extracted.sha256,
      originalFileName: savedOrigName,
      rawText: extracted.rawText,
      paragraphs: extracted.paragraphs,
      ingestedAt: now,
    });

    item.title = cleanTitle;
    if (item.status === 'NOT_STARTED') {
      item.status = 'INGESTED';
    }
    item.checksum = extracted.sha256;
    item.sourceFormat = 'DOCX';
    item.originalFileName = savedOrigName;
    item.paragraphCount = extracted.paragraphs.length;
    item.wordCount = extracted.wordCount;
    item.lastUpdated = now;
    syncedCount++;
  }

  inventory.sort((a, b) => a.chapterNumber - b.chapterNumber);
  saveChapterInventory(inventory, projectId);

  // Sync totalChapters on manifest & state
  const manifestPath = path.join(dir, 'PROJECT_MANIFEST.json');
  const manifest = readJsonSafe<Record<string, unknown>>(manifestPath, {});
  manifest.totalChapters = inventory.length;
  manifest.updatedAt = now;
  writeJsonAtomic(manifestPath, manifest);

  const state = getProjectState(projectId);
  state.totalChapters = inventory.length;
  if (syncedCount > 0) {
    const totalWords = inventory.reduce((acc, c) => acc + c.wordCount, 0);
    const totalParas = inventory.reduce((acc, c) => acc + c.paragraphCount, 0);
    state.currentTask = `Complete ${inventory.length}-section novel ingested (${totalParas.toLocaleString()} paragraphs, ${totalWords.toLocaleString()} Amharic words)`;
    saveProjectState(state, projectId);

    appendHistory(
      {
        phase: 'PHASE 1: Manuscript Ingestion',
        chapterNumber: null,
        segmentId: null,
        level: 'SUCCESS',
        message: `Synced ${syncedCount} chapter DOCX manuscripts from /manuscripts (${inventory.length} sections total, ${totalParas.toLocaleString()} paragraphs, ${totalWords.toLocaleString()} Amharic words).`,
      },
      projectId
    );
  } else {
    saveProjectState(state, projectId);
  }

  return { syncedCount, skippedCount, totalSections: inventory.length };
}

export function getProjectState(projectId = DEFAULT_PROJECT_ID): ProjectState {
  return readJsonSafe<ProjectState>(path.join(getProjectDir(projectId), 'PROJECT_STATE.json'), {
    projectId,
    title: 'ለባሕር በር',
    totalChapters: 61,
    languageMode: 'bilingual',
    currentPhase: 'PHASE 1',
    currentTask: 'Idle',
    isAutonomousRunning: false,
    lastCheckpointAt: new Date().toISOString(),
    lastCompletedSegmentId: null,
    totalAudioDurationSec: 0,
    totalStorageBytes: 0,
    pendingTasksCount: 0,
    failedSegmentsCount: 0,
    quotaRecoveryMessage: null,
  });
}

export function saveProjectState(state: ProjectState, projectId = DEFAULT_PROJECT_ID): void {
  state.lastCheckpointAt = new Date().toISOString();
  writeJsonAtomic(path.join(getProjectDir(projectId), 'PROJECT_STATE.json'), state);
}

export function getChapterInventory(projectId = DEFAULT_PROJECT_ID): ChapterInventoryItem[] {
  return readJsonSafe<ChapterInventoryItem[]>(path.join(getProjectDir(projectId), 'CHAPTER_INVENTORY.json'), []);
}

export function saveChapterInventory(chapters: ChapterInventoryItem[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'CHAPTER_INVENTORY.json'), chapters);
}

export function getCharacterBible(projectId = DEFAULT_PROJECT_ID): CharacterProfile[] {
  return readJsonSafe<CharacterProfile[]>(path.join(getProjectDir(projectId), 'CHARACTER_BIBLE.json'), []);
}

export function saveCharacterBible(chars: CharacterProfile[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'CHARACTER_BIBLE.json'), chars);
}

export function getPronunciations(projectId = DEFAULT_PROJECT_ID): PronunciationEntry[] {
  return readJsonSafe<PronunciationEntry[]>(path.join(getProjectDir(projectId), 'PRONUNCIATION_DICTIONARY.json'), []);
}

export function savePronunciations(entries: PronunciationEntry[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'PRONUNCIATION_DICTIONARY.json'), entries);
}

export function getModelConfig(projectId = DEFAULT_PROJECT_ID): ModelConfiguration {
  return readJsonSafe<ModelConfiguration>(path.join(getProjectDir(projectId), 'MODEL_CONFIGURATION.json'), {
    textModel: 'gemini-4-hydrogen',
    ttsModel: 'gemini-3.8-flash-tts',
    ttsFallbackModel: 'gemini-3.8-flash-lite-tts',
    transcriptionModel: 'gemini-3.5-transcribe',
    availableModels: [],
    quotaStatus: 'UNKNOWN',
    lastError: null,
    lastCheckedAt: new Date().toISOString(),
  });
}

export function saveModelConfig(cfg: ModelConfiguration, projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'MODEL_CONFIGURATION.json'), cfg);
}

export function getProcessingHistory(projectId = DEFAULT_PROJECT_ID): ProcessingHistoryEntry[] {
  return readJsonSafe<ProcessingHistoryEntry[]>(path.join(getProjectDir(projectId), 'PROCESSING_HISTORY.json'), []);
}

export function appendHistory(
  entry: Omit<ProcessingHistoryEntry, 'id' | 'timestamp'>,
  projectId = DEFAULT_PROJECT_ID
): void {
  const list = getProcessingHistory(projectId);
  list.unshift({
    ...entry,
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  });
  writeJsonAtomic(path.join(getProjectDir(projectId), 'PROCESSING_HISTORY.json'), list.slice(0, 300));
}

export function getChapterText(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): {
  chapterNumber: number;
  title: string;
  checksum: string;
  rawText: string;
  paragraphs: ParagraphRecord[];
} | null {
  const p = path.join(getChapterDir(chapterNumber, projectId), 'text.json');
  return readJsonSafe(p, null);
}

export function getChapterAnalysis(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): ChapterAnalysis | null {
  return readJsonSafe<ChapterAnalysis | null>(path.join(getChapterDir(chapterNumber, projectId), 'analysis.json'), null);
}

export function saveChapterAnalysis(chapterNumber: number, analysis: ChapterAnalysis, projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getChapterDir(chapterNumber, projectId), 'analysis.json'), analysis);
}

export function getChapterScript(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): NarrationSegment[] {
  return readJsonSafe<NarrationSegment[]>(path.join(getChapterDir(chapterNumber, projectId), 'script.json'), []);
}

export function saveChapterScript(chapterNumber: number, segments: NarrationSegment[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getChapterDir(chapterNumber, projectId), 'script.json'), segments);
}

export function getChapterSoundCues(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): SoundDesignCue[] {
  return readJsonSafe<SoundDesignCue[]>(path.join(getChapterDir(chapterNumber, projectId), 'sound_cues.json'), []);
}

export function saveChapterSoundCues(chapterNumber: number, cues: SoundDesignCue[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getChapterDir(chapterNumber, projectId), 'sound_cues.json'), cues);
}

export function getChapterQAReport(chapterNumber: number, projectId = DEFAULT_PROJECT_ID): QAReport | null {
  return readJsonSafe<QAReport | null>(path.join(getChapterDir(chapterNumber, projectId), 'qa_report.json'), null);
}

export function saveChapterQAReport(chapterNumber: number, report: QAReport, projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getChapterDir(chapterNumber, projectId), 'qa_report.json'), report);
}

export function getVoiceTests(projectId = DEFAULT_PROJECT_ID): VoiceTestSample[] {
  return readJsonSafe<VoiceTestSample[]>(path.join(getProjectDir(projectId), 'VOICE_TESTS.json'), []);
}

export function saveVoiceTests(tests: VoiceTestSample[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'VOICE_TESTS.json'), tests);
}

export function getAudioInventory(projectId = DEFAULT_PROJECT_ID): AudioInventoryItem[] {
  return readJsonSafe<AudioInventoryItem[]>(path.join(getProjectDir(projectId), 'AUDIO_INVENTORY.json'), []);
}

export function saveAudioInventory(items: AudioInventoryItem[], projectId = DEFAULT_PROJECT_ID): void {
  writeJsonAtomic(path.join(getProjectDir(projectId), 'AUDIO_INVENTORY.json'), items);
}

export function getMusicLicenses(projectId = DEFAULT_PROJECT_ID): unknown[] {
  return readJsonSafe<unknown[]>(path.join(getProjectDir(projectId), 'MUSIC_LICENSES.json'), []);
}

export function recalculateStorageAndMetrics(projectId = DEFAULT_PROJECT_ID): ProjectState {
  const dir = getProjectDir(projectId);
  let totalBytes = 0;

  function walk(curr: string) {
    if (!fs.existsSync(curr)) return;
    for (const entry of fs.readdirSync(curr, { withFileTypes: true })) {
      const full = path.join(curr, entry.name);
      if (entry.isDirectory()) walk(full);
      else totalBytes += fs.statSync(full).size;
    }
  }
  walk(dir);

  const chapters = getChapterInventory(projectId);
  let totalDuration = 0;
  let failedSegments = 0;
  let pendingTasks = 0;

  for (const ch of chapters) {
    const chDir = getChapterDir(ch.chapterNumber, projectId);
    const masterWav = path.join(chDir, 'master', `chapter_${String(ch.chapterNumber).padStart(2, '0')}_master.wav`);
    const listeningMp3 = path.join(chDir, 'master', `chapter_${String(ch.chapterNumber).padStart(2, '0')}_listening.mp3`);
    ch.hasMasterWav = fs.existsSync(masterWav) && fs.statSync(masterWav).size > 44;
    ch.hasListeningMp3 = fs.existsSync(listeningMp3) && fs.statSync(listeningMp3).size > 128;

    const script = getChapterScript(ch.chapterNumber, projectId);
    if (script.length > 0) {
      let segDone = 0;
      let segFail = 0;
      let segReview = 0;
      let segDur = 0;
      for (const s of script) {
        const segFile = s.audioFile ? path.join(chDir, 'segments', s.audioFile) : '';
        const exists = Boolean(s.audioFile && fs.existsSync(segFile) && fs.statSync(segFile).size > 44);
        if (s.status === 'GENERATED' && !exists) {
          s.status = 'PENDING';
          s.audioFile = null;
        }
        if (s.status === 'GENERATED' && exists) segDone++;
        else if (s.status === 'FAILED') segFail++;
        else pendingTasks++;
        if (s.needsReview) segReview++;
        segDur += s.durationSec || 0;
      }
      ch.segmentCount = script.length;
      ch.completedSegments = segDone;
      ch.failedSegments = segFail;
      ch.needsReviewCount = segReview;
      if (ch.durationSec <= 0) ch.durationSec = Number(segDur.toFixed(2));
    }

    totalDuration += ch.durationSec || 0;
    failedSegments += ch.failedSegments;
    if (ch.status === 'INGESTED' || ch.status === 'ANALYZED' || ch.status === 'VOICE_MAPPED') {
      pendingTasks++;
    }
  }

  saveChapterInventory(chapters, projectId);

  const state = getProjectState(projectId);
  state.totalAudioDurationSec = Number(totalDuration.toFixed(2));
  state.totalStorageBytes = totalBytes;
  state.failedSegmentsCount = failedSegments;
  state.pendingTasksCount = pendingTasks;
  saveProjectState(state, projectId);
  return state;
}

export function createChapterChecksum(text: string): string {
  return computeDeterministicChecksum(text);
}
