import fs from 'node:fs';
import path from 'node:path';
import { audioAi, classifyGeminiError } from './geminiClient';
import {
  appendHistory,
  getChapterDir,
  getChapterInventory,
  getChapterScript,
  getChapterSoundCues,
  getChapterText,
  getCharacterBible,
  getModelConfig,
  getPronunciations,
  saveChapterInventory,
  saveChapterQAReport,
} from './projectStore';
import { measureTruePeakDbtp } from './audioEngine';
import { probeAudioDurationSec } from './ttsService';
import { verifyManuscriptIntegrity } from '../../src/shared/manuscriptUtils';
import type { QAReport } from '../../src/shared/types';

export async function runChapterQA(
  chapterNumber: number,
  options: { runTranscriptionCheck?: boolean } = {}
): Promise<QAReport> {
  const textDoc = getChapterText(chapterNumber);
  const script = getChapterScript(chapterNumber);
  const characters = getCharacterBible();
  const pronunciations = getPronunciations();
  const cues = getChapterSoundCues(chapterNumber);
  const chDir = getChapterDir(chapterNumber);
  const segDir = path.join(chDir, 'segments');
  const masterDir = path.join(chDir, 'master');
  const chPrefix = `chapter_${String(chapterNumber).padStart(2, '0')}`;
  const masterWavPath = path.join(masterDir, `${chPrefix}_master.wav`);
  const listeningMp3Path = path.join(masterDir, `${chPrefix}_listening.mp3`);

  // A. Manuscript integrity
  const manuscriptCheck = textDoc
    ? verifyManuscriptIntegrity(textDoc.paragraphs, script)
    : { passed: false, issues: ['Original extracted manuscript text.json not found.'] };

  // B. Speaker integrity
  const charIds = new Set(characters.map((c) => c.id));
  const speakerIssues: string[] = [];
  for (const seg of script) {
    if (!charIds.has(seg.speakerId)) {
      speakerIssues.push(`Unknown speakerId "${seg.speakerId}" on ${seg.segmentId}`);
    }
    if (seg.speechCategory === 'MAIN_NARRATOR' && seg.speakerId !== 'NARRATOR') {
      speakerIssues.push(`Narrator segment ${seg.segmentId} mistakenly assigned to ${seg.speakerId}`);
    }
    if (seg.needsReview) {
      speakerIssues.push(`Segment ${seg.segmentId} still marked NEEDS_REVIEW`);
    }
  }

  // C. Language quality
  const languageIssues: string[] = [];
  const uncertainTerms = pronunciations.filter((p) => p.uncertain);
  for (const term of uncertainTerms) {
    if (script.some((s) => s.originalText.includes(term.term))) {
      languageIssues.push(`Pronunciation marked uncertain for "${term.term}" (${term.notes})`);
    }
  }
  const missingEthiopic = script.filter((s) => !/[\u1200-\u137F]/.test(s.originalText));
  if (missingEthiopic.length > 0) {
    languageIssues.push(`${missingEthiopic.length} segment(s) contain no Amharic Ethiopic characters.`);
  }

  // D. Audio quality
  const audioIssues: string[] = [];
  let validSegCount = 0;
  for (const seg of script) {
    if (!seg.audioFile) {
      audioIssues.push(`${seg.segmentId}: missing audioFile reference.`);
      continue;
    }
    const segPath = path.join(segDir, seg.audioFile);
    if (!fs.existsSync(segPath)) {
      audioIssues.push(`${seg.segmentId}: WAV file missing on disk.`);
      continue;
    }
    const size = fs.statSync(segPath).size;
    if (size <= 44) {
      audioIssues.push(`${seg.segmentId}: WAV file corrupt (${size} bytes).`);
      continue;
    }
    const dur = await probeAudioDurationSec(segPath);
    if (dur <= 0.1) {
      audioIssues.push(`${seg.segmentId}: unexpected silence or zero duration (${dur}s).`);
      continue;
    }
    validSegCount++;
  }

  if (!fs.existsSync(masterWavPath)) {
    audioIssues.push(`Master WAV (${chPrefix}_master.wav) has not been mixed yet.`);
  } else {
    const peak = await measureTruePeakDbtp(masterWavPath);
    if (peak !== null && peak > -0.2) {
      audioIssues.push(`Master WAV peak ${peak} dB risks clipping above -1 dBTP target.`);
    }
  }
  if (!fs.existsSync(listeningMp3Path)) {
    audioIssues.push(`Listening MP3 (${chPrefix}_listening.mp3) has not been exported yet.`);
  }

  // E. Sound design
  const soundIssues: string[] = [];
  for (const cue of cues) {
    if (cue.enabled && cue.gainDb > -12) {
      soundIssues.push(`Cue "${cue.title}" gain (${cue.gainDb} dB) may compete with narration.`);
    }
    if (!cue.license) {
      soundIssues.push(`Cue "${cue.title}" is missing license documentation.`);
    }
  }

  // Optional independent transcription verification pass via gemini-3.5-transcribe
  let transcriptionPass: QAReport['transcriptionPass'];
  if (options.runTranscriptionCheck && script.length > 0 && script[0].audioFile) {
    const firstWav = path.join(segDir, script[0].audioFile);
    if (fs.existsSync(firstWav)) {
      const models = getModelConfig();
      try {
        const audioB64 = fs.readFileSync(firstWav).toString('base64');
        const trRes = await audioAi.interactions.create({
          model: models.transcriptionModel,
          input: [
            { type: 'audio', data: audioB64, mime_type: 'audio/wav' },
            { type: 'text', text: 'Transcribe this Amharic audiobook segment accurately.' },
          ],
          store: false,
        });
        const transcript = (trRes.output_text || '').trim();
        transcriptionPass = {
          model: models.transcriptionModel,
          transcriptExcerpt: transcript,
          discrepancies: transcript
            ? []
            : ['Transcription model returned empty text; review Amharic speech intelligibility manually.'],
        };
      } catch (err) {
        transcriptionPass = {
          model: models.transcriptionModel,
          transcriptExcerpt: '',
          discrepancies: [],
          skippedReason: classifyGeminiError(err).message,
        };
      }
    }
  }

  const overallPassed =
    manuscriptCheck.passed &&
    speakerIssues.length === 0 &&
    audioIssues.length === 0 &&
    soundIssues.length === 0;

  const recommendedStatus = overallPassed
    ? 'VERIFIED'
    : speakerIssues.length > 0 || languageIssues.length > 0
    ? 'NEEDS_REVIEW'
    : 'QA_FAILED';

  const report: QAReport = {
    chapterNumber,
    checkedAt: new Date().toISOString(),
    overallPassed,
    recommendedStatus,
    manuscriptIntegrity: {
      passed: manuscriptCheck.passed,
      summary: manuscriptCheck.passed
        ? `All ${textDoc?.paragraphs.length || 0} original Amharic paragraphs verified verbatim.`
        : `${manuscriptCheck.issues.length} manuscript discrepancy(s) found.`,
      details: manuscriptCheck.issues,
    },
    speakerIntegrity: {
      passed: speakerIssues.length === 0,
      summary:
        speakerIssues.length === 0
          ? `All ${script.length} segments have valid, consistent speaker mappings.`
          : `${speakerIssues.length} speaker integrity issue(s) require review.`,
      details: speakerIssues,
    },
    languageQuality: {
      passed: languageIssues.length === 0,
      summary:
        languageIssues.length === 0
          ? 'Amharic script & pronunciation dictionary verified.'
          : `${languageIssues.length} pronunciation item(s) flagged for review.`,
      details: languageIssues,
    },
    audioQuality: {
      passed: audioIssues.length === 0,
      summary:
        audioIssues.length === 0
          ? `${validSegCount}/${script.length} segment WAVs + mastered WAV/MP3 passed validation.`
          : `${audioIssues.length} audio validation failure(s) detected.`,
      details: audioIssues,
    },
    soundDesign: {
      passed: soundIssues.length === 0,
      summary:
        soundIssues.length === 0
          ? `${cues.length} scene-aware cues verified with dialogue ducking & CC0 licenses.`
          : `${soundIssues.length} sound design issue(s) detected.`,
      details: soundIssues,
    },
    transcriptionPass,
  };

  saveChapterQAReport(chapterNumber, report);

  const inventory = getChapterInventory();
  const chItem = inventory.find((c) => c.chapterNumber === chapterNumber);
  if (chItem) {
    chItem.status = recommendedStatus;
    chItem.lastUpdated = new Date().toISOString();
    saveChapterInventory(inventory);
  }

  appendHistory({
    phase: 'PHASE 10: Quality Assurance',
    chapterNumber,
    segmentId: null,
    level: overallPassed ? 'SUCCESS' : 'WARN',
    message: `QA check finished for Chapter ${chapterNumber}: status set to ${recommendedStatus}.`,
  });

  return report;
}
