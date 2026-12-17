import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { audioAi, classifyGeminiError, withRetry } from './geminiClient';
import {
  appendHistory,
  getAudioInventory,
  getChapterDir,
  getChapterInventory,
  getChapterScript,
  getCharacterBible,
  getModelConfig,
  getProjectDir,
  getProjectState,
  getPronunciations,
  getVoiceTests,
  recalculateStorageAndMetrics,
  saveAudioInventory,
  saveChapterInventory,
  saveChapterScript,
  saveModelConfig,
  saveProjectState,
  saveVoiceTests,
} from './projectStore';
import type { CharacterProfile, NarrationSegment, PronunciationEntry, VoiceTestSample } from '../../src/shared/types';

const execFileAsync = promisify(execFile);

export async function probeAudioDurationSec(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const dur = Number.parseFloat(stdout.trim());
    return Number.isFinite(dur) ? Number(dur.toFixed(2)) : 0;
  } catch {
    return 0;
  }
}

export function buildSpeechStyleDirection(
  segment: NarrationSegment,
  character: CharacterProfile,
  pronunciations: PronunciationEntry[]
): string {
  const matchedPron = pronunciations
    .filter((p) => segment.originalText.includes(p.term))
    .map((p) => `${p.term} (${p.phoneticGuide})`)
    .slice(0, 4);

  const parts = [
    `Speak natural, educated Ethiopian Amharic.`,
    `Role: ${character.isNarrator ? 'Literary Narrator' : character.canonicalName} (${character.gender}).`,
    `Register & tone: ${character.pitch}, ${character.vocalTexture}.`,
    `Emotion: ${segment.emotion} (${segment.emotionalIntensity} intensity).`,
    `Delivery & pace: ${segment.vocalDelivery}, ${segment.pace} pacing.`,
  ];

  if (matchedPron.length > 0) {
    parts.push(`Pronunciation guidance: ${matchedPron.join('; ')}.`);
  }

  return parts.join(' ');
}

export async function synthesizeAmharicSpeechToWav(params: {
  text: string;
  voiceId: string;
  styleInstruction: string;
  model: string;
  outputPath: string;
}): Promise<{ durationSec: number; sizeBytes: number }> {
  const interaction = await withRetry(
    () =>
      audioAi.interactions.create({
        model: params.model,
        input: [
          {
            type: 'text',
            text: params.text,
            annotations: [
              {
                type: 'speech_metadata',
                style: params.styleInstruction,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'am-ET',
              voice: params.voiceId,
            },
          ],
        },
        store: false,
      }),
    {
      maxRetries: 2,
      baseDelayMs: 1500,
    }
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error(`Model ${params.model} returned empty audio output.`);
  }

  const wavBuffer = Buffer.from(audio.data, 'base64');
  if (wavBuffer.length <= 44) {
    throw new Error(`Generated WAV buffer is invalid or too small (${wavBuffer.length} bytes).`);
  }

  fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });
  fs.writeFileSync(params.outputPath, wavBuffer);

  const durationSec = await probeAudioDurationSec(params.outputPath);
  if (durationSec <= 0.05) {
    throw new Error(`Generated audio file ${path.basename(params.outputPath)} has invalid duration (${durationSec}s).`);
  }

  return { durationSec, sizeBytes: wavBuffer.length };
}

export async function generateChapterSegmentsAudio(
  chapterNumber: number,
  options: { onlySegmentId?: string; maxSegmentsPerRun?: number } = {}
): Promise<{
  completedCount: number;
  failedCount: number;
  stoppedByQuota: boolean;
  message: string;
}> {
  const script = getChapterScript(chapterNumber);
  if (script.length === 0) {
    throw new Error(`Chapter ${chapterNumber} has no narration script yet. Generate the narration script first.`);
  }

  const characters = getCharacterBible();
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const pronunciations = getPronunciations();
  const models = getModelConfig();
  const state = getProjectState();
  const chDir = getChapterDir(chapterNumber);
  const segDir = path.join(chDir, 'segments');
  fs.mkdirSync(segDir, { recursive: true });

  const inventory = getChapterInventory();
  const chItem = inventory.find((c) => c.chapterNumber === chapterNumber);
  if (chItem) {
    chItem.status = 'AUDIO_GENERATING';
    chItem.lastUpdated = new Date().toISOString();
    saveChapterInventory(inventory);
  }

  // Save checkpoint before quota-sensitive TTS loop
  state.currentPhase = 'PHASE 7: Audio Generation';
  state.currentTask = `Generating Gemini TTS audio for Chapter ${chapterNumber}`;
  state.isAutonomousRunning = true;
  state.quotaRecoveryMessage = null;
  saveProjectState(state);

  let completedThisRun = 0;
  let failedThisRun = 0;
  let stoppedByQuota = false;
  let message = 'Audio generation completed for queued segments.';
  const audioInv = getAudioInventory();

  for (const segment of script) {
    if (options.onlySegmentId && segment.segmentId !== options.onlySegmentId) continue;

    // Idempotent check: skip segments already generated with valid WAV on disk unless explicitly regenerating single segment
    const fileName = `${segment.segmentId}.wav`;
    const filePath = path.join(segDir, fileName);
    if (!options.onlySegmentId && segment.status === 'GENERATED' && fs.existsSync(filePath) && fs.statSync(filePath).size > 44) {
      continue;
    }

    if (options.maxSegmentsPerRun && completedThisRun >= options.maxSegmentsPerRun) {
      message = `Completed batch of ${completedThisRun} segments cleanly. Remaining segments saved at checkpoint.`;
      break;
    }

    const character = charMap.get(segment.speakerId) || charMap.get('NARRATOR') || characters[0];
    const style = buildSpeechStyleDirection(segment, character, pronunciations);

    try {
      const result = await synthesizeAmharicSpeechToWav({
        text: segment.originalText,
        voiceId: character.voiceId,
        styleInstruction: style,
        model: models.ttsModel,
        outputPath: filePath,
      });

      segment.status = 'GENERATED';
      segment.audioFile = fileName;
      segment.durationSec = result.durationSec;
      segment.lastError = null;
      completedThisRun++;

      // Save immediately after every successful segment
      saveChapterScript(chapterNumber, script);

      const existingInvIdx = audioInv.findIndex((a) => a.segmentId === segment.segmentId && a.type === 'SEGMENT_WAV');
      const invRecord = {
        id: `aud_${segment.segmentId}`,
        chapterNumber,
        segmentId: segment.segmentId,
        type: 'SEGMENT_WAV' as const,
        fileName,
        sizeBytes: result.sizeBytes,
        durationSec: result.durationSec,
        sampleRate: 24000,
        truePeakDbtp: null,
        createdAt: new Date().toISOString(),
      };
      if (existingInvIdx >= 0) audioInv[existingInvIdx] = invRecord;
      else audioInv.push(invRecord);
      saveAudioInventory(audioInv);

      state.lastCompletedSegmentId = segment.segmentId;
      state.currentTask = `Generated ${segment.segmentId} (${character.canonicalName})`;
      saveProjectState(state);

      models.quotaStatus = 'AVAILABLE';
      models.lastError = null;
      saveModelConfig(models);
    } catch (err) {
      const classified = classifyGeminiError(err);
      segment.retryCount += 1;
      segment.lastError = classified.message;
      segment.status = classified.isQuotaExhausted ? 'PENDING' : 'FAILED';
      failedThisRun++;
      saveChapterScript(chapterNumber, script);

      appendHistory({
        phase: 'PHASE 7: Audio Generation',
        chapterNumber,
        segmentId: segment.segmentId,
        level: 'ERROR',
        message: `TTS failed for ${segment.segmentId}: ${classified.message}`,
      });

      if (classified.isQuotaExhausted || classified.isAuthOrKeyError) {
        stoppedByQuota = true;
        models.quotaStatus = classified.isQuotaExhausted ? 'EXHAUSTED' : 'UNKNOWN';
        models.lastError = classified.message;
        models.lastCheckedAt = new Date().toISOString();
        saveModelConfig(models);

        state.isAutonomousRunning = false;
        state.quotaRecoveryMessage = classified.isQuotaExhausted
          ? `Quota exhausted at segment ${segment.segmentId}. Completed segments are preserved. Export your project ZIP and resume on another authorized account or after quota reset.`
          : `Gemini API key/permission error: ${classified.message}. Check Settings > Secrets.`;
        saveProjectState(state);
        message = state.quotaRecoveryMessage;
        break;
      }
    }
  }

  // Finalize chapter status based on actual disk files
  const allDone = script.every((s) => s.status === 'GENERATED' && s.audioFile && fs.existsSync(path.join(segDir, s.audioFile)));
  if (chItem) {
    chItem.status = allDone ? 'AUDIO_GENERATED' : stoppedByQuota ? 'SCRIPT_READY' : 'AUDIO_GENERATING';
    chItem.lastUpdated = new Date().toISOString();
    saveChapterInventory(inventory);
  }

  const finalState = recalculateStorageAndMetrics();
  finalState.isAutonomousRunning = false;
  if (!stoppedByQuota) {
    finalState.currentTask = allDone
      ? `Chapter ${chapterNumber} audio generated (${script.length} segments)`
      : message;
  }
  saveProjectState(finalState);

  appendHistory({
    phase: 'PHASE 7: Audio Generation',
    chapterNumber,
    segmentId: null,
    level: stoppedByQuota ? 'WARN' : 'SUCCESS',
    message: `Chapter ${chapterNumber} TTS run finished: ${completedThisRun} generated, ${failedThisRun} failed${stoppedByQuota ? ' (paused safely at checkpoint)' : ''}.`,
  });

  return {
    completedCount: completedThisRun,
    failedCount: failedThisRun,
    stoppedByQuota,
    message,
  };
}

export const PILOT_VOICE_TEST_PASSAGES = [
  {
    id: 'vt_narrator_desc',
    label: 'Narrator Description',
    category: 'Descriptive Literary Narration',
    speakerId: 'NARRATOR',
    defaultVoice: 'Charon',
    text: 'ከአዲስ አበባ ተነስቶ እስከ ኤርትራ ድንበር የሚዘረጋውና በኢትዮጵያ ደጋማ አካባቢዎች ላይ እንደተተወ ጠባሳ የሚታየው የሰባት መቶ ኪሎ ሜትር መንገድ ላይ፣ ቴዎድሮስ መንገዱን ያቆራርጠው ጀመር።',
    styleInstruction: 'Mature Ethiopian Amharic literary narrator, medium-low warm resonant voice, measured cinematic pace.',
  },
  {
    id: 'vt_theodros',
    label: 'Theodros Dialogue',
    category: 'Character 001 (ቴዎድሮስ አስፋው)',
    speakerId: 'CHAR_001',
    defaultVoice: 'Fenrir',
    text: '“መምጣት አልነበረብሽም።” አለ ቴዎድሮስ።',
    styleInstruction: 'Mature intellectual Ethiopian male, medium-low reserved tone, controlled restraint.',
  },
  {
    id: 'vt_selam',
    label: 'Selam Dialogue',
    category: 'Character 002 (ሰላም ታደሰ)',
    speakerId: 'CHAR_002',
    defaultVoice: 'Kore',
    text: '“የሳባ ሥነ-አኃዝ ውቅር የማንም ሳይሆን የእኔም ነው። በዚያ ምድርቤት ውስጥ ፓረንት ሲስተም ካለ፣ ሄጄ ማየት አለብኝ።”',
    styleInstruction: 'Mature Ethiopian female, age 38, clear confident articulation, firm analytical delivery.',
  },
  {
    id: 'vt_emotional',
    label: 'Emotional Dialogue',
    category: 'Nostalgia & Grief',
    speakerId: 'CHAR_001',
    defaultVoice: 'Fenrir',
    text: '“አባቴ እዚህ አምጥቶኝ ነበር። በ1984 ዓ.ም.። ' + "'ባሕር የሌለው ሀገር፣ ትንፋሽ የሌለው ሀገር ነው'" + ' ብሎኝ ነበር።”',
    styleInstruction: 'Deep quiet emotion, slightly rougher nostalgic timbre, unhurried reflection.',
  },
  {
    id: 'vt_reflective',
    label: 'Reflective Narration',
    category: 'Internal Atmosphere',
    speakerId: 'NARRATOR',
    defaultVoice: 'Charon',
    text: 'በነበራቸው የሥራ ግንኙነት ወራት፣ የቴዎድሮስ ዝምታ ባዶነት ሳይሆን ቋት መሆኑን ተረድታለች።',
    styleInstruction: 'Soft, intimate literary reflection, gentle pauses, warm Ethiopian Amharic articulation.',
  },
  {
    id: 'vt_suspense',
    label: 'Suspenseful Narration',
    category: 'Coastal Vault Tension',
    speakerId: 'NARRATOR',
    defaultVoice: 'Charon',
    text: 'ወደ ቁልፉ ቀዳዳ አስገባው። ተሽከረከረ። ሕንፃው ለሠላሳ ዓመታት አምቆ የያዘውን ትንፋሽ እንደሚያወጣ ሁሉ፣ በሩ ስስ በሆነ የትንፋሽ ድምፅ ተከፈተ።',
    styleInstruction: 'Tense, hushed suspenseful narration with deliberate dramatic pauses.',
  },
  {
    id: 'vt_computer',
    label: 'Mysterious Computer Message',
    category: 'Server Terminal Voice',
    speakerId: 'CHAR_SYSTEM',
    defaultVoice: 'Zephyr',
    text: '“በደህና ተመለስክ፣ የሰለሞን ዘር። ስጠብቅህ ነበር።”',
    styleInstruction: 'Calm, eerie, precise synthetic voice with solemn unhurried cadence.',
  },
];

export async function generateSingleVoiceAudition(params: {
  passageId: string;
  voiceId: string;
  model?: string;
  customText?: string;
}): Promise<VoiceTestSample> {
  const models = getModelConfig();
  const model = params.model || models.ttsModel;
  const passage = PILOT_VOICE_TEST_PASSAGES.find((p) => p.id === params.passageId) || PILOT_VOICE_TEST_PASSAGES[0];
  const text = params.customText?.trim() || passage.text;
  const outDir = path.join(getProjectDir(), 'voice_tests');
  fs.mkdirSync(outDir, { recursive: true });
  const fileName = `${passage.id}_${params.voiceId}_${model.replace(/[^a-zA-Z0-9_-]/g, '_')}.wav`;
  const filePath = path.join(outDir, fileName);

  try {
    const res = await synthesizeAmharicSpeechToWav({
      text,
      voiceId: params.voiceId,
      styleInstruction: passage.styleInstruction,
      model,
      outputPath: filePath,
    });

    const sample: VoiceTestSample = {
      id: `${passage.id}_${params.voiceId}_${Date.now()}`,
      label: passage.label,
      category: passage.category,
      speakerId: passage.speakerId,
      voiceId: params.voiceId,
      model,
      text,
      styleInstruction: passage.styleInstruction,
      audioUrl: `/api/audio/voice-test/${encodeURIComponent(fileName)}`,
      durationSec: res.durationSec,
      createdAt: new Date().toISOString(),
      status: 'READY',
    };

    const existing = getVoiceTests();
    const filtered = existing.filter((v) => !(v.label === sample.label && v.voiceId === sample.voiceId && v.model === sample.model));
    filtered.unshift(sample);
    saveVoiceTests(filtered.slice(0, 40));

    return sample;
  } catch (err) {
    const classified = classifyGeminiError(err);
    const errSample: VoiceTestSample = {
      id: `${passage.id}_${params.voiceId}_${Date.now()}`,
      label: passage.label,
      category: passage.category,
      speakerId: passage.speakerId,
      voiceId: params.voiceId,
      model,
      text,
      styleInstruction: passage.styleInstruction,
      audioUrl: null,
      durationSec: 0,
      createdAt: new Date().toISOString(),
      status: 'ERROR',
      error: classified.message,
    };
    throw Object.assign(new Error(classified.message), { sample: errSample, classified });
  }
}
