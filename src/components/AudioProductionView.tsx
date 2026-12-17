import React from 'react';
import { AudioLines, Play, RotateCw } from 'lucide-react';
import type { ChapterInventoryItem, NarrationSegment } from '../shared/types';

interface Props {
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  script: NarrationSegment[];
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onGenerateAudio: (chNum: number, opts?: { onlySegmentId?: string; maxSegmentsPerRun?: number }) => Promise<void>;
}

export function AudioProductionView({
  chapters,
  selectedChapter,
  script,
  isBusy,
  onSelectChapter,
  onGenerateAudio,
}: Props) {
  const uploaded = chapters.filter((c) => c.paragraphCount > 0);
  const doneCount = script.filter((s) => s.status === 'GENERATED' && s.audioFile).length;
  const failCount = script.filter((s) => s.status === 'FAILED').length;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Audio Production Queue</h1>
          <p className="text-sm text-slate-600">
            Segment-by-segment Gemini TTS speech generation with immediate disk checkpointing, idempotent resume, and automatic quota exhaustion guard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Select chapter for audio generation"
            value={selectedChapter}
            onChange={(e) => onSelectChapter(Number.parseInt(e.target.value, 10))}
            className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
          >
            {uploaded.map((c) => (
              <option key={c.chapterNumber} value={c.chapterNumber}>
                Ch {c.chapterNumber}: {c.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isBusy || script.length === 0}
            onClick={() => onGenerateAudio(selectedChapter, { maxSegmentsPerRun: 5 })}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Next 5 Segments
          </button>

          <button
            type="button"
            disabled={isBusy || script.length === 0}
            onClick={() => onGenerateAudio(selectedChapter)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
            Generate All Pending
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm font-medium text-slate-900 font-mono tabular-nums">
          Progress: {doneCount} / {script.length} segments generated · {failCount} failed
        </div>
        <div className="w-full sm:w-64 h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-slate-900 transition-all"
            style={{ width: `${script.length > 0 ? Math.round((doneCount / script.length) * 100) : 0}%` }}
          />
        </div>
      </section>

      {script.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          Generate the Narration Script for Chapter {selectedChapter} first before running TTS production.
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
            {script.map((seg) => (
              <div key={seg.segmentId} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {seg.segmentId} · {seg.speakerName} · {seg.emotion} · {seg.status}
                    {seg.durationSec > 0 ? ` · ${seg.durationSec}s` : ''}
                  </div>
                  <p className="text-sm text-slate-900">{seg.originalText}</p>
                  {seg.lastError && (
                    <p className="text-xs text-rose-700">{seg.lastError}</p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {seg.audioFile && seg.status === 'GENERATED' && (
                    <audio
                      controls
                      src={`/api/audio/segment/${selectedChapter}/${encodeURIComponent(seg.audioFile)}`}
                      className="h-8 w-56"
                    />
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onGenerateAudio(selectedChapter, { onlySegmentId: seg.segmentId })}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    {seg.status === 'GENERATED' ? 'Regenerate' : 'Generate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
