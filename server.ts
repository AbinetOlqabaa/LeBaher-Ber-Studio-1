import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_PROJECT_ID,
  appendHistory,
  ensureProjectInitialized,
  getAudioInventory,
  getChapterAnalysis,
  getChapterDir,
  getChapterInventory,
  getChapterQAReport,
  getChapterScript,
  getChapterSoundCues,
  getChapterText,
  getCharacterBible,
  getModelConfig,
  getMusicLicenses,
  getProcessingHistory,
  getProjectDir,
  getProjectState,
  getPronunciations,
  getVoiceTests,
  recalculateStorageAndMetrics,
  saveChapterInventory,
  saveChapterScript,
  saveChapterSoundCues,
  saveCharacterBible,
  saveModelConfig,
  saveProjectState,
  savePronunciations,
  syncWorkspaceManuscriptsFolder,
  writeJsonAtomic,
} from './server/services/projectStore';
import { extractManuscriptUpload, saveOriginalUploadFile } from './server/services/ingestion';
import { SUPPORTED_TTS_VOICES, classifyGeminiError, probeModelCapabilities } from './server/services/geminiClient';
import { analyzeChapterWithGemini, generateNarrationScriptWithGemini } from './server/services/literaryEngine';
import {
  PILOT_VOICE_TEST_PASSAGES,
  generateChapterSegmentsAudio,
  generateSingleVoiceAudition,
} from './server/services/ttsService';
import {
  buildDefaultSoundCuesForChapter,
  ensureProceduralAmbienceBed,
  mixAndMasterChapter,
} from './server/services/audioEngine';
import { runChapterQA } from './server/services/qaService';
import { exportProjectZipBuffer, importProjectZipBuffer } from './server/services/backupService';
import {
  getBatchStatus,
  startBatchProduction,
  stopBatchProduction,
  type BatchMode,
} from './server/services/batchService';
import type { CharacterProfile, LanguageMode, PronunciationEntry, StudioBundle } from './src/shared/types';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

function buildStudioBundle(): StudioBundle {
  const project = recalculateStorageAndMetrics();
  return {
    project,
    models: getModelConfig(),
    chapters: getChapterInventory(),
    characters: getCharacterBible(),
    pronunciations: getPronunciations(),
    history: getProcessingHistory(),
    audioInventory: getAudioInventory(),
    voiceTests: getVoiceTests(),
  };
}

async function startServer() {
  await ensureProjectInitialized(DEFAULT_PROJECT_ID);

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, projectId: DEFAULT_PROJECT_ID, time: new Date().toISOString() });
  });

  app.get('/api/studio', (_req, res) => {
    res.json(buildStudioBundle());
  });

  app.get('/api/music-licenses', (_req, res) => {
    res.json(getMusicLicenses());
  });

  app.post('/api/models/probe', async (_req, res) => {
    try {
      const current = getModelConfig();
      const probed = await probeModelCapabilities(current);
      saveModelConfig(probed);
      res.json(probed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.put('/api/settings', (req, res) => {
    const body = req.body as {
      languageMode?: LanguageMode;
      textModel?: string;
      ttsModel?: string;
      ttsFallbackModel?: string;
      transcriptionModel?: string;
    };
    const state = getProjectState();
    const models = getModelConfig();

    if (body.languageMode && ['en', 'am', 'bilingual'].includes(body.languageMode)) {
      state.languageMode = body.languageMode;
    }
    if (body.textModel) models.textModel = body.textModel;
    if (body.ttsModel) models.ttsModel = body.ttsModel;
    if (body.ttsFallbackModel) models.ttsFallbackModel = body.ttsFallbackModel;
    if (body.transcriptionModel) models.transcriptionModel = body.transcriptionModel;

    saveProjectState(state);
    saveModelConfig(models);
    res.json({ project: state, models });
  });

  app.post('/api/checkpoint/save', (_req, res) => {
    const state = recalculateStorageAndMetrics();
    appendHistory({
      phase: state.currentPhase,
      chapterNumber: null,
      segmentId: state.lastCompletedSegmentId,
      level: 'INFO',
      message: 'Manual checkpoint saved to persistent workspace manifests.',
    });
    res.json({ ok: true, state });
  });

  // Manuscript upload (PDF, DOCX, TXT, ZIP)
  app.post('/api/manuscripts/upload', upload.array('files', 65), async (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded.' });
      }
      const forcedRaw = req.body?.chapterNumber;
      const forcedChapter =
        forcedRaw !== undefined && forcedRaw !== '' ? Number.parseInt(String(forcedRaw), 10) : null;
      const inventory = getChapterInventory();
      const origDir = path.join(getProjectDir(), 'originals');
      const results: Array<{
        fileName: string;
        chapterNumber: number | null;
        status: 'INGESTED' | 'DUPLICATE' | 'UNASSIGNED' | 'ERROR';
        message: string;
      }> = [];

      for (const file of files) {
        const originalFileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const origSaved = saveOriginalUploadFile(origDir, originalFileName, file.buffer);
        const extractedDocs = await extractManuscriptUpload(originalFileName, file.buffer);

        for (const doc of extractedDocs) {
          if (doc.error) {
            results.push({
              fileName: doc.fileName,
              chapterNumber: null,
              status: 'ERROR',
              message: doc.error,
            });
            appendHistory({
              phase: 'PHASE 1: Manuscript Ingestion',
              chapterNumber: null,
              segmentId: null,
              level: 'ERROR',
              message: doc.error,
            });
            continue;
          }

          const targetNum =
            forcedChapter !== null && !Number.isNaN(forcedChapter) && files.length === 1 && extractedDocs.length === 1
              ? forcedChapter
              : doc.chapterNumber;

          if (targetNum === null || Number.isNaN(targetNum) || targetNum < 0 || targetNum > 61) {
            results.push({
              fileName: doc.fileName,
              chapterNumber: null,
              status: 'UNASSIGNED',
              message: `Extracted ${doc.paragraphs.length} paragraphs from "${doc.fileName}", but chapter number (00–61) could not be determined automatically. Upload with a specific chapter selected.`,
            });
            continue;
          }

          const duplicate = inventory.find((c) => c.checksum === doc.sha256 && c.chapterNumber === targetNum);
          if (duplicate) {
            results.push({
              fileName: doc.fileName,
              chapterNumber: targetNum,
              status: 'DUPLICATE',
              message: `Chapter ${targetNum} already has identical source checksum (${doc.sha256.slice(0, 10)}…).`,
            });
            continue;
          }

          const chDir = getChapterDir(targetNum);
          fs.mkdirSync(path.join(chDir, 'segments'), { recursive: true });
          fs.mkdirSync(path.join(chDir, 'master'), { recursive: true });

          const title = doc.title || (targetNum === 0 ? 'መቅድም — ነባሩ ባሕር' : `ምዕራፍ ${targetNum}`);
          writeJsonAtomic(path.join(chDir, 'text.json'), {
            chapterNumber: targetNum,
            title,
            checksum: doc.sha256,
            originalFileName: origSaved,
            rawText: doc.rawText,
            paragraphs: doc.paragraphs,
            ingestedAt: new Date().toISOString(),
          });

          const item = inventory.find((c) => c.chapterNumber === targetNum);
          if (item) {
            item.title = title;
            item.status = 'INGESTED';
            item.checksum = doc.sha256;
            item.sourceFormat = doc.sourceFormat;
            item.originalFileName = origSaved;
            item.paragraphCount = doc.paragraphs.length;
            item.wordCount = doc.wordCount;
            item.lastUpdated = new Date().toISOString();
          }

          appendHistory({
            phase: 'PHASE 1: Manuscript Ingestion',
            chapterNumber: targetNum,
            segmentId: null,
            level: 'SUCCESS',
            message: `Ingested Chapter ${targetNum} ("${title}") from ${doc.fileName} (${doc.paragraphs.length} paragraphs, ${doc.wordCount} words).`,
          });

          results.push({
            fileName: doc.fileName,
            chapterNumber: targetNum,
            status: 'INGESTED',
            message: `Ingested Chapter ${targetNum}: ${title} (${doc.paragraphs.length} paragraphs).`,
          });
        }
      }

      saveChapterInventory(inventory);
      const studio = buildStudioBundle();
      res.json({ results, studio });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Re-sync manuscripts/ folder on demand
  app.post('/api/manuscripts/sync-workspace', async (_req, res) => {
    try {
      const sync = await syncWorkspaceManuscriptsFolder(DEFAULT_PROJECT_ID);
      res.json({ sync, studio: buildStudioBundle() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Autonomous batch pipeline controls across full novel
  app.get('/api/production/batch/status', (_req, res) => {
    res.json(getBatchStatus());
  });

  app.post('/api/production/batch/start', (req, res) => {
    try {
      const body = (req.body || {}) as { chapters?: number[]; mode?: BatchMode };
      const status = startBatchProduction(body);
      res.json({ batch: status, studio: buildStudioBundle() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/production/batch/stop', (_req, res) => {
    const status = stopBatchProduction();
    res.json({ batch: status, studio: buildStudioBundle() });
  });

  app.get('/api/chapters/:chapterNumber', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const item = getChapterInventory().find((c) => c.chapterNumber === chNum);
    if (!item) return res.status(404).json({ error: `Chapter ${chNum} not found.` });

    res.json({
      chapter: item,
      text: getChapterText(chNum),
      analysis: getChapterAnalysis(chNum),
      script: getChapterScript(chNum),
      soundCues: getChapterSoundCues(chNum),
      qaReport: getChapterQAReport(chNum),
    });
  });

  app.post('/api/chapters/:chapterNumber/analyze', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const textDoc = getChapterText(chNum);
    if (!textDoc) {
      return res.status(400).json({ error: `Chapter ${chNum} has not been ingested yet.` });
    }
    try {
      const analysis = await analyzeChapterWithGemini(chNum, textDoc.title, textDoc.paragraphs);
      res.json({ analysis, studio: buildStudioBundle() });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.code || 500).json({
        error: classified.message,
        isQuotaExhausted: classified.isQuotaExhausted,
        studio: buildStudioBundle(),
      });
    }
  });

  app.post('/api/chapters/:chapterNumber/script', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const textDoc = getChapterText(chNum);
    if (!textDoc) {
      return res.status(400).json({ error: `Chapter ${chNum} has not been ingested yet.` });
    }
    try {
      const analysis = getChapterAnalysis(chNum);
      const characters = getCharacterBible();
      const pronunciations = getPronunciations();
      const script = await generateNarrationScriptWithGemini(
        chNum,
        textDoc.paragraphs,
        analysis,
        characters,
        pronunciations
      );
      res.json({ script, studio: buildStudioBundle() });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.code || 500).json({
        error: classified.message,
        isQuotaExhausted: classified.isQuotaExhausted,
        studio: buildStudioBundle(),
      });
    }
  });

  // Update segment direction/speaker (originalText cannot be edited silently)
  app.put('/api/chapters/:chapterNumber/script/:segmentId', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const { segmentId } = req.params;
    const script = getChapterScript(chNum);
    const seg = script.find((s) => s.segmentId === segmentId);
    if (!seg) return res.status(404).json({ error: 'Segment not found.' });

    const characters = getCharacterBible();
    const patch = req.body as Partial<typeof seg>;
    if (patch.speakerId) {
      const found = characters.find((c) => c.id === patch.speakerId);
      if (found) {
        seg.speakerId = found.id;
        seg.speakerName = found.canonicalName;
      }
    }
    if (patch.speechCategory) seg.speechCategory = patch.speechCategory;
    if (patch.emotion) seg.emotion = patch.emotion;
    if (patch.emotionalIntensity) seg.emotionalIntensity = patch.emotionalIntensity;
    if (patch.vocalDelivery !== undefined) seg.vocalDelivery = patch.vocalDelivery;
    if (patch.pace) seg.pace = patch.pace;
    if (patch.pauseBeforeMs !== undefined) seg.pauseBeforeMs = Math.max(0, Math.min(5000, patch.pauseBeforeMs));
    if (patch.pauseAfterMs !== undefined) seg.pauseAfterMs = Math.max(0, Math.min(5000, patch.pauseAfterMs));
    if (patch.backgroundAmbience) seg.backgroundAmbience = patch.backgroundAmbience;
    if (patch.soundEffectCue) seg.soundEffectCue = patch.soundEffectCue;
    if (patch.needsReview !== undefined) seg.needsReview = Boolean(patch.needsReview);
    if (patch.pronunciationNotes !== undefined) seg.pronunciationNotes = patch.pronunciationNotes;

    saveChapterScript(chNum, script);
    res.json({ segment: seg, studio: buildStudioBundle() });
  });

  app.post('/api/chapters/:chapterNumber/audio/generate', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const { onlySegmentId, maxSegmentsPerRun } = (req.body || {}) as {
      onlySegmentId?: string;
      maxSegmentsPerRun?: number;
    };
    try {
      const result = await generateChapterSegmentsAudio(chNum, { onlySegmentId, maxSegmentsPerRun });
      res.json({ result, script: getChapterScript(chNum), studio: buildStudioBundle() });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.code || 500).json({
        error: classified.message,
        isQuotaExhausted: classified.isQuotaExhausted,
        studio: buildStudioBundle(),
      });
    }
  });

  app.post('/api/chapters/:chapterNumber/sound-design/auto', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const cues = buildDefaultSoundCuesForChapter(chNum);
    res.json({ cues, studio: buildStudioBundle() });
  });

  app.put('/api/chapters/:chapterNumber/sound-design', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const { cues } = req.body as { cues: ReturnType<typeof getChapterSoundCues> };
    saveChapterSoundCues(chNum, cues || []);
    res.json({ cues: getChapterSoundCues(chNum), studio: buildStudioBundle() });
  });

  app.post('/api/chapters/:chapterNumber/mix', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const { enableSoundDesign, ambienceGainDb } = (req.body || {}) as {
      enableSoundDesign?: boolean;
      ambienceGainDb?: number;
    };
    try {
      const mixed = await mixAndMasterChapter(chNum, { enableSoundDesign, ambienceGainDb });
      res.json({ mixed, studio: buildStudioBundle() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/chapters/:chapterNumber/qa', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const { runTranscriptionCheck } = (req.body || {}) as { runTranscriptionCheck?: boolean };
    try {
      const report = await runChapterQA(chNum, { runTranscriptionCheck });
      res.json({ report, studio: buildStudioBundle() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Autonomous end-to-end production step runner for a chapter (resumes cleanly from current state)
  app.post('/api/chapters/:chapterNumber/pilot', async (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const textDoc = getChapterText(chNum);
    if (!textDoc) {
      return res.status(400).json({ error: `Chapter ${chNum} is not uploaded yet.` });
    }

    try {
      let analysis = getChapterAnalysis(chNum);
      if (!analysis) {
        analysis = await analyzeChapterWithGemini(chNum, textDoc.title, textDoc.paragraphs);
      }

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

      const audioRes = await generateChapterSegmentsAudio(chNum);
      if (audioRes.stoppedByQuota) {
        return res.status(429).json({
          error: audioRes.message,
          isQuotaExhausted: true,
          audioRes,
          studio: buildStudioBundle(),
        });
      }

      if (getChapterSoundCues(chNum).length === 0) {
        buildDefaultSoundCuesForChapter(chNum);
      }

      const mixed = await mixAndMasterChapter(chNum, { enableSoundDesign: true });
      const qaReport = await runChapterQA(chNum, { runTranscriptionCheck: true });

      res.json({
        ok: true,
        analysis,
        audioRes,
        mixed,
        qaReport,
        studio: buildStudioBundle(),
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.code || 500).json({
        error: classified.message,
        isQuotaExhausted: classified.isQuotaExhausted,
        studio: buildStudioBundle(),
      });
    }
  });

  // Character Bible CRUD
  app.post('/api/characters', (req, res) => {
    const chars = getCharacterBible();
    const payload = req.body as Partial<CharacterProfile>;
    if (!payload.canonicalName?.trim()) {
      return res.status(400).json({ error: 'canonicalName is required.' });
    }
    const nextNum = chars.filter((c) => !c.isNarrator).length + 1;
    const created: CharacterProfile = {
      id: `CHAR_${String(nextNum).padStart(3, '0')}`,
      characterCode: payload.characterCode || `CHARACTER ${String(nextNum).padStart(3, '0')}`,
      canonicalName: payload.canonicalName.trim(),
      alternativeSpellings: payload.alternativeSpellings || [],
      gender: payload.gender || 'Unspecified',
      age: payload.age || 'Not established',
      ageIsInference: payload.ageIsInference ?? true,
      personality: payload.personality || '',
      background: payload.background || '',
      relationships: payload.relationships || '',
      speechCharacteristics: payload.speechCharacteristics || 'Natural Amharic delivery',
      voiceId: payload.voiceId || 'Puck',
      pitch: payload.pitch || 'Medium',
      vocalTexture: payload.vocalTexture || 'Clear',
      speakingSpeed: payload.speakingSpeed || 1.0,
      accent: payload.accent || 'Standard Ethiopian Amharic',
      emotionalRange: payload.emotionalRange || 'Balanced',
      pronunciationNotes: payload.pronunciationNotes || '',
      consistencyRules: payload.consistencyRules || 'Maintain consistent voice across all chapters.',
      isNarrator: false,
      provisional: true,
      sourceChapters: payload.sourceChapters || [],
    };
    chars.push(created);
    saveCharacterBible(chars);
    res.json({ character: created, studio: buildStudioBundle() });
  });

  app.put('/api/characters/:id', (req, res) => {
    const chars = getCharacterBible();
    const idx = chars.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Character not found.' });
    chars[idx] = { ...chars[idx], ...req.body, id: chars[idx].id };
    saveCharacterBible(chars);
    res.json({ character: chars[idx], studio: buildStudioBundle() });
  });

  app.delete('/api/characters/:id', (req, res) => {
    const chars = getCharacterBible();
    const target = chars.find((c) => c.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Character not found.' });
    if (target.isNarrator) {
      return res.status(400).json({ error: 'Permanent Main Narrator cannot be deleted.' });
    }
    const updated = chars.filter((c) => c.id !== req.params.id);
    saveCharacterBible(updated);
    res.json({ ok: true, studio: buildStudioBundle() });
  });

  // Pronunciation Dictionary CRUD
  app.post('/api/pronunciations', (req, res) => {
    const list = getPronunciations();
    const body = req.body as Partial<PronunciationEntry>;
    if (!body.term?.trim() || !body.phoneticGuide?.trim()) {
      return res.status(400).json({ error: 'Both term and phoneticGuide are required.' });
    }
    const created: PronunciationEntry = {
      id: `pron_${Date.now()}`,
      term: body.term.trim(),
      category: body.category || 'LITERARY',
      phoneticGuide: body.phoneticGuide.trim(),
      notes: body.notes || '',
      uncertain: Boolean(body.uncertain),
      sourceChapters: body.sourceChapters || [5],
    };
    list.unshift(created);
    savePronunciations(list);
    res.json({ entry: created, studio: buildStudioBundle() });
  });

  app.put('/api/pronunciations/:id', (req, res) => {
    const list = getPronunciations();
    const idx = list.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Pronunciation entry not found.' });
    list[idx] = { ...list[idx], ...req.body, id: list[idx].id };
    savePronunciations(list);
    res.json({ entry: list[idx], studio: buildStudioBundle() });
  });

  app.delete('/api/pronunciations/:id', (req, res) => {
    const list = getPronunciations().filter((p) => p.id !== req.params.id);
    savePronunciations(list);
    res.json({ ok: true, studio: buildStudioBundle() });
  });

  // Voice Studio calibration
  app.get('/api/voice-studio/passages', (_req, res) => {
    res.json({ passages: PILOT_VOICE_TEST_PASSAGES, voices: SUPPORTED_TTS_VOICES });
  });

  app.post('/api/voice-studio/audition', async (req, res) => {
    const { passageId, voiceId, model, customText } = (req.body || {}) as {
      passageId: string;
      voiceId: string;
      model?: string;
      customText?: string;
    };
    try {
      const sample = await generateSingleVoiceAudition({ passageId, voiceId, model, customText });
      res.json({ sample, studio: buildStudioBundle() });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.code || 500).json({
        error: classified.message,
        isQuotaExhausted: classified.isQuotaExhausted,
      });
    }
  });

  // Audio streaming & downloads
  app.get('/api/audio/segment/:chapterNumber/:fileName', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const safeName = path.basename(req.params.fileName);
    const filePath = path.join(getChapterDir(chNum), 'segments', safeName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Audio segment not found.' });
    res.sendFile(filePath);
  });

  app.get('/api/audio/master/:chapterNumber/:format', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const fmt = req.params.format === 'mp3' ? 'listening.mp3' : 'master.wav';
    const prefix = `chapter_${String(chNum).padStart(2, '0')}`;
    const filePath = path.join(getChapterDir(chNum), 'master', `${prefix}_${fmt}`);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Mastered chapter audio not found.' });
    if (req.query.download === '1') {
      res.download(filePath, `${prefix}_${fmt}`);
    } else {
      res.sendFile(filePath);
    }
  });

  app.get('/api/audio/voice-test/:fileName', (req, res) => {
    const safeName = path.basename(req.params.fileName);
    const filePath = path.join(getProjectDir(), 'voice_tests', safeName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Voice audition file not found.' });
    res.sendFile(filePath);
  });

  app.get('/api/audio/ambience/:category', async (req, res) => {
    const category = req.params.category.replace(/[^a-z0-9_]/gi, '_');
    const outPath = path.join(getProjectDir(), 'ambience', `preview_${category}.wav`);
    try {
      if (!fs.existsSync(outPath)) {
        await ensureProceduralAmbienceBed(category, 8, outPath);
      }
      res.sendFile(outPath);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/chapters/:chapterNumber/report', (req, res) => {
    const chNum = Number.parseInt(req.params.chapterNumber, 10);
    const qaReport = getChapterQAReport(chNum);
    const chapter = getChapterInventory().find((c) => c.chapterNumber === chNum);
    if (!qaReport && !chapter) return res.status(404).json({ error: 'Chapter report not found.' });

    const reportBundle = {
      novel: 'ለባሕር በር',
      chapter,
      qaReport,
      generatedAt: new Date().toISOString(),
    };
    res.setHeader('Content-Disposition', `attachment; filename="chapter_${String(chNum).padStart(2, '0')}_qa_report.json"`);
    res.json(reportBundle);
  });

  // Complete audiobook mastered release archive (all mastered MP3/WAV + metadata)
  app.get('/api/book/audiobook-archive', (_req, res) => {
    try {
      const chapters = getChapterInventory().filter((c) => c.hasListeningMp3 || c.hasMasterWav);
      if (chapters.length === 0) {
        return res.status(404).json({ error: 'No mastered chapter audio files have been produced yet.' });
      }
      const zip = new AdmZip();
      for (const ch of chapters) {
        const prefix = `chapter_${String(ch.chapterNumber).padStart(2, '0')}`;
        const masterDir = path.join(getChapterDir(ch.chapterNumber), 'master');
        const mp3Path = path.join(masterDir, `${prefix}_listening.mp3`);
        const wavPath = path.join(masterDir, `${prefix}_master.wav`);
        const metaPath = path.join(masterDir, `${prefix}_metadata.json`);
        if (fs.existsSync(mp3Path)) zip.addLocalFile(mp3Path, 'mp3');
        if (fs.existsSync(wavPath)) zip.addLocalFile(wavPath, 'wav_master');
        if (fs.existsSync(metaPath)) zip.addLocalFile(metaPath, 'metadata');
      }
      zip.addFile(
        'BOOK_MANIFEST.json',
        Buffer.from(
          JSON.stringify(
            {
              title: 'ለባሕር በር',
              exportedAt: new Date().toISOString(),
              masteredChapters: chapters.map((c) => ({
                chapterNumber: c.chapterNumber,
                title: c.title,
                status: c.status,
                durationSec: c.durationSec,
              })),
            },
            null,
            2
          ),
          'utf8'
        )
      );
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="lebaher_ber_mastered_audiobook.zip"');
      res.send(zip.toBuffer());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Portable ZIP Export & Import
  app.get('/api/project/export', (_req, res) => {
    try {
      const { fileName, buffer } = exportProjectZipBuffer(DEFAULT_PROJECT_ID);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/project/import', upload.single('archive'), (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No ZIP archive uploaded.' });
      const summary = importProjectZipBuffer(req.file.buffer, DEFAULT_PROJECT_ID);
      res.json({ summary, studio: buildStudioBundle() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // Download Android Kotlin/Jetpack Compose client files
  app.get('/api/android/scaffold', (_req, res) => {
    const androidDir = path.resolve(process.cwd(), 'android');
    if (!fs.existsSync(androidDir)) {
      return res.status(404).json({ error: 'Android companion directory not found.' });
    }
    const zip = new AdmZip();
    function addAll(curr: string, rel: string) {
      for (const entry of fs.readdirSync(curr, { withFileTypes: true })) {
        const full = path.join(curr, entry.name);
        const target = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) addAll(full, target);
        else zip.addLocalFile(full, rel);
      }
    }
    addAll(androidDir, 'android');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="lebaher_ber_android_compose_client.zip"');
    res.send(zip.toBuffer());
  });

  // Mount Vite middleware in dev or serve dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`LeBaher Ber Audiobook Studio listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
