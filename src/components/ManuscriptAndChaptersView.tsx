import React, { useState } from 'react';
import { FileUp, RefreshCw, Search } from 'lucide-react';
import type { ChapterInventoryItem, ParagraphRecord } from '../shared/types';
import { formatDuration } from '../lib/i18n';

interface Props {
  mode: 'manuscripts' | 'chapters';
  chapters: ChapterInventoryItem[];
  selectedChapter: number;
  selectedParagraphs: ParagraphRecord[];
  isBusy: boolean;
  onSelectChapter: (chNum: number) => void;
  onUploadFiles: (files: FileList, forcedChapterNumber?: number) => Promise<void>;
  onSyncWorkspace: () => Promise<void>;
  onNavigateAnalysis: () => void;
}

export function ManuscriptAndChaptersView({
  mode,
  chapters,
  selectedChapter,
  selectedParagraphs,
  isBusy,
  onSelectChapter,
  onUploadFiles,
  onSyncWorkspace,
  onNavigateAnalysis,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UPLOADED' | 'MISSING' | 'VERIFIED'>('ALL');
  const [targetChapter, setTargetChapter] = useState<string>('');
  const [uploadResults, setUploadResults] = useState<Array<{ fileName: string; status: string; message: string }>>([]);

  const missingNumbers = chapters.filter((c) => c.sourceFormat === 'MISSING').map((c) => c.chapterNumber);
  const totalWords = chapters.reduce((acc, c) => acc + (c.wordCount || 0), 0);
  const activeItem = chapters.find((c) => c.chapterNumber === selectedChapter);

  const filteredChapters = chapters.filter((c) => {
    if (statusFilter === 'UPLOADED' && c.sourceFormat === 'MISSING') return false;
    if (statusFilter === 'MISSING' && c.sourceFormat !== 'MISSING') return false;
    if (statusFilter === 'VERIFIED' && c.status !== 'VERIFIED' && c.status !== 'EXPORTED') return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        String(c.chapterNumber).includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return;
    const forced = targetChapter !== '' ? Number.parseInt(targetChapter, 10) : undefined;
    try {
      await onUploadFiles(e.target.files, forced);
      setUploadResults([{ fileName: `${e.target.files.length} file(s)`, status: 'COMPLETE', message: 'Upload processed and chapter inventory updated.' }]);
    } catch (err) {
      setUploadResults([{ fileName: 'Upload', status: 'ERROR', message: err instanceof Error ? err.message : String(err) }]);
    }
    e.target.value = '';
  }

  return (
    <div className="space-y-6">
      {mode === 'manuscripts' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Manuscript Ingestion Library</h1>
              <p className="text-sm text-slate-600">
                Upload or sync chapter files in PDF, DOCX, TXT, or ZIP. Amharic Unicode, paragraph order, and SHA-256 checksums are preserved verbatim; original files are archived separately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                {chapters.length - missingNumbers.length} / {chapters.length} Sections · {totalWords.toLocaleString()} Words
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={onSyncWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                Sync /manuscripts Folder
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="forced-chapter-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Section (Optional auto-detect override)
              </label>
              <select
                id="forced-chapter-select"
                value={targetChapter}
                onChange={(e) => setTargetChapter(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="">Auto-detect from Amharic header / filename</option>
                {chapters.map((c) => (
                  <option key={c.chapterNumber} value={c.chapterNumber}>
                    {c.chapterNumber === 0 ? '00 (መቅድም)' : `Chapter ${c.chapterNumber}`} — {c.sourceFormat === 'MISSING' ? 'Missing' : c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="manuscript-file-input"
                className="flex items-center justify-center gap-3 h-10 px-4 border border-dashed border-slate-400 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer text-sm font-medium text-slate-800 transition-colors"
              >
                <FileUp className="w-4 h-4" />
                <span>{isBusy ? 'Processing manuscript files…' : 'Select PDF, DOCX, TXT, or ZIP Chapter Files'}</span>
              </label>
              <input
                id="manuscript-file-input"
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.zip"
                disabled={isBusy}
                onChange={handleFileChange}
                className="sr-only"
              />
            </div>
          </div>

          {uploadResults.length > 0 && (
            <div className="border-t border-slate-200 pt-3 space-y-1 text-xs text-slate-700">
              {uploadResults.map((r, i) => (
                <div key={i}>
                  <span className="font-mono font-semibold">{r.status}</span> · {r.fileName} — {r.message}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 text-xs text-slate-600">
            <span className="font-medium text-slate-900">Missing sections ({missingNumbers.length}): </span>
            <span className="font-mono">
              {missingNumbers.length === 0 ? `None — all ${chapters.length} novel sections are ingested!` : missingNumbers.join(', ')}
            </span>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Chapter Table */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chapter number, Amharic title, or status…"
                aria-label="Search chapters"
                className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              {(['ALL', 'UPLOADED', 'MISSING', 'VERIFIED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Ch</th>
                  <th className="py-2.5 px-4 font-medium">Title</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Words</th>
                  <th className="py-2.5 px-4 font-medium text-right">Audio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredChapters.map((ch) => {
                  const isSel = ch.chapterNumber === selectedChapter;
                  return (
                    <tr
                      key={ch.id}
                      onClick={() => onSelectChapter(ch.chapterNumber)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900">
                        {String(ch.chapterNumber).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 truncate max-w-[220px]">{ch.title}</div>
                        <div className="text-xs text-slate-400 font-mono">
                          {ch.sourceFormat}{ch.checksum ? ` · ${ch.checksum.slice(0, 8)}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {ch.status}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {ch.wordCount > 0 ? ch.wordCount.toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {ch.durationSec > 0 ? formatDuration(ch.durationSec) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Selected Chapter Text Preview (Verbatim) */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Chapter {activeItem?.chapterNumber} · {activeItem?.sourceFormat}
              </div>
              <h2 className="text-lg font-semibold text-slate-900">{activeItem?.title}</h2>
            </div>
            {activeItem && activeItem.paragraphCount > 0 && (
              <button
                type="button"
                onClick={onNavigateAnalysis}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Open Analysis
              </button>
            )}
          </div>

          {selectedParagraphs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">Chapter {selectedChapter} is not uploaded yet</p>
              <p className="text-xs text-slate-500">
                Upload this chapter in PDF, DOCX, TXT, or ZIP format above without restarting the project.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {selectedParagraphs.map((p) => (
                <div key={p.paragraphId} className="text-sm text-slate-800 leading-relaxed">
                  <span className="font-mono text-[11px] text-slate-400 mr-2 select-none">{p.paragraphId}</span>
                  <span>{p.text}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
