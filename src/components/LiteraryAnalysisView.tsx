import React from 'react';
import { RotateCw, Sparkles } from 'lucide-react';
import type { ChapterAnalysis, ChapterInventoryItem } from '../shared/types';

interface Props {
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  analysis: ChapterAnalysis | null;
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onRunAnalysis: (chNum: number) => Promise<void>;
}

export function LiteraryAnalysisView({
  chapters,
  selectedChapter,
  analysis,
  isBusy,
  onSelectChapter,
  onRunAnalysis,
}: Props) {
  const uploaded = chapters.filter((c) => c.paragraphCount > 0);
  const current = chapters.find((c) => c.chapterNumber === selectedChapter);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Literary Intelligence Engine</h1>
          <p className="text-sm text-slate-600">
            Narrative structure, scene boundaries, character evidence (explicit facts vs. inferences), emotional arcs, and environmental audio cues.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select
            aria-label="Select chapter for literary analysis"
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
            disabled={isBusy || !current || current.paragraphCount === 0}
            onClick={() => onRunAnalysis(selectedChapter)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Analyze with Gemini
          </button>
        </div>
      </section>

      {!analysis ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            No Literary Analysis Generated for Chapter {selectedChapter} Yet
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Click “Analyze with Gemini” to run deep Amharic structural, character, emotional, and acoustic analysis before generating narration scripts.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
            <div className="text-xs font-mono text-slate-500">
              Model: {analysis.modelUsed} · Analyzed {new Date(analysis.analyzedAt).toLocaleString()}
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Narrative Perspective: {analysis.narrativePerspective}
            </h2>
            <p className="text-sm text-slate-700">{analysis.mainNarratorDescription}</p>
            <div className="pt-2 text-xs text-slate-600">
              Emotions detected: {analysis.emotionsDetected.join(' · ')}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Scene Breakdown ({analysis.scenes.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              {analysis.scenes.map((scene) => (
                <div key={scene.sceneId} className="p-5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{scene.title}</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      Paragraphs {scene.paragraphRange[0]}–{scene.paragraphRange[1]} · {scene.acoustics}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {scene.locationContext} · {scene.timeContext} · Emotion: {scene.dominantEmotion} · Music: {scene.musicCategory}
                    {scene.isFlashback ? ' · Flashback' : ''}
                  </div>
                  {scene.environmentalSounds.length > 0 && (
                    <div className="text-xs text-slate-500">
                      Environmental cues: {scene.environmentalSounds.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">Characters Detected</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {analysis.charactersDetected.map((c, idx) => (
                  <div key={idx} className="p-5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                      <span className="text-xs font-mono text-slate-500">
                        {c.gender} · {c.isInference ? 'Inference' : 'Explicit Fact'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{c.role}</p>
                    <p className="text-xs text-slate-500">
                      Evidence: {c.evidenceParagraphs.join(', ')}
                      {c.explicitAge ? ` · Age: ${c.explicitAge}` : c.estimatedAge ? ` · Est. age: ${c.estimatedAge}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Environmental Cues & Ambiguities
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {analysis.environmentalCues.map((e, idx) => (
                  <div key={idx} className="px-5 py-3 text-xs text-slate-700">
                    <span className="font-mono text-slate-500 mr-2">{e.paragraphId}</span>
                    <span className="font-semibold">{e.category}:</span> {e.description}
                  </div>
                ))}
                {analysis.ambiguousSegments.map((a, idx) => (
                  <div key={`amb_${idx}`} className="px-5 py-3 text-xs bg-amber-50/70 text-amber-950">
                    <span className="font-mono mr-2">{a.paragraphId}</span>
                    <span className="font-semibold">Flagged Ambiguity:</span> {a.reason} — “{a.excerpt}”
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
