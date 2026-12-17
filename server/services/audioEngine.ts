import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  appendHistory,
  getAudioInventory,
  getChapterAnalysis,
  getChapterDir,
  getChapterInventory,
  getChapterScript,
  getChapterSoundCues,
  getProjectDir,
  recalculateStorageAndMetrics,
  saveAudioInventory,
  saveChapterInventory,
  saveChapterSoundCues,
  writeJsonAtomic,
} from './projectStore';
import { probeAudioDurationSec } from './ttsService';
import type { SoundDesignCue } from '../../src/shared/types';

const execFileAsync = promisify(execFile);

/**
 * Generates original CC0 procedural ambient sound beds via FFmpeg lavfi synthesis.
 */
export async function ensureProceduralAmbienceBed(
  category: string,
  durationSec: number,
  outputPath: string
): Promise<void> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const dur = Math.max(5, Math.ceil(durationSec));

  // Choose tailored acoustic synthesis recipe per literary mood/environment
  let filterGraph = `anoisesrc=d=${dur}:c=pink:r=24000:a=0.04,lowpass=f=380,highpass=f=60,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(1, dur - 2)}:d=2`;

  if (category === 'ocean_waves' || category === 'reflection' || category === 'romance') {
    filterGraph = `anoisesrc=d=${dur}:c=brown:r=24000:a=0.08,lowpass=f=520,tremolo=f=0.14:d=0.65,afade=t=in:st=0:d=2,afade=t=out:st=${Math.max(1, dur - 2)}:d=2`;
  } else if (category === 'suspense' || category === 'tension') {
    filterGraph = `sine=frequency=55:sample_rate=24000:duration=${dur},volume=0.035[s1];sine=frequency=82.4:sample_rate=24000:duration=${dur},volume=0.02[s2];anoisesrc=d=${dur}:c=pink:r=24000:a=0.015,lowpass=f=280[n1];[s1][s2][n1]amix=inputs=3:duration=longest,afade=t=in:st=0:d=2,afade=t=out:st=${Math.max(1, dur - 2)}:d=2`;
  } else if (category === 'mystery' || category === 'electronic_equipment' || category === 'machinery') {
    filterGraph = `sine=frequency=60:sample_rate=24000:duration=${dur},volume=0.025[s1];sine=frequency=120:sample_rate=24000:duration=${dur},volume=0.012[s2];anoisesrc=d=${dur}:c=white:r=24000:a=0.008,bandpass=f=440:w=160[n1];[s1][s2][n1]amix=inputs=3:duration=longest,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(1, dur - 2)}:d=2`;
  } else if (category === 'vehicle_engine') {
    filterGraph = `sine=frequency=48:sample_rate=24000:duration=${dur},volume=0.04[s1];anoisesrc=d=${dur}:c=brown:r=24000:a=0.04,lowpass=f=220[n1];[s1][n1]amix=inputs=2:duration=longest,afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(1, dur - 1.5)}:d=1.5`;
  }

  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', filterGraph,
    '-ac', '1',
    '-ar', '24000',
    '-c:a', 'pcm_s16le',
    outputPath,
  ]);
}

export function buildDefaultSoundCuesForChapter(chapterNumber: number): SoundDesignCue[] {
  const script = getChapterScript(chapterNumber);
  const analysis = getChapterAnalysis(chapterNumber);
  if (script.length === 0) return [];

  const cues: SoundDesignCue[] = [];
  let cursor = 0;

  // Group contiguous segments with the same scene/ambience so sound design is selective and smooth
  let activeCategory: string | null = null;
  let blockStart = 0;
  let blockScene = '';

  for (let i = 0; i < script.length; i++) {
    const seg = script[i];
    const segDur = (seg.pauseBeforeMs / 1000) + (seg.durationSec || 2.5) + (seg.pauseAfterMs / 1000);
    const desired = seg.soundEffectCue !== 'none'
      ? seg.soundEffectCue
      : seg.backgroundAmbience !== 'none'
      ? seg.backgroundAmbience
      : 'neutral_ambience';

    if (activeCategory === null) {
      activeCategory = desired;
      blockStart = cursor;
      blockScene = seg.sceneContext || `Scene ${cues.length + 1}`;
    } else if (desired !== activeCategory) {
      const dur = Math.max(3, Number((cursor - blockStart).toFixed(2)));
      cues.push({
        id: `cue_ch${String(chapterNumber).padStart(2, '0')}_${cues.length + 1}`,
        chapterNumber,
        sceneId: `scene_${cues.length + 1}`,
        category: activeCategory as SoundDesignCue['category'],
        title: `${blockScene || activeCategory} Bed`,
        description: `Selective scene-aware ${activeCategory} underscore`,
        fileName: `amb_${activeCategory}.wav`,
        license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
        gainDb: -21,
        duckingDb: -22,
        fadeInMs: 1200,
        fadeOutMs: 1500,
        startSec: Number(blockStart.toFixed(2)),
        durationSec: dur,
        enabled: activeCategory !== 'silence',
      });
      activeCategory = desired;
      blockStart = cursor;
      blockScene = seg.sceneContext || `Scene ${cues.length + 1}`;
    }

    cursor += segDur;
  }

  if (activeCategory !== null) {
    const dur = Math.max(3, Number((cursor - blockStart).toFixed(2)));
    cues.push({
      id: `cue_ch${String(chapterNumber).padStart(2, '0')}_${cues.length + 1}`,
      chapterNumber,
      sceneId: analysis?.scenes[0]?.sceneId || `scene_${cues.length + 1}`,
      category: activeCategory as SoundDesignCue['category'],
      title: `${blockScene || activeCategory} Bed`,
      description: `Selective scene-aware ${activeCategory} underscore`,
      fileName: `amb_${activeCategory}.wav`,
      license: 'CC0-1.0 / Original Procedural FFmpeg Synthesis',
      gainDb: -21,
      duckingDb: -22,
      fadeInMs: 1200,
      fadeOutMs: 1500,
      startSec: Number(blockStart.toFixed(2)),
      durationSec: dur,
      enabled: activeCategory !== 'silence',
    });
  }

  saveChapterSoundCues(chapterNumber, cues);
  return cues;
}

export async function measureTruePeakDbtp(filePath: string): Promise<number | null> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-i', filePath,
      '-af', 'volumedetect',
      '-f', 'null', '-',
    ]);
    const match = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    return match ? Number.parseFloat(match[1]) : null;
  } catch {
    return null;
  }
}

export async function mixAndMasterChapter(
  chapterNumber: number,
  options: { enableSoundDesign?: boolean; ambienceGainDb?: number } = {}
): Promise<{
  masterWavPath: string;
  listeningMp3Path: string;
  durationSec: number;
  truePeakDbtp: number | null;
}> {
  const script = getChapterScript(chapterNumber);
  if (script.length === 0) {
    throw new Error(`Chapter ${chapterNumber} has no narration script.`);
  }

  const chDir = getChapterDir(chapterNumber);
  const segDir = path.join(chDir, 'segments');
  const masterDir = path.join(chDir, 'master');
  const tmpDir = path.join(chDir, 'tmp_mix');
  fs.mkdirSync(masterDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  // Verify every single segment WAV exists on disk before assembly
  const missing = script.filter((s) => !s.audioFile || !fs.existsSync(path.join(segDir, s.audioFile)));
  if (missing.length > 0) {
    throw new Error(
      `Cannot assemble Chapter ${chapterNumber}: ${missing.length} segments do not have generated audio yet (first missing: ${missing[0].segmentId}).`
    );
  }

  const inventory = getChapterInventory();
  const chItem = inventory.find((c) => c.chapterNumber === chapterNumber);
  if (chItem) {
    chItem.status = 'MIXING';
    chItem.lastUpdated = new Date().toISOString();
    saveChapterInventory(inventory);
  }

  // Build ordered concat list with silence gaps while preserving original segment WAVs untouched
  const concatEntries: string[] = [];
  const pauseCache = new Map<number, string>();

  async function getSilenceFile(ms: number): Promise<string> {
    const rounded = Math.max(50, Math.round(ms / 50) * 50);
    if (pauseCache.has(rounded)) return pauseCache.get(rounded)!;
    const silPath = path.join(tmpDir, `silence_${rounded}ms.wav`);
    await execFileAsync('ffmpeg', [
      '-y',
      '-f', 'lavfi',
      '-i', `anullsrc=r=24000:cl=mono`,
      '-t', (rounded / 1000).toFixed(3),
      '-c:a', 'pcm_s16le',
      silPath,
    ]);
    pauseCache.set(rounded, silPath);
    return silPath;
  }

  for (let i = 0; i < script.length; i++) {
    const seg = script[i];
    if (seg.pauseBeforeMs > 0) {
      concatEntries.push(await getSilenceFile(seg.pauseBeforeMs));
    }
    // Re-encode normalized temp copy at 24kHz mono pcm_s16le to guarantee seamless concat
    const normSegPath = path.join(tmpDir, `norm_${i}.wav`);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', path.join(segDir, seg.audioFile!),
      '-ar', '24000',
      '-ac', '1',
      '-c:a', 'pcm_s16le',
      normSegPath,
    ]);
    concatEntries.push(normSegPath);
    if (seg.pauseAfterMs > 0) {
      concatEntries.push(await getSilenceFile(seg.pauseAfterMs));
    }
  }

  const concatListPath = path.join(tmpDir, 'concat_list.txt');
  fs.writeFileSync(
    concatListPath,
    concatEntries.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
    'utf8'
  );

  const rawSpeechWav = path.join(tmpDir, 'speech_concat.wav');
  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatListPath,
    '-c:a', 'pcm_s16le',
    rawSpeechWav,
  ]);

  const speechDuration = await probeAudioDurationSec(rawSpeechWav);

  const chPrefix = `chapter_${String(chapterNumber).padStart(2, '0')}`;
  const masterWavPath = path.join(masterDir, `${chPrefix}_master.wav`);
  const listeningMp3Path = path.join(masterDir, `${chPrefix}_listening.mp3`);

  const enableSoundDesign = options.enableSoundDesign ?? true;
  let cues = getChapterSoundCues(chapterNumber);
  if (enableSoundDesign && cues.length === 0) {
    cues = buildDefaultSoundCuesForChapter(chapterNumber);
  }

  const activeCue = cues.find((c) => c.enabled);
  if (enableSoundDesign && activeCue) {
    const bedPath = path.join(getProjectDir(), 'ambience', `${chPrefix}_bed.wav`);
    await ensureProceduralAmbienceBed(activeCue.category, Math.max(5, speechDuration + 1), bedPath);

    // Sidechain ducking + loudness normalization (-18 LUFS, true peak <= -1.0 dBTP)
    const gainDb = options.ambienceGainDb ?? -20;
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', rawSpeechWav,
      '-i', bedPath,
      '-filter_complex',
      `[1:a]volume=${gainDb}dB[bed];[bed][0:a]sidechaincompress=threshold=0.02:ratio=6:attack=120:release=450[ducked];[0:a][ducked]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-18:TP=-1.0:LRA=7[out]`,
      '-map', '[out]',
      '-ar', '44100',
      '-ac', '1',
      '-c:a', 'pcm_s16le',
      masterWavPath,
    ]);
  } else {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', rawSpeechWav,
      '-af', 'loudnorm=I=-18:TP=-1.0:LRA=7',
      '-ar', '44100',
      '-ac', '1',
      '-c:a', 'pcm_s16le',
      masterWavPath,
    ]);
  }

  // Export MP3 listening version from mastered WAV
  await execFileAsync('ffmpeg', [
    '-y',
    '-i', masterWavPath,
    '-codec:a', 'libmp3lame',
    '-b:a', '192k',
    listeningMp3Path,
  ]);

  // Clean temporary mix files
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const masterDuration = await probeAudioDurationSec(masterWavPath);
  const truePeak = await measureTruePeakDbtp(masterWavPath);

  // Export chapter metadata & production report alongside master audio
  writeJsonAtomic(path.join(masterDir, `${chPrefix}_metadata.json`), {
    novel: 'ለባሕር በር',
    chapterNumber,
    title: chItem?.title || `Chapter ${chapterNumber}`,
    durationSec: masterDuration,
    segmentCount: script.length,
    sampleRate: 44100,
    truePeakDbtp: truePeak,
    soundDesignEnabled: Boolean(enableSoundDesign && activeCue),
    masteredAt: new Date().toISOString(),
  });

  // Update audio inventory
  const audioInv = getAudioInventory().filter(
    (a) => !(a.chapterNumber === chapterNumber && (a.type === 'MASTER_WAV' || a.type === 'LISTENING_MP3'))
  );
  audioInv.push(
    {
      id: `aud_${chPrefix}_wav`,
      chapterNumber,
      segmentId: null,
      type: 'MASTER_WAV',
      fileName: `${chPrefix}_master.wav`,
      sizeBytes: fs.statSync(masterWavPath).size,
      durationSec: masterDuration,
      sampleRate: 44100,
      truePeakDbtp: truePeak,
      createdAt: new Date().toISOString(),
    },
    {
      id: `aud_${chPrefix}_mp3`,
      chapterNumber,
      segmentId: null,
      type: 'LISTENING_MP3',
      fileName: `${chPrefix}_listening.mp3`,
      sizeBytes: fs.statSync(listeningMp3Path).size,
      durationSec: masterDuration,
      sampleRate: 44100,
      truePeakDbtp: truePeak,
      createdAt: new Date().toISOString(),
    }
  );
  saveAudioInventory(audioInv);

  if (chItem) {
    chItem.status = 'QA_PENDING';
    chItem.durationSec = masterDuration;
    chItem.hasMasterWav = true;
    chItem.hasListeningMp3 = true;
    chItem.lastUpdated = new Date().toISOString();
    saveChapterInventory(inventory);
  }

  recalculateStorageAndMetrics();

  appendHistory({
    phase: 'PHASE 9: Mixing and Mastering',
    chapterNumber,
    segmentId: null,
    level: 'SUCCESS',
    message: `Mastered Chapter ${chapterNumber} WAV + MP3 (${masterDuration}s, max volume ${truePeak ?? 'n/a'} dB). Ready for QA verification.`,
  });

  return {
    masterWavPath,
    listeningMp3Path,
    durationSec: masterDuration,
    truePeakDbtp: truePeak,
  };
}
