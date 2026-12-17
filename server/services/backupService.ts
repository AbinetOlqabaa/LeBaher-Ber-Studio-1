import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import {
  DEFAULT_PROJECT_ID,
  appendHistory,
  getChapterInventory,
  getModelConfig,
  getProjectDir,
  getProjectState,
  recalculateStorageAndMetrics,
  saveModelConfig,
  saveProjectState,
} from './projectStore';

const REQUIRED_MANIFEST_FILES = [
  'PROJECT_MANIFEST.json',
  'PROJECT_STATE.json',
  'CHAPTER_INVENTORY.json',
  'CHARACTER_BIBLE.json',
];

export function exportProjectZipBuffer(projectId = DEFAULT_PROJECT_ID): {
  fileName: string;
  buffer: Buffer;
  entryCount: number;
} {
  const dir = getProjectDir(projectId);
  if (!fs.existsSync(dir)) {
    throw new Error('Project workspace does not exist yet.');
  }

  const zip = new AdmZip();
  let entryCount = 0;

  function addDirRecursive(currentDir: string, zipRelPrefix: string) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = zipRelPrefix ? `${zipRelPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        addDirRecursive(fullPath, relPath);
      } else {
        zip.addLocalFile(fullPath, zipRelPrefix);
        entryCount++;
      }
    }
  }

  addDirRecursive(dir, '');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `lebaher_ber_checkpoint_${stamp}.zip`;

  appendHistory({
    phase: 'PHASE 12: Portable Export',
    chapterNumber: null,
    segmentId: null,
    level: 'SUCCESS',
    message: `Exported portable ZIP archive (${fileName}, ${entryCount} files including manuscripts, scripts, and audio).`,
  }, projectId);

  return {
    fileName,
    buffer: zip.toBuffer(),
    entryCount,
  };
}

export function importProjectZipBuffer(
  zipBuffer: Buffer,
  projectId = DEFAULT_PROJECT_ID
): {
  restoredFiles: number;
  uploadedChapters: number;
  verifiedChapters: number;
  pendingSegments: number;
  warnings: string[];
} {
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  const names = new Set(entries.map((e) => e.entryName.replace(/^\/+/, '')));

  for (const reqFile of REQUIRED_MANIFEST_FILES) {
    if (!names.has(reqFile)) {
      throw new Error(`Invalid project backup ZIP: missing required file "${reqFile}".`);
    }
  }

  const manifestEntry = zip.getEntry('PROJECT_MANIFEST.json');
  if (!manifestEntry) {
    throw new Error('Missing PROJECT_MANIFEST.json inside backup ZIP.');
  }
  const manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as {
    formatVersion?: string;
    totalChapters?: number;
  };
  if (!manifest.formatVersion) {
    throw new Error('Corrupted PROJECT_MANIFEST.json: missing formatVersion.');
  }

  const targetDir = getProjectDir(projectId);
  fs.mkdirSync(targetDir, { recursive: true });

  let restoredFiles = 0;
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const cleanRel = path.normalize(entry.entryName).replace(/^(\.\.(\/|\\|$))+/, '');
    if (cleanRel.includes('..')) continue;
    const dest = path.join(targetDir, cleanRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, entry.getData());
    restoredFiles++;
  }

  const warnings: string[] = [];
  const models = getModelConfig(projectId);
  if (!models.textModel || !models.ttsModel) {
    models.textModel = models.textModel || 'gemini-4-hydrogen';
    models.ttsModel = models.ttsModel || 'gemini-3.8-flash-tts';
    saveModelConfig(models, projectId);
    warnings.push('Model settings were missing and reset to defaults.');
  }

  const state = recalculateStorageAndMetrics(projectId);
  state.quotaRecoveryMessage = null;
  state.isAutonomousRunning = false;
  state.currentTask = 'Project restored from portable ZIP checkpoint. Ready to resume unfinished tasks.';
  saveProjectState(state, projectId);

  const chapters = getChapterInventory(projectId);
  const uploadedChapters = chapters.filter((c) => c.sourceFormat !== 'MISSING').length;
  const verifiedChapters = chapters.filter((c) => c.status === 'VERIFIED' || c.status === 'EXPORTED').length;

  appendHistory({
    phase: 'PHASE 12: Portable Import',
    chapterNumber: null,
    segmentId: null,
    level: 'SUCCESS',
    message: `Imported portable ZIP (${restoredFiles} files restored, ${uploadedChapters} chapters present, ${state.pendingTasksCount} pending tasks ready to resume).`,
  }, projectId);

  return {
    restoredFiles,
    uploadedChapters,
    verifiedChapters,
    pendingSegments: state.pendingTasksCount,
    warnings,
  };
}
