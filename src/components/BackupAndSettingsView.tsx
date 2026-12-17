import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, Download, FolderUp, Play, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import type { LanguageMode, PronunciationEntry, StudioBundle } from '../shared/types';
import { formatBytes } from '../lib/i18n';

interface Props {
  mode: 'backup' | 'settings';
  bundle: StudioBundle;
  selectedChapter: number;
  firebaseUser: User | null;
  isBusy: boolean;
  onSaveCheckpoint: () => Promise<void>;
  onResumeProduction: () => Promise<void>;
  onImportZip: (file: File) => Promise<void>;
  onProbeModels: () => Promise<void>;
  onSaveSettings: (patch: { languageMode?: LanguageMode; textModel?: string; ttsModel?: string }) => Promise<void>;
  onAddPronunciation: (entry: Partial<PronunciationEntry>) => Promise<void>;
  onTogglePronUncertain: (entry: PronunciationEntry) => Promise<void>;
  onDeletePronunciation: (id: string) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSyncFirestore: () => Promise<void>;
}

export function BackupAndSettingsView({
  mode,
  bundle,
  selectedChapter,
  firebaseUser,
  isBusy,
  onSaveCheckpoint,
  onResumeProduction,
  onImportZip,
  onProbeModels,
  onSaveSettings,
  onAddPronunciation,
  onTogglePronUncertain,
  onDeletePronunciation,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncFirestore,
}: Props) {
  const [term, setTerm] = useState('');
  const [phoneticGuide, setPhoneticGuide] = useState('');
  const [category, setCategory] = useState<PronunciationEntry['category']>('LITERARY');
  const [notes, setNotes] = useState('');

  async function handleZipUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files?.[0]) return;
    await onImportZip(e.target.files[0]);
    e.target.value = '';
  }

  async function handleAddPron(e: React.FormEvent) {
    e.preventDefault();
    if (!term.trim() || !phoneticGuide.trim()) return;
    await onAddPronunciation({ term, phoneticGuide, category, notes, uncertain: false });
    setTerm('');
    setPhoneticGuide('');
    setNotes('');
  }

  if (mode === 'backup') {
    const activeChapter = bundle.chapters.find((c) => c.chapterNumber === selectedChapter);
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Portable Project Backup & Account Transfer</h1>
            <p className="text-sm text-slate-600">
              Export the complete project workspace (manuscripts, character bible, narration scripts, audio segments, mastered WAV/MP3 files, licenses, and checkpoints) into a portable ZIP archive to resume production cleanly on any authorized account.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href="/api/project/export"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              EXPORT PROJECT
            </a>

            <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
              <FolderUp className="w-4 h-4" />
              <span>IMPORT PROJECT</span>
              <input type="file" accept=".zip" onChange={handleZipUpload} className="sr-only" />
            </label>

            <button
              type="button"
              disabled={isBusy}
              onClick={onSaveCheckpoint}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              SAVE CHECKPOINT
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={onResumeProduction}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800 whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              RESUME PRODUCTION
            </button>

            {activeItemHasAudio(activeChapter) && (
              <a
                href={`/api/audio/master/${selectedChapter}/mp3?download=1`}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                DOWNLOAD COMPLETED AUDIO
              </a>
            )}

            <a
              href={`/api/chapters/${selectedChapter}/report`}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              DOWNLOAD QUALITY REPORT
            </a>
          </div>

          <div className="border-t border-slate-200 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Last Checkpoint</div>
              <div className="font-mono text-slate-900">{new Date(bundle.project.lastCheckpointAt).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-slate-500">Workspace Storage</div>
              <div className="font-mono tabular-nums text-slate-900">{formatBytes(bundle.project.totalStorageBytes)}</div>
            </div>
            <div>
              <div className="text-slate-500">Last Completed Segment</div>
              <div className="font-mono text-slate-900">{bundle.project.lastCompletedSegmentId || 'None yet'}</div>
            </div>
          </div>
        </section>

        {/* Native Android Companion */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">Native Android (Kotlin / Jetpack Compose) Companion</h2>
            <p className="text-sm text-slate-600">
              Shares this backend API contract and Cloud Firestore schema (`StudioModels.kt`, `AudiobookApiService.kt`, `StudioScreens.kt`).
            </p>
          </div>
          <a
            href="/api/android/scaffold"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Download Android Client ZIP
          </a>
        </section>
      </div>
    );
  }

  // Settings View
  return (
    <div className="space-y-6">
      {/* Firebase Cloud Sync */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">Studio Settings & Cloud Sync</h1>
          <p className="text-sm text-slate-600">
            {firebaseUser
              ? `Signed in as ${firebaseUser.email} — sync chapter progress, character bible, and checkpoints to Cloud Firestore.`
              : 'Sign in with Google to synchronize project metadata, character bible, and checkpoints to Cloud Firestore.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!firebaseUser ? (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Cloud className="w-4 h-4" />
              Sign In with Google
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={onSyncFirestore}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <Cloud className="w-4 h-4" />
                Sync to Cloud Firestore
              </button>
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Sign Out
              </button>
            </>
          )}
        </div>
      </section>

      {/* Models & Language */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">Interface & Model Availability</h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onProbeModels}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            Detect Model & Quota Availability
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="lang-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Interface Language
            </label>
            <select
              id="lang-select"
              value={bundle.project.languageMode}
              onChange={(e) => onSaveSettings({ languageMode: e.target.value as LanguageMode })}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="bilingual">Bilingual (English + አማርኛ)</option>
              <option value="en">English</option>
              <option value="am">አማርኛ (Amharic)</option>
            </select>
          </div>

          <div>
            <label htmlFor="text-model-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Literary Analysis Model
            </label>
            <select
              id="text-model-select"
              value={bundle.models.textModel}
              onChange={(e) => onSaveSettings({ textModel: e.target.value })}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
            </select>
          </div>

          <div>
            <label htmlFor="tts-model-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Primary Gemini TTS Model
            </label>
            <select
              id="tts-model-select"
              value={bundle.models.ttsModel}
              onChange={(e) => onSaveSettings({ ttsModel: e.target.value })}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts (Flagship)</option>
              <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts (High-Throughput)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 divide-y divide-slate-100 text-xs">
          {bundle.models.availableModels.map((m) => (
            <div key={m.id} className="py-2 flex items-center justify-between gap-4">
              <span className="font-mono font-medium text-slate-900">{m.id}</span>
              <span className="text-slate-600">{m.note}</span>
              <span className={`font-mono font-semibold ${m.available ? 'text-emerald-700' : 'text-rose-700'}`}>
                {m.available ? 'AVAILABLE' : 'UNAVAILABLE'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Amharic Pronunciation Dictionary */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Amharic Pronunciation Dictionary</h2>
            <p className="text-xs text-slate-500">
              Maintains consistent Ethiopian pronunciation across all {bundle.project.totalChapters} sections without altering original manuscript prose.
            </p>
          </div>

          <form onSubmit={handleAddPron} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Amharic / foreign term…"
              aria-label="Pronunciation term"
              className="h-9 px-3 text-sm border border-slate-300 rounded-lg"
            />
            <select
              aria-label="Pronunciation category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PronunciationEntry['category'])}
              className="h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="CHARACTER_NAME">Character Name</option>
              <option value="PLACE_NAME">Place Name</option>
              <option value="TECHNICAL">Technical</option>
              <option value="LITERARY">Literary</option>
              <option value="ACRONYM">Acronym</option>
              <option value="FOREIGN_WORD">Foreign Word</option>
            </select>
            <input
              type="text"
              value={phoneticGuide}
              onChange={(e) => setPhoneticGuide(e.target.value)}
              placeholder="Phonetic guide…"
              aria-label="Phonetic guide"
              className="h-9 px-3 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              aria-label="Pronunciation notes"
              className="h-9 px-3 text-sm border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Term
            </button>
          </form>
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {bundle.pronunciations.map((p) => (
            <div key={p.id} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-sm text-slate-900 mr-2">{p.term}</span>
                <span className="font-mono text-slate-500">{p.category}</span>
                <div className="text-slate-700 mt-0.5">{p.phoneticGuide}{p.notes ? ` — ${p.notes}` : ''}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onTogglePronUncertain(p)}
                  className={`px-2.5 py-1 rounded border font-mono ${
                    p.uncertain ? 'bg-amber-50 border-amber-300 text-amber-900' : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {p.uncertain ? 'Uncertain' : 'Verified'}
                </button>
                <button
                  type="button"
                  aria-label={`Delete pronunciation ${p.term}`}
                  onClick={() => onDeletePronunciation(p.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function activeItemHasAudio(ch?: StudioBundle['chapters'][0]): boolean {
  return Boolean(ch && (ch.hasListeningMp3 || ch.hasMasterWav));
}
