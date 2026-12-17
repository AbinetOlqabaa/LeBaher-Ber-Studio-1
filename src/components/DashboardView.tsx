import React from 'react';
import { ArrowRight, Play, RotateCw, Save } from 'lucide-react';
import type { StudioBundle } from '../shared/types';
import { formatBytes, formatDuration } from '../lib/i18n';
import type { StudioSectionId } from '../lib/i18n';

interface BatchStatusSummary {
  running: boolean;
  stopRequested: boolean;
  mode: 'prep_only' | 'full_pipeline';
  targetChapters: number[];
  completedChapters: number[];
  currentChapterNumber: number | null;
}

interface Props {
  bundle: StudioBundle;
  selectedChapter: number;
  batchStatus: BatchStatusSummary | null;
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onNavigate: (section: StudioSectionId) => void;
  onRunChapterPilot: (chNum: number) => void;
  onStartBatch: (mode: 'prep_only' | 'full_pipeline') => void;
  onStopBatch: () => void;
  onSaveCheckpoint: () => void;
}

export function DashboardView({
  bundle,
  selectedChapter,
  batchStatus,
  isBusy,
  onSelectChapter,
  onNavigate,
  onRunChapterPilot,
  onStartBatch,
  onStopBatch,
  onSaveCheckpoint,
}: Props) {
  const { project, models, chapters, history } = bundle;
  const uploadedChapters = chapters.filter((c) => c.sourceFormat !== 'MISSING').length;
  const totalWords = chapters.reduce((acc, c) => acc + (c.wordCount || 0), 0);
  const totalParagraphs = chapters.reduce((acc, c) => acc + (c.paragraphCount || 0), 0);
  const analyzedChapters = chapters.filter((c) =>
    ['ANALYZED', 'VOICE_MAPPED', 'SCRIPT_READY', 'AUDIO_GENERATING', 'AUDIO_GENERATED', 'MIXING', 'QA_PENDING', 'VERIFIED', 'EXPORTED'].includes(c.status)
  ).length;
  const completedChapters = chapters.filter((c) =>
    ['AUDIO_GENERATED', 'MIXING', 'QA_PENDING', 'VERIFIED', 'EXPORTED'].includes(c.status)
  ).length;
  const verifiedChapters = chapters.filter((c) =>
    ['VERIFIED', 'EXPORTED'].includes(c.status)
  ).length;

  const ch5 = chapters.find((c) => c.chapterNumber === 5);

  const metrics = [
    {
      label: 'Ingested Sections',
      value: `${uploadedChapters} / ${project.totalChapters}`,
      sub: `${totalWords.toLocaleString()} words · ${totalParagraphs.toLocaleString()} paragraphs`,
    },
    { label: 'Analyzed & Scripted', value: `${analyzedChapters} / ${project.totalChapters}`, sub: 'Literary & scene pass' },
    { label: 'Completed Audio', value: `${completedChapters}`, sub: `${verifiedChapters} QA verified` },
    { label: 'Total Audio Duration', value: formatDuration(project.totalAudioDurationSec), sub: formatBytes(project.totalStorageBytes) },
    { label: 'Failed / Pending', value: `${project.failedSegmentsCount} / ${project.pendingTasksCount}`, sub: 'Segment queue health' },
    { label: 'Active Models', value: models.ttsModel, sub: `${models.textModel} · Quota: ${models.quotaStatus}` },
  ];

  const isBatchActive = Boolean(batchStatus?.running || project.isAutonomousRunning);

  return (
    <div className="space-y-8">
      {project.quotaRecoveryMessage && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-900">Production Paused at Checkpoint</p>
            <p className="text-sm text-amber-800">{project.quotaRecoveryMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('backup')}
            className="px-4 py-2 text-sm font-medium bg-amber-900 text-white rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Export Backup ZIP
          </button>
        </div>
      )}

      {/* Hero Pilot & Full-Book Anchor */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-amber-800">
            Full Manuscript Ready · {uploadedChapters} of {project.totalChapters} Sections · Pilot Ch 05
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            ለባሕር በር — {ch5?.title || 'የምጽዋ መናፍስት'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {uploadedChapters >= project.totalChapters
              ? `All ${project.totalChapters} sections (Prologue 00 through Epilogue 61 · ${totalWords.toLocaleString()} Amharic words) are ingested verbatim. Calibrate voices in Voice Studio, verify the Chapter 5 pilot, or launch autonomous batch production.`
              : `Chapter 5 is ingested verbatim (${ch5?.paragraphCount || 0} paragraphs · ${ch5?.wordCount || 0} Amharic words). Calibrate voices in Voice Studio and run the pilot pipeline.`}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
            <span>Pilot Ch 05: {ch5?.status || 'NOT_STARTED'}</span>
            <span aria-hidden="true">·</span>
            <span>Phase: {project.currentPhase}</span>
            <span aria-hidden="true">·</span>
            <span>Checkpoint: {new Date(project.lastCheckpointAt).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('voices')}
            className="px-4 py-2.5 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Voice Calibration Studio
          </button>
          <button
            type="button"
            disabled={isBusy || isBatchActive}
            onClick={() => onRunChapterPilot(5)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run Chapter 5 Pilot
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {metrics.map((m) => (
          <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500">{m.label}</div>
            <div className="text-xl font-semibold text-slate-900 font-mono tabular-nums truncate">
              {m.value}
            </div>
            <div className="text-xs text-slate-500 truncate">{m.sub}</div>
          </div>
        ))}
      </section>

      {/* Full Novel Production Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {project.totalChapters}-Section Production Matrix (00 መቅድም – 61 ማሳረጊያ)
            </h2>
            <p className="text-xs text-slate-500">
              {isBatchActive && batchStatus
                ? `Autonomous batch active (${batchStatus.completedChapters.length}/${batchStatus.targetChapters.length} done · Ch ${batchStatus.currentChapterNumber ?? '—'})`
                : 'Select any chapter to inspect verbatim prose, run literary analysis, generate TTS audio, or inspect QA status.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isBatchActive ? (
              <button
                type="button"
                onClick={onStopBatch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-700 text-white rounded-lg hover:bg-rose-800 whitespace-nowrap"
              >
                Pause Autonomous Batch
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isBusy || uploadedChapters === 0}
                  onClick={() => onStartBatch('prep_only')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  Batch Analyze & Script All
                </button>
                <button
                  type="button"
                  disabled={isBusy || uploadedChapters === 0}
                  onClick={() => onStartBatch('full_pipeline')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Produce Full Book
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onSaveCheckpoint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Checkpoint
            </button>
            <button
              type="button"
              onClick={() => onNavigate('manuscripts')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Manuscripts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-12 xl:grid-cols-[repeat(16,minmax(0,1fr))] gap-2">
          {chapters.map((ch) => {
            const isSelected = ch.chapterNumber === selectedChapter;
            const toneClass =
              ch.status === 'VERIFIED' || ch.status === 'EXPORTED'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : ch.status === 'QA_FAILED' || ch.status === 'NEEDS_REVIEW'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : ch.sourceFormat !== 'MISSING'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-slate-50 border-slate-200 text-slate-400';

            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onSelectChapter(ch.chapterNumber);
                  onNavigate('chapters');
                }}
                title={`${ch.chapterNumber === 0 ? 'Prologue 00' : `Chapter ${ch.chapterNumber}`}: ${ch.title} (${ch.status})`}
                className={`h-11 rounded-lg border text-xs font-mono tabular-nums font-medium flex flex-col items-center justify-center transition-colors ${toneClass} ${
                  isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : 'hover:border-slate-400'
                }`}
              >
                <span>{String(ch.chapterNumber).padStart(2, '0')}</span>
                <span className="text-[10px] leading-none opacity-75">
                  {ch.sourceFormat === 'MISSING' ? '—' : ch.status.slice(0, 3)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Current Task & Processing History */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Production Log & Checkpoints</h2>
            <p className="text-xs text-slate-500">Current task: {project.currentTask}</p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
            {history.length} events
          </span>
        </div>
        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {history.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">No production events recorded yet.</div>
          ) : (
            history.slice(0, 20).map((entry) => (
              <div key={entry.id} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-start gap-3">
                  <span
                    className={`font-mono font-semibold shrink-0 ${
                      entry.level === 'ERROR'
                        ? 'text-rose-700'
                        : entry.level === 'WARN'
                        ? 'text-amber-700'
                        : entry.level === 'SUCCESS'
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-slate-800">{entry.message}</span>
                </div>
                <span className="text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
