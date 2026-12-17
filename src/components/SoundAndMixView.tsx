import React, { useEffect, useState } from 'react';
import { RotateCw, Sliders, Volume2 } from 'lucide-react';
import type { ChapterInventoryItem, SoundDesignCue } from '../shared/types';

interface LicenseRecord {
  trackId: string;
  category: string;
  title: string;
  license: string;
  source: string;
  commercialUseAllowed: boolean;
  vocalsPresent: boolean;
}

interface Props {
  mode: 'sound' | 'mixing';
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  soundCues: SoundDesignCue[];
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onAutoSoundCues: (chNum: number) => Promise<void>;
  onSaveSoundCues: (chNum: number, cues: SoundDesignCue[]) => Promise<void>;
  onMixChapter: (chNum: number, opts: { enableSoundDesign: boolean; ambienceGainDb: number }) => Promise<void>;
}

export function SoundAndMixView({
  mode,
  chapters,
  selectedChapter,
  soundCues,
  isBusy,
  onSelectChapter,
  onAutoSoundCues,
  onSaveSoundCues,
  onMixChapter,
}: Props) {
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [enableSoundDesign, setEnableSoundDesign] = useState(true);
  const [ambienceGainDb, setAmbienceGainDb] = useState(-20);

  useEffect(() => {
    fetch('/api/music-licenses')
      .then((r) => r.json())
      .then((data: LicenseRecord[]) => setLicenses(data))
      .catch(() => {});
  }, []);

  const uploaded = chapters.filter((c) => c.paragraphCount > 0);
  const current = chapters.find((c) => c.chapterNumber === selectedChapter);

  if (mode === 'mixing') {
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Mixing & Mastering Studio</h1>
              <p className="text-sm text-slate-600">
                FFmpeg assembly preserving original segment WAVs, automatic dialogue ducking (-18 to -24 dB), loudnorm (-18 LUFS / -1 dBTP peak), exporting WAV master + 192kbps MP3.
              </p>
            </div>
            <select
              aria-label="Select chapter to mix"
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 pt-5">
            <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={enableSoundDesign}
                onChange={(e) => setEnableSoundDesign(e.target.checked)}
                className="rounded border-slate-300"
              />
              Include scene-aware CC0 ambient sound bed with sidechain dialogue ducking
            </label>

            <div>
              <label htmlFor="ambience-gain" className="block text-xs font-medium text-slate-700 mb-1">
                Background Ambience Level: <span className="font-mono tabular-nums">{ambienceGainDb} dB</span> (recommended -18 to -24 dB)
              </label>
              <input
                id="ambience-gain"
                type="range"
                min={-30}
                max={-14}
                step={1}
                value={ambienceGainDb}
                onChange={(e) => setAmbienceGainDb(Number.parseInt(e.target.value, 10))}
                className="w-full"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <div className="text-xs font-mono tabular-nums text-slate-600">
              Segments ready: {current?.completedSegments || 0} / {current?.segmentCount || 0} · Master WAV: {current?.hasMasterWav ? 'Exists' : 'Not mixed'}
            </div>
            <button
              type="button"
              disabled={isBusy || !current || current.segmentCount === 0 || current.completedSegments < current.segmentCount}
              onClick={() => onMixChapter(selectedChapter, { enableSoundDesign, ambienceGainDb })}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <Sliders className="w-4 h-4" />}
              Assemble & Master Chapter {selectedChapter}
            </button>
          </div>
        </section>

        {current?.hasMasterWav && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Mastered Chapter Audio Exports</h2>
            <audio controls src={`/api/audio/master/${selectedChapter}/mp3`} className="w-full" />
            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/audio/master/${selectedChapter}/wav?download=1`}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50"
              >
                Download WAV Master
              </a>
              <a
                href={`/api/audio/master/${selectedChapter}/mp3?download=1`}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                Download MP3 Listening Version
              </a>
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Scene-Aware Sound Design</h1>
          <p className="text-sm text-slate-600">
            Selective ambient beds and environmental cues synthesized locally under CC0 with documented licensing and automatic narration priority.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <select
            aria-label="Select chapter for sound design"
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
            onClick={() => onAutoSoundCues(selectedChapter)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4" />
            Plan Scene Cues
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Chapter {selectedChapter} Sound Cues ({soundCues.length})</h2>
        </div>
        {soundCues.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Generate the narration script first, then click “Plan Scene Cues”.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {soundCues.map((cue) => (
              <div key={cue.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">{cue.title}</div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {cue.category} · Start {cue.startSec}s · {cue.durationSec}s · Duck {cue.duckingDb}dB · {cue.license}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <audio controls src={`/api/audio/ambience/${cue.category}`} className="h-8 w-48" />
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cue.enabled}
                      onChange={(e) => {
                        const updated = soundCues.map((c) =>
                          c.id === cue.id ? { ...c, enabled: e.target.checked } : c
                        );
                        void onSaveSoundCues(selectedChapter, updated);
                      }}
                    />
                    Active
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Verified Audio License Registry</h2>
        </div>
        <div className="divide-y divide-slate-200">
          {licenses.map((lic) => (
            <div key={lic.trackId} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900">{lic.title}</span>
                <span className="text-slate-500 ml-2">({lic.category})</span>
              </div>
              <div className="text-slate-600 font-mono">{lic.license}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
