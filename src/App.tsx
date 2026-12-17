import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, Save } from 'lucide-react';
import { auth, signInProducer, signOutProducer, syncStudioToFirestore } from './lib/firebase';
import { STUDIO_NAV_ITEMS, type StudioSectionId } from './lib/i18n';
import type {
  ChapterAnalysis,
  CharacterProfile,
  LanguageMode,
  NarrationSegment,
  ParagraphRecord,
  PronunciationEntry,
  QAReport,
  SoundDesignCue,
  StudioBundle,
} from './shared/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudioSidebar } from './components/StudioSidebar';
import { DashboardView } from './components/DashboardView';
import { ManuscriptAndChaptersView } from './components/ManuscriptAndChaptersView';
import { LiteraryAnalysisView } from './components/LiteraryAnalysisView';
import { CharacterAndVoiceView } from './components/CharacterAndVoiceView';
import { ScriptEditorView } from './components/ScriptEditorView';
import { AudioProductionView } from './components/AudioProductionView';
import { SoundAndMixView } from './components/SoundAndMixView';
import { QualityAndPlayerView } from './components/QualityAndPlayerView';
import { BackupAndSettingsView } from './components/BackupAndSettingsView';

function StudioWorkspace() {
  const [bundle, setBundle] = useState<StudioBundle | null>(null);
  const [activeSection, setActiveSection] = useState<StudioSectionId>('dashboard');
  const [selectedChapter, setSelectedChapter] = useState<number>(5);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [paragraphs, setParagraphs] = useState<ParagraphRecord[]>([]);
  const [analysis, setAnalysis] = useState<ChapterAnalysis | null>(null);
  const [script, setScript] = useState<NarrationSegment[]>([]);
  const [soundCues, setSoundCues] = useState<SoundDesignCue[]>([]);
  const [qaReport, setQaReport] = useState<QAReport | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [batchStatus, setBatchStatus] = useState<{
    running: boolean;
    stopRequested: boolean;
    mode: 'prep_only' | 'full_pipeline';
    targetChapters: number[];
    completedChapters: number[];
    currentChapterNumber: number | null;
  } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setFirebaseUser(u));
    return unsub;
  }, []);

  const loadChapterDetails = useCallback(async (chNum: number) => {
    try {
      const res = await fetch(`/api/chapters/${chNum}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        text?: { paragraphs?: ParagraphRecord[] } | null;
        analysis?: ChapterAnalysis | null;
        script?: NarrationSegment[];
        soundCues?: SoundDesignCue[];
        qaReport?: QAReport | null;
      };
      setParagraphs(data.text?.paragraphs || []);
      setAnalysis(data.analysis || null);
      setScript(data.script || []);
      setSoundCues(data.soundCues || []);
      setQaReport(data.qaReport || null);
    } catch {
      // Keep current state on transient failure
    }
  }, []);

  const refreshStudio = useCallback(async () => {
    const [res, batchRes] = await Promise.all([fetch('/api/studio'), fetch('/api/production/batch/status')]);
    if (!res.ok) throw new Error('Failed to load studio workspace.');
    const data = (await res.json()) as StudioBundle;
    setBundle(data);
    if (batchRes.ok) {
      setBatchStatus(await batchRes.json());
    }
    return data;
  }, []);

  useEffect(() => {
    void refreshStudio().then(() => loadChapterDetails(selectedChapter));
  }, [refreshStudio, loadChapterDetails, selectedChapter]);

  useEffect(() => {
    if (!batchStatus?.running) return;
    const timer = window.setInterval(() => {
      void refreshStudio();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [batchStatus?.running, refreshStudio]);

  async function runAction(label: string, fn: () => Promise<void>) {
    setIsBusy(true);
    setNotice(null);
    try {
      await fn();
      await refreshStudio();
      await loadChapterDetails(selectedChapter);
    } catch (err) {
      setNotice({
        type: 'error',
        text: `${label}: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsBusy(false);
    }
  }

  async function apiPostJson<T>(url: string, body?: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  if (!bundle) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 font-medium">Loading LeBaher Ber Studio…</div>
      </div>
    );
  }

  const activeNav = STUDIO_NAV_ITEMS.find((n) => n.id === activeSection);
  const sectionLabel = bundle.project.languageMode === 'am' ? activeNav?.am : activeNav?.en;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <StudioSidebar
        activeSection={activeSection}
        languageMode={bundle.project.languageMode}
        mobileOpen={mobileMenuOpen}
        onSelect={setActiveSection}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-semibold text-slate-900 whitespace-nowrap">ለባሕር በር</span>
              <span className="text-slate-400" aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">{sectionLabel}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              runAction('Save Checkpoint', async () => {
                await apiPostJson('/api/checkpoint/save');
                setNotice({ type: 'info', text: 'Checkpoint saved to workspace manifests.' });
              })
            }
            className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              <span className="hidden sm:inline">Save </span>Checkpoint
            </span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {notice && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-4 ${
                notice.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              bundle={bundle}
              selectedChapter={selectedChapter}
              batchStatus={batchStatus}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onNavigate={setActiveSection}
              onRunChapterPilot={(ch) =>
                runAction(`Chapter ${ch} Pilot`, async () => {
                  setSelectedChapter(ch);
                  await apiPostJson(`/api/chapters/${ch}/pilot`);
                  setNotice({ type: 'info', text: `Chapter ${ch} pilot pipeline completed.` });
                })
              }
              onStartBatch={(mode) =>
                runAction('Autonomous Batch Production', async () => {
                  const res = await apiPostJson<{ batch: typeof batchStatus }>('/api/production/batch/start', { mode });
                  if (res.batch) setBatchStatus(res.batch);
                  setNotice({
                    type: 'info',
                    text: `Started autonomous batch (${mode === 'prep_only' ? 'Literary Analysis & Scripts' : 'Full Audio Pipeline'}). Checkpoints save automatically.`,
                  });
                })
              }
              onStopBatch={() =>
                runAction('Pause Batch', async () => {
                  const res = await apiPostJson<{ batch: typeof batchStatus }>('/api/production/batch/stop');
                  if (res.batch) setBatchStatus(res.batch);
                  setNotice({ type: 'info', text: 'Batch pause requested — finishing current checkpoint.' });
                })
              }
              onSaveCheckpoint={() =>
                runAction('Save Checkpoint', async () => {
                  await apiPostJson('/api/checkpoint/save');
                  setNotice({ type: 'info', text: 'Checkpoint saved.' });
                })
              }
            />
          )}

          {(activeSection === 'manuscripts' || activeSection === 'chapters') && (
            <ManuscriptAndChaptersView
              mode={activeSection}
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              selectedParagraphs={paragraphs}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onUploadFiles={(files, forcedChapter) =>
                runAction('Upload Manuscript', async () => {
                  const fd = new FormData();
                  for (let i = 0; i < files.length; i++) fd.append('files', files[i]);
                  if (forcedChapter !== undefined) fd.append('chapterNumber', String(forcedChapter));
                  const res = await fetch('/api/manuscripts/upload', { method: 'POST', body: fd });
                  const data = (await res.json()) as {
                    error?: string;
                    results?: Array<{ chapterNumber: number | null; status: string; message: string }>;
                  };
                  if (!res.ok) throw new Error(data.error || 'Upload failed');
                  const firstCh = data.results?.find((r) => r.chapterNumber !== null && r.chapterNumber !== undefined)?.chapterNumber;
                  if (firstCh !== null && firstCh !== undefined) setSelectedChapter(firstCh);
                  setNotice({
                    type: 'info',
                    text: data.results?.map((r) => r.message).join(' | ') || 'Manuscript processed.',
                  });
                })
              }
              onSyncWorkspace={() =>
                runAction('Sync Manuscripts Folder', async () => {
                  const res = await apiPostJson<{ sync: { syncedCount: number; skippedCount: number; totalSections: number } }>(
                    '/api/manuscripts/sync-workspace'
                  );
                  setNotice({
                    type: 'info',
                    text: `Synced ${res.sync.syncedCount} new/updated chapter(s) (${res.sync.skippedCount} already up to date, ${res.sync.totalSections} sections total).`,
                  });
                })
              }
              onNavigateAnalysis={() => setActiveSection('analysis')}
            />
          )}

          {activeSection === 'analysis' && (
            <LiteraryAnalysisView
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              analysis={analysis}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onRunAnalysis={(ch) =>
                runAction(`Analyze Chapter ${ch}`, async () => {
                  await apiPostJson(`/api/chapters/${ch}/analyze`);
                  setNotice({ type: 'info', text: `Literary analysis completed for Chapter ${ch}.` });
                })
              }
            />
          )}

          {(activeSection === 'characters' || activeSection === 'voices') && (
            <CharacterAndVoiceView
              mode={activeSection}
              characters={bundle.characters}
              voiceTests={bundle.voiceTests}
              ttsModel={bundle.models.ttsModel}
              ttsFallbackModel={bundle.models.ttsFallbackModel}
              isBusy={isBusy}
              onUpdateCharacter={(char: CharacterProfile) =>
                runAction('Update Character Voice', async () => {
                  const res = await fetch(`/api/characters/${encodeURIComponent(char.id)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(char),
                  });
                  if (!res.ok) throw new Error('Failed to update character profile.');
                  setNotice({ type: 'info', text: `Updated voice assignment for ${char.canonicalName}.` });
                })
              }
              onAddCharacter={(payload) =>
                runAction('Add Character', async () => {
                  await apiPostJson('/api/characters', payload);
                  setNotice({ type: 'info', text: 'Character added to Character Bible.' });
                })
              }
              onRunAudition={(params) =>
                runAction('Voice Audition', async () => {
                  await apiPostJson('/api/voice-studio/audition', params);
                  setNotice({ type: 'info', text: `Generated voice audition with ${params.voiceId}.` });
                })
              }
            />
          )}

          {activeSection === 'script' && (
            <ScriptEditorView
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              script={script}
              characters={bundle.characters}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onGenerateScript={(ch) =>
                runAction(`Generate Script Ch ${ch}`, async () => {
                  await apiPostJson(`/api/chapters/${ch}/script`);
                  setNotice({ type: 'info', text: `Narration script generated for Chapter ${ch}.` });
                })
              }
              onUpdateSegment={(ch, segId, patch) =>
                runAction('Update Segment', async () => {
                  const res = await fetch(`/api/chapters/${ch}/script/${encodeURIComponent(segId)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(patch),
                  });
                  if (!res.ok) throw new Error('Failed to update segment.');
                })
              }
            />
          )}

          {activeSection === 'production' && (
            <AudioProductionView
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              script={script}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onGenerateAudio={(ch, opts) =>
                runAction(`Audio Production Ch ${ch}`, async () => {
                  const res = await apiPostJson<{ result: { message: string } }>(
                    `/api/chapters/${ch}/audio/generate`,
                    opts
                  );
                  setNotice({ type: 'info', text: res.result.message });
                })
              }
            />
          )}

          {(activeSection === 'sound' || activeSection === 'mixing') && (
            <SoundAndMixView
              mode={activeSection}
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              soundCues={soundCues}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onAutoSoundCues={(ch) =>
                runAction('Plan Sound Cues', async () => {
                  await apiPostJson(`/api/chapters/${ch}/sound-design/auto`);
                  setNotice({ type: 'info', text: `Planned scene-aware sound cues for Chapter ${ch}.` });
                })
              }
              onSaveSoundCues={(ch, cues) =>
                runAction('Save Sound Cues', async () => {
                  const res = await fetch(`/api/chapters/${ch}/sound-design`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ cues }),
                  });
                  if (!res.ok) throw new Error('Failed to save sound cues.');
                })
              }
              onMixChapter={(ch, opts) =>
                runAction(`Mix & Master Ch ${ch}`, async () => {
                  await apiPostJson(`/api/chapters/${ch}/mix`, opts);
                  setNotice({ type: 'info', text: `Mastered WAV & MP3 exported for Chapter ${ch}.` });
                })
              }
            />
          )}

          {(activeSection === 'qa' || activeSection === 'player') && (
            <QualityAndPlayerView
              mode={activeSection}
              chapters={bundle.chapters}
              selectedChapter={selectedChapter}
              script={script}
              qaReport={qaReport}
              isBusy={isBusy}
              onSelectChapter={setSelectedChapter}
              onRunQA={(ch, runTranscribe) =>
                runAction(`QA Verification Ch ${ch}`, async () => {
                  const res = await apiPostJson<{ report: QAReport }>(`/api/chapters/${ch}/qa`, {
                    runTranscriptionCheck: runTranscribe,
                  });
                  setNotice({
                    type: 'info',
                    text: `QA complete: Chapter ${ch} status is ${res.report.recommendedStatus}.`,
                  });
                })
              }
            />
          )}

          {(activeSection === 'backup' || activeSection === 'settings') && (
            <BackupAndSettingsView
              mode={activeSection}
              bundle={bundle}
              selectedChapter={selectedChapter}
              firebaseUser={firebaseUser}
              isBusy={isBusy}
              onSaveCheckpoint={() =>
                runAction('Save Checkpoint', async () => {
                  await apiPostJson('/api/checkpoint/save');
                  setNotice({ type: 'info', text: 'Checkpoint saved.' });
                })
              }
              onResumeProduction={() =>
                runAction('Resume Production', async () => {
                  await apiPostJson(`/api/chapters/${selectedChapter}/pilot`);
                  setNotice({ type: 'info', text: `Resumed production on Chapter ${selectedChapter}.` });
                })
              }
              onImportZip={(file) =>
                runAction('Import Backup ZIP', async () => {
                  const fd = new FormData();
                  fd.append('archive', file);
                  const res = await fetch('/api/project/import', { method: 'POST', body: fd });
                  const data = (await res.json()) as {
                    error?: string;
                    summary?: { restoredFiles: number; uploadedChapters: number; pendingSegments: number };
                  };
                  if (!res.ok) throw new Error(data.error || 'Import failed');
                  setNotice({
                    type: 'info',
                    text: `Restored ${data.summary?.restoredFiles || 0} files across ${data.summary?.uploadedChapters || 0} chapters.`,
                  });
                })
              }
              onProbeModels={() =>
                runAction('Probe Gemini Models', async () => {
                  await apiPostJson('/api/models/probe');
                  setNotice({ type: 'info', text: 'Updated Gemini model & quota availability status.' });
                })
              }
              onSaveSettings={(patch: { languageMode?: LanguageMode; textModel?: string; ttsModel?: string }) =>
                runAction('Update Settings', async () => {
                  const res = await fetch('/api/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(patch),
                  });
                  if (!res.ok) throw new Error('Failed to save settings.');
                })
              }
              onAddPronunciation={(entry) =>
                runAction('Add Pronunciation', async () => {
                  await apiPostJson('/api/pronunciations', entry);
                  setNotice({ type: 'info', text: 'Added pronunciation dictionary entry.' });
                })
              }
              onTogglePronUncertain={(entry) =>
                runAction('Update Pronunciation', async () => {
                  await fetch(`/api/pronunciations/${encodeURIComponent(entry.id)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ uncertain: !entry.uncertain }),
                  });
                })
              }
              onDeletePronunciation={(id) =>
                runAction('Delete Pronunciation', async () => {
                  await fetch(`/api/pronunciations/${encodeURIComponent(id)}`, { method: 'DELETE' });
                })
              }
              onSignInGoogle={() =>
                runAction('Google Sign-In', async () => {
                  await signInProducer();
                  setNotice({ type: 'info', text: 'Signed in with Google.' });
                })
              }
              onSignOutGoogle={() =>
                runAction('Sign Out', async () => {
                  await signOutProducer();
                })
              }
              onSyncFirestore={() =>
                runAction('Cloud Firestore Sync', async () => {
                  if (!firebaseUser) throw new Error('Sign in with Google first.');
                  await syncStudioToFirestore(firebaseUser, bundle);
                  setNotice({ type: 'info', text: 'Studio state synced to Cloud Firestore.' });
                })
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioWorkspace />
    </ErrorBoundary>
  );
}
