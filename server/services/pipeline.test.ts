import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { splitQuoteSpansPreservingText } from './literaryEngine';
import { ensureProceduralAmbienceBed, measureTruePeakDbtp } from './audioEngine';
import { exportProjectZipBuffer, importProjectZipBuffer } from './backupService';
import {
  ensureProjectInitialized,
  getChapterInventory,
  getProjectDir,
  syncWorkspaceManuscriptsFolder,
} from './projectStore';

test('splitQuoteSpansPreservingText isolates Amharic quotes from narrator attribution without altering text', () => {
  const input = 'ከአንድ ሰዓት ጸጥታ በኋላ፣ “መምጣት አልነበረብሽም።” አለ ቴዎድሮስ።';
  const spans = splitQuoteSpansPreservingText(input);
  assert.equal(spans.length, 3);
  assert.equal(spans[0].isQuoted, false);
  assert.equal(spans[1].isQuoted, true);
  assert.equal(spans[1].text, '“መምጣት አልነበረብሽም።”');
  assert.equal(spans[2].isQuoted, false);
  assert.equal(spans.map((s) => s.text).join(' '), input);
});

test('FFmpeg procedural CC0 ambient synthesis produces valid WAV within true peak ceiling', async () => {
  const tmpWav = path.join(os.tmpdir(), `test_amb_${Date.now()}.wav`);
  await ensureProceduralAmbienceBed('ocean_waves', 5, tmpWav);
  assert.ok(fs.existsSync(tmpWav));
  assert.ok(fs.statSync(tmpWav).size > 1000);
  const peak = await measureTruePeakDbtp(tmpWav);
  assert.ok(peak !== null && peak < -1.0);
  fs.unlinkSync(tmpWav);
});

test('portable ZIP export and import validates manifest and restores Chapter 5 inventory', async () => {
  const testId = `test_roundtrip_${Date.now()}`;
  try {
    await ensureProjectInitialized(testId);
    const exported = exportProjectZipBuffer(testId);
    assert.ok(exported.entryCount >= 8);
    assert.ok(exported.buffer.length > 5000);

    const restored = importProjectZipBuffer(exported.buffer, testId);
    assert.ok(restored.uploadedChapters >= 1);
    const ch5 = getChapterInventory(testId).find((c) => c.chapterNumber === 5);
    assert.equal(ch5?.title, 'የምጽዋ መናፍስት');
  } finally {
    fs.rmSync(getProjectDir(testId), { recursive: true, force: true });
  }
});

test('syncWorkspaceManuscriptsFolder ingests all 62 DOCX sections (00 Prologue to 61 Epilogue) verbatim', async () => {
  const testId = `test_sync62_${Date.now()}`;
  try {
    await ensureProjectInitialized(testId);
    const res = await syncWorkspaceManuscriptsFolder(testId);
    assert.equal(res.totalSections, 62);
    assert.equal(res.syncedCount, 62);
    const inv = getChapterInventory(testId);
    assert.equal(inv.length, 62);
    assert.equal(inv[0].chapterNumber, 0);
    assert.equal(inv[inv.length - 1].chapterNumber, 61);
    assert.ok(inv.every((c) => c.sourceFormat === 'DOCX' && c.paragraphCount > 0 && c.wordCount > 100));
  } finally {
    fs.rmSync(getProjectDir(testId), { recursive: true, force: true });
  }
});
