import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDeterministicChecksum,
  detectAmharicChapterHeader,
  detectMissingChapters,
  parseAmharicOrGeezNumber,
  segmentParagraphForTTS,
  splitAmharicParagraphs,
  verifyManuscriptIntegrity,
} from './manuscriptUtils';
import type { NarrationSegment } from './types';

test('parseAmharicOrGeezNumber parses Amharic words, Geez numerals, and Arabic digits', () => {
  assert.equal(parseAmharicOrGeezNumber('አምስት'), 5);
  assert.equal(parseAmharicOrGeezNumber('ስድሳ አንድ'), 61);
  assert.equal(parseAmharicOrGeezNumber('፭'), 5);
  assert.equal(parseAmharicOrGeezNumber('፷፩'), 61);
  assert.equal(parseAmharicOrGeezNumber('12'), 12);
});

test('detectAmharicChapterHeader extracts Chapter 5, Prologue 00, and Epilogue 61', () => {
  const sample = `
ምዕራፍ አምስት
የምጽዋ መናፍስት

ከአዲስ አበባ ተነስቶ እስከ ኤርትራ ድንበር የሚዘረጋው መንገድ ላይ።
`;
  const result = detectAmharicChapterHeader(sample);
  assert.equal(result.chapterNumber, 5);
  assert.equal(result.title, 'የምጽዋ መናፍስት');

  const prologue = detectAmharicChapterHeader('መቅድም\n\nነባሩ ባሕር\n\nአዛውንቱ ባሕሩን ያስታውሱታል።');
  assert.equal(prologue.chapterNumber, 0);
  assert.equal(prologue.title, 'ነባሩ ባሕር');

  const epilogue = detectAmharicChapterHeader('ማሳረጊያ\n\nለባሕር በር\n\nየኢትዮጵያ የጭነት መርከቦች።');
  assert.equal(epilogue.chapterNumber, 61);
  assert.equal(epilogue.title, 'ለባሕር በር');
});

test('splitAmharicParagraphs strips standalone page numbers & book footer while preserving Amharic text', () => {
  const raw = `ምዕራፍ አምስት\nየምጽዋ መናፍስት\n\nከአዲስ አበባ ተነስቶ እስከ ኤርትራ ድንበር።\n1\nለባሕር በር\n\n“መምጣት አልነበረብሽም።” አለ ቴዎድሮስ።`;
  const paragraphs = splitAmharicParagraphs(raw);
  assert.equal(paragraphs.length, 3);
  assert.equal(paragraphs[1].text, 'ከአዲስ አበባ ተነስቶ እስከ ኤርትራ ድንበር።');
  assert.equal(paragraphs[2].text, '“መምጣት አልነበረብሽም።” አለ ቴዎድሮስ።');
});

test('segmentParagraphForTTS splits at Amharic sentence boundaries without splitting words', () => {
  const longPara =
    'ከአዲስ አበባ ተነስቶ እስከ ኤርትራ ድንበር የሚዘረጋው መንገድ ላይ። ' +
    'ቴዎድሮስ መንገዱን ያቆራርጠው ጀመር። ' +
    'አጠገቡ የተቀመጠችው ሰላም ታደሰ ዐይኖቿን መንገዱ ላይ ተክላለች። ' +
    'በእንጦጦ ተራሮች አናት ላይ ከዋክብት ገና ደምቀው ይታያሉ።';
  const chunks = segmentParagraphForTTS(longPara, 80);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(' '), longPara);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 120);
  }
});

test('detectMissingChapters returns 60 missing chapters (1..61) or 0..61 range cleanly', () => {
  const missing = detectMissingChapters([5], 61);
  assert.equal(missing.length, 60);
  assert.equal(missing.includes(5), false);
  assert.equal(missing[0], 1);
  assert.equal(missing[missing.length - 1], 61);

  const missingFull = detectMissingChapters([0, 5, 61], 62, 0);
  assert.equal(missingFull.length, 59);
  assert.equal(missingFull[0], 1);
  assert.equal(missingFull.includes(0), false);
  assert.equal(missingFull.includes(61), false);
});

test('verifyManuscriptIntegrity catches altered or missing paragraphs and passes on exact match', () => {
  const paras = splitAmharicParagraphs('የመጀመሪያ አንቀጽ።\n\n“ግድ ነበር።” አለች ሰላም።');
  const validSegments: NarrationSegment[] = paras.map((p, idx) => ({
    segmentId: `ch05_s${idx + 1}`,
    chapterNumber: 5,
    paragraphId: p.paragraphId,
    orderIndex: idx,
    originalText: p.text,
    speakerId: idx === 0 ? 'NARRATOR' : 'CHAR_002',
    speakerName: idx === 0 ? 'Main Narrator' : 'ሰላም ታደሰ',
    speechCategory: idx === 0 ? 'MAIN_NARRATOR' : 'DIRECT_DIALOGUE',
    emotion: 'neutral',
    emotionalIntensity: 'medium',
    vocalDelivery: 'measured',
    pace: 'natural',
    pitchDirection: 'medium',
    pronunciationNotes: '',
    pauseBeforeMs: 250,
    pauseAfterMs: 400,
    sceneContext: 'Highland highway',
    backgroundAmbience: 'neutral_ambience',
    soundEffectCue: 'none',
    status: 'PENDING',
    audioFile: null,
    durationSec: 0,
    retryCount: 0,
    lastError: null,
    needsReview: false,
  }));

  assert.equal(verifyManuscriptIntegrity(paras, validSegments).passed, true);
  assert.notEqual(computeDeterministicChecksum('ሀ'), computeDeterministicChecksum('ሁ'));

  const tampered = [...validSegments];
  tampered[1] = { ...tampered[1], originalText: 'Modified text' };
  const badResult = verifyManuscriptIntegrity(paras, tampered);
  assert.equal(badResult.passed, false);
  assert.ok(badResult.issues.length > 0);
});
