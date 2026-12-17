import { classifyGeminiError } from './geminiClient';
import {
  appendHistory,
  getChapterAnalysis,
  getChapterInventory,
  getChapterScript,
  getChapterSoundCues,
  getChapterText,
  getCharacterBible,
  getProjectState,
  getPronunciations,
  recalculateStorageAndMetrics,
  saveProjectState,
} from './projectStore';
import { analyzeChapterWithGemini, generateNarrationScriptWithGemini } from './literaryEngine';
import { generateChapterSegmentsAudio } from './ttsService';
import { buildDefaultSoundCuesForChapter, mixAndMasterChapter } from './audioEngine';
import { runChapterQA } from './qaService';

export type BatchMode = 'prep_only' | 'full_pipeline';

export interface BatchProductionStatus {
  running: boolean;
  stopRequested: boolean;
  mode: BatchMode;
  targetChapters: number[];
  completedChapters: number[];
  currentChapterNumber: number | null;
  lastError: string | null;
  startedAt: string | null;
}

const batchStatus: BatchProductionStatus = {
  running: false,
  stopRequested: false,
  mode: 'prep_only',
  targetChapters: [],
  completedChapters: [],
  currentChapterNumber: null,
  lastError: null,
  startedAt: null,
};

export function getBatchStatus(): BatchProductionStatus {
  return { ...batchStatus };
}

export function stopBatchProduction(): BatchProductionStatus {
  if (batchStatus.running) {
    batchStatus.stopRequested = true;
    const state = getProjectState();
    state.currentTask = 'Pause requested — finishing current checkpoint safely…';
    saveProjectState(state);
  }
  return getBatchStatus();
}

export function startBatchProduction(params: {
  chapters?: number[];
  mode?: BatchMode;
}): BatchProductionStatus {
  if (batchStatus.running) {
    return getBatchStatus();
  }

  const inventory = getChapterInventory().filter((c) => c.sourceFormat !== 'MISSING' && c.paragraphCount > 0);
  const requested = params.chapters && params.chapters.length > 0
    ? params.chapters.filter((num) => inventory.some((c) => c.chapterNumber === num))
    : inventory.map((c) => c.chapterNumber);

  if (requested.length === 0) {
    throw new Error('No ingested chapters available for batch production.');
  }

  batchStatus.running = true;
  batchStatus.stopRequested = false;
  batchStatus.mode = params.mode || 'prep_only';
  batchStatus.targetChapters = [...requested];
  batchStatus.completedChapters = [];
  batchStatus.currentChapterNumber = requested[0];
  batchStatus.lastError = null;
  batchStatus.startedAt = new Date().toISOString();

  const state = getProjectState();
  state.isAutonomousRunning = true;
  state.quotaRecoveryMessage = null;
  state.currentTask = `Autonomous batch (${batchStatus.mode === 'prep_only' ? 'Analysis & Scripts' : 'Full Audio Pipeline'}) queued for ${requested.length} sections`;
  saveProjectState(state);

  appendHistory({
    phase: 'AUTONOMOUS BATCH',
    chapterNumber: null,
    segmentId: null,
    level: 'INFO',
    message: `Started autonomous batch (${batchStatus.mode}) across ${requested.length} chapters/sections.`,
  });

  // Execute asynchronously in background while updating persistent manifests after each chapter
  void runBatchLoop();

  return getBatchStatus();
}

async function runBatchLoop(): Promise<void> {
  try {
    for (const chNum of batchStatus.targetChapters) {
      if (batchStatus.stopRequested) {
        appendHistory({
          phase: 'AUTONOMOUS BATCH',
          chapterNumber: chNum,
          segmentId: null,
          level: 'WARN',
          message: `Autonomous batch paused cleanly by operator before Chapter ${chNum}.`,
        });
        break;
      }

      batchStatus.currentChapterNumber = chNum;
      const textDoc = getChapterText(chNum);
      if (!textDoc || textDoc.paragraphs.length === 0) continue;

      const state = getProjectState();
      state.currentTask = `Batch processing Chapter ${chNum} (${textDoc.title})…`;
      saveProjectState(state);

      let analysis = getChapterAnalysis(chNum);
      if (!analysis) {
        analysis = await analyzeChapterWithGemini(chNum, textDoc.title, textDoc.paragraphs);
      }
      if (batchStatus.stopRequested) break;

      let script = getChapterScript(chNum);
      if (script.length === 0) {
        script = await generateNarrationScriptWithGemini(
          chNum,
          textDoc.paragraphs,
          analysis,
          getCharacterBible(),
          getPronunciations()
        );
      }
      if (getChapterSoundCues(chNum).length === 0) {
        buildDefaultSoundCuesForChapter(chNum);
      }

      if (batchStatus.mode === 'full_pipeline') {
        if (batchStatus.stopRequested) break;
        const audioRes = await generateChapterSegmentsAudio(chNum);
        if (audioRes.stoppedByQuota) {
          batchStatus.lastError = audioRes.message;
          break;
        }
        if (batchStatus.stopRequested) break;
        await mixAndMasterChapter(chNum, { enableSoundDesign: true });
        await runChapterQA(chNum, { runTranscriptionCheck: true });
      }

      batchStatus.completedChapters.push(chNum);
    }
  } catch (err) {
    const classified = classifyGeminiError(err);
    batchStatus.lastError = classified.message;
    appendHistory({
      phase: 'AUTONOMOUS BATCH',
      chapterNumber: batchStatus.currentChapterNumber,
      segmentId: null,
      level: 'ERROR',
      message: `Batch paused at Chapter ${batchStatus.currentChapterNumber}: ${classified.message}`,
    });
  } finally {
    batchStatus.running = false;
    batchStatus.stopRequested = false;
    batchStatus.currentChapterNumber = null;

    const finalState = recalculateStorageAndMetrics();
    finalState.isAutonomousRunning = false;
    if (!finalState.quotaRecoveryMessage) {
      finalState.currentTask = `Batch finished (${batchStatus.completedChapters.length}/${batchStatus.targetChapters.length} chapters processed)`;
    }
    saveProjectState(finalState);
  }
}
