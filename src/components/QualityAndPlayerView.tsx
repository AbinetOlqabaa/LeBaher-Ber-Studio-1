import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Pause, Play, RotateCw, SkipBack, SkipForward } from 'lucide-react';
import type { ChapterInventoryItem, NarrationSegment, QAReport } from '../shared/types';
import { formatDuration } from '../lib/i18n';
import { cacheAudioBlob, getCachedAudioBlob } from '../lib/indexedDbAudio';

interface Props {
  mode: 'qa' | 'player';
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  script: NarrationSegment[];
  qaReport: QAReport | null;
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onRunQA: (chNum: number, runTranscriptionCheck: boolean) => Promise<void>;
}

export function QualityAndPlayerView({
  mode,
  chapters,
  selectedChapter,
  script,
  qaReport,
  isBusy,
  onSelectChapter,
  onRunQA,
}: Props) {
  const [runTranscribe, setRunTranscribe] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioSrc, setAudioSrc] = useState<string>('');
  const [cachedLabel, setCachedLabel] = useState<string>('');

  const uploaded = chapters.filter((c) => c.paragraphCount > 0);
  const activeItem = chapters.find((c) => c.chapterNumber === selectedChapter);
  const playableChapters = chapters.filter((c) => c.hasListeningMp3 || c.hasMasterWav);
  const minChapterNum = chapters[0]?.chapterNumber ?? 0;
  const maxChapterNum = chapters[chapters.length - 1]?.chapterNumber ?? 61;

  useEffect(() => {
    if (mode !== 'player') return;
    if (!activeItem?.hasListeningMp3 && !activeItem?.hasMasterWav) {
      setAudioSrc('');
      return;
    }

    let revokedUrl: string | null = null;
    const cacheKey = `ch_${selectedChapter}_mp3`;
    const serverUrl = activeItem.hasListeningMp3
      ? `/api/audio/master/${selectedChapter}/mp3`
      : `/api/audio/master/${selectedChapter}/wav`;

    (async () => {
      try {
        const cached = await getCachedAudioBlob(cacheKey);
        if (cached) {
          revokedUrl = URL.createObjectURL(cached);
          setAudioSrc(revokedUrl);
          setCachedLabel('Loaded from IndexedDB offline cache');
          return;
        }
        setAudioSrc(serverUrl);
        setCachedLabel('Streaming from studio server');
        const resp = await fetch(serverUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          await cacheAudioBlob(cacheKey, blob);
          setCachedLabel('Cached in browser IndexedDB');
        }
      } catch {
        setAudioSrc(serverUrl);
      }
    })();

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [mode, selectedChapter, activeItem?.hasListeningMp3, activeItem?.hasMasterWav]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }

  function changeSpeed(rate: number) {
    setPlaybackRate(rate);
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }

  function handlePlaybackEnded() {
    setIsPlaying(false);
    if (!autoAdvance) return;
    const nextPlayable = playableChapters.find((c) => c.chapterNumber > selectedChapter);
    if (nextPlayable) {
      onSelectChapter(nextPlayable.chapterNumber);
    }
  }

  if (mode === 'player') {
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-slate-500">
                ለባሕር በር · {selectedChapter === 0 ? 'Prologue 00' : `Chapter ${selectedChapter}`} · {cachedLabel || 'Ready'}
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                {activeItem?.title || `Chapter ${selectedChapter}`}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Select chapter to play"
                value={selectedChapter}
                onChange={(e) => onSelectChapter(Number.parseInt(e.target.value, 10))}
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                {chapters.map((c) => (
                  <option key={c.chapterNumber} value={c.chapterNumber}>
                    {c.chapterNumber === 0 ? '00' : `Ch ${c.chapterNumber}`}: {c.title} {c.hasListeningMp3 ? '✓' : ''}
                  </option>
                ))}
              </select>

              {playableChapters.length > 0 && (
                <a
                  href="/api/book/audiobook-archive"
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Full Audiobook ZIP ({playableChapters.length})
                </a>
              )}
            </div>
          </div>

          {!audioSrc ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl space-y-2">
              <p className="text-sm font-medium text-slate-800">
                No mastered audio exported for {selectedChapter === 0 ? 'Prologue 00' : `Chapter ${selectedChapter}`} yet.
              </p>
              <p className="text-xs text-slate-500">
                Complete TTS segment generation and run Mixing & Mastering to listen here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <audio
                ref={audioRef}
                src={audioSrc}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onEnded={handlePlaybackEnded}
              />

              <div className="space-y-2">
                <input
                  type="range"
                  aria-label="Seek audiobook playback"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    const t = Number.parseFloat(e.target.value);
                    setCurrentTime(t);
                    if (audioRef.current) audioRef.current.currentTime = t;
                  }}
                  className="w-full"
                />
                <div className="flex justify-between text-xs font-mono tabular-nums text-slate-500">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(duration)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous chapter"
                    onClick={() => onSelectChapter(Math.max(minChapterNum, selectedChapter - 1))}
                    className="p-2.5 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause audiobook' : 'Play audiobook'}
                    onClick={togglePlay}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 text-sm font-medium"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isPlaying ? 'Pause' : 'Play Chapter'}
                  </button>
                  <button
                    type="button"
                    aria-label="Next chapter"
                    onClick={() => onSelectChapter(Math.min(maxChapterNum, selectedChapter + 1))}
                    className="p-2.5 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => setAutoAdvance(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Auto-advance chapters
                </label>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {[0.75, 1, 1.15, 1.25, 1.5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => changeSpeed(r)}
                      className={`px-2.5 py-1 text-xs font-mono rounded-md ${
                        playbackRate === r ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {activeItem?.hasMasterWav && (
                    <a
                      href={`/api/audio/master/${selectedChapter}/wav?download=1`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      WAV Master
                    </a>
                  )}
                  {activeItem?.hasListeningMp3 && (
                    <a
                      href={`/api/audio/master/${selectedChapter}/mp3?download=1`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      MP3
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Segment navigation */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Segment Navigator ({playableChapters.length} mastered chapters)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">{script.length} segments</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {script.map((seg) => (
              <div key={seg.segmentId} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500">
                    {seg.segmentId} · {seg.speakerName} · {seg.durationSec}s
                  </div>
                  <p className="text-slate-800 truncate">{seg.originalText}</p>
                </div>
                {seg.audioFile && (
                  <audio
                    controls
                    src={`/api/audio/segment/${selectedChapter}/${encodeURIComponent(seg.audioFile)}`}
                    className="h-8 w-44 shrink-0"
                  />
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // Quality Assurance View
  const checks = qaReport
    ? [
        { title: 'A. Manuscript Integrity', result: qaReport.manuscriptIntegrity },
        { title: 'B. Speaker Integrity', result: qaReport.speakerIntegrity },
        { title: 'C. Language Quality', result: qaReport.languageQuality },
        { title: 'D. Audio Quality (FFprobe)', result: qaReport.audioQuality },
        { title: 'E. Sound Design', result: qaReport.soundDesign },
      ]
    : [];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Automated Quality Assurance</h1>
          <p className="text-sm text-slate-600">
            Verifies verbatim manuscript preservation, speaker continuity, Amharic pronunciation flags, FFprobe WAV/MP3 integrity, and optional second-pass speech transcription.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Select chapter for QA"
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

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={runTranscribe}
              onChange={(e) => setRunTranscribe(e.target.checked)}
            />
            Run Gemini Transcribe Pass
          </label>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRunQA(selectedChapter, runTranscribe)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Run QA Verification
          </button>
        </div>
      </section>

      {!qaReport ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          No QA report generated for Chapter {selectedChapter} yet. Click “Run QA Verification” above.
        </section>
      ) : (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-slate-500">
                Checked {new Date(qaReport.checkedAt).toLocaleString()}
              </div>
              <div className="text-lg font-semibold text-slate-900">
                Result: {qaReport.recommendedStatus} ({qaReport.overallPassed ? 'All Checks Passed' : 'Attention Required'})
              </div>
            </div>
            <a
              href={`/api/chapters/${selectedChapter}/report`}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download Quality Report
            </a>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {checks.map((c) => (
              <section key={c.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">{c.title}</h2>
                  <span className={`text-xs font-mono font-semibold ${c.result.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {c.result.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{c.result.summary}</p>
                {c.result.details.length > 0 && (
                  <ul className="text-xs text-rose-700 list-disc pl-4 space-y-1">
                    {c.result.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {qaReport.transcriptionPass && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Independent Transcription Verification ({qaReport.transcriptionPass.model})
              </h2>
              {qaReport.transcriptionPass.skippedReason ? (
                <p className="text-xs text-amber-800">{qaReport.transcriptionPass.skippedReason}</p>
              ) : (
                <p className="text-sm text-slate-800">
                  Transcript excerpt: {qaReport.transcriptionPass.transcriptExcerpt}
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
