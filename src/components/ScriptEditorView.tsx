import React, { useState } from 'react';
import { FileText, RotateCw } from 'lucide-react';
import type { ChapterInventoryItem, CharacterProfile, NarrationSegment } from '../shared/types';

interface Props {
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  script: NarrationSegment[];
  characters: CharacterProfile[];
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onGenerateScript: (chNum: number) => Promise<void>;
  onUpdateSegment: (chNum: number, segmentId: string, patch: Partial<NarrationSegment>) => Promise<void>;
}

export function ScriptEditorView({
  chapters,
  selectedChapter,
  script,
  characters,
  isBusy,
  onSelectChapter,
  onGenerateScript,
  onUpdateSegment,
}: Props) {
  const [filterSpeaker, setFilterSpeaker] = useState<string>('ALL');
  const [onlyReview, setOnlyReview] = useState(false);

  const uploaded = chapters.filter((c) => c.paragraphCount > 0);
  const filtered = script.filter((s) => {
    if (filterSpeaker !== 'ALL' && s.speakerId !== filterSpeaker) return false;
    if (onlyReview && !s.needsReview) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Narration Script Editor</h1>
          <p className="text-sm text-slate-600">
            Original Amharic text is locked verbatim. Direct speaker attribution, emotional delivery, pause timing, and scene cues per segment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Select chapter for script editing"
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
            disabled={isBusy}
            onClick={() => onGenerateScript(selectedChapter)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Generate Narration Script
          </button>
        </div>
      </section>

      {script.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <h2 className="text-base font-semibold text-slate-900">No Narration Script Yet</h2>
          <p className="text-sm text-slate-600">
            Generate the narration script above to partition Chapter {selectedChapter} into speaker-attributed Amharic segments.
          </p>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <select
                aria-label="Filter segments by speaker"
                value={filterSpeaker}
                onChange={(e) => setFilterSpeaker(e.target.value)}
                className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="ALL">All Speakers ({script.length})</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.canonicalName}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyReview}
                  onChange={(e) => setOnlyReview(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Needs Review Only ({script.filter((s) => s.needsReview).length})
              </label>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Showing {filtered.length} of {script.length} segments
            </span>
          </div>

          <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
            {filtered.map((seg) => (
              <div key={seg.segmentId} className="p-4 space-y-3 hover:bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span>
                    {seg.segmentId} · {seg.paragraphId} · {seg.speechCategory}
                    {seg.needsReview ? ' · NEEDS REVIEW' : ''}
                  </span>
                  <span>
                    Pause {seg.pauseBeforeMs}ms / {seg.pauseAfterMs}ms · {seg.status}
                  </span>
                </div>

                <p className="text-base text-slate-900 leading-relaxed">{seg.originalText}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <select
                    aria-label={`Speaker for ${seg.segmentId}`}
                    value={seg.speakerId}
                    onChange={(e) => onUpdateSegment(selectedChapter, seg.segmentId, { speakerId: e.target.value, needsReview: false })}
                    className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>{c.canonicalName}</option>
                    ))}
                  </select>

                  <select
                    aria-label={`Emotion for ${seg.segmentId}`}
                    value={seg.emotion}
                    onChange={(e) => onUpdateSegment(selectedChapter, seg.segmentId, { emotion: e.target.value as NarrationSegment['emotion'] })}
                    className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {['neutral', 'suspense', 'nostalgia', 'restraint', 'confidence', 'determination', 'anxiety', 'affection', 'sarcasm', 'sadness', 'happiness', 'fear', 'anger', 'uncertainty', 'humour', 'silence'].map((em) => (
                      <option key={em} value={em}>{em}</option>
                    ))}
                  </select>

                  <select
                    aria-label={`Pace for ${seg.segmentId}`}
                    value={seg.pace}
                    onChange={(e) => onUpdateSegment(selectedChapter, seg.segmentId, { pace: e.target.value as NarrationSegment['pace'] })}
                    className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {['slow', 'measured', 'natural', 'urgent'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => onUpdateSegment(selectedChapter, seg.segmentId, { needsReview: !seg.needsReview })}
                    className={`h-8 px-2.5 text-xs font-medium rounded-md border whitespace-nowrap ${
                      seg.needsReview
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {seg.needsReview ? 'Mark Reviewed' : 'Flag Review'}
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
