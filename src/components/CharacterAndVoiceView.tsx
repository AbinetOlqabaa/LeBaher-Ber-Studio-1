import React, { useEffect, useState } from 'react';
import { Mic, Plus, RotateCw, Volume2 } from 'lucide-react';
import type { CharacterProfile, VoiceTestSample } from '../shared/types';

interface VoicePassage {
  id: string;
  label: string;
  category: string;
  speakerId: string;
  defaultVoice: string;
  text: string;
  styleInstruction: string;
}

interface VoiceOption {
  id: string;
  label: string;
  description: string;
}

interface Props {
  mode: 'characters' | 'voices';
  characters: CharacterProfile[];
  voiceTests: VoiceTestSample[];
  ttsModel: string;
  ttsFallbackModel: string;
  isBusy: boolean;
  onUpdateCharacter: (char: CharacterProfile) => Promise<void>;
  onAddCharacter: (payload: Partial<CharacterProfile>) => Promise<void>;
  onRunAudition: (params: { passageId: string; voiceId: string; model: string; customText?: string }) => Promise<void>;
}

export function CharacterAndVoiceView({
  mode,
  characters,
  voiceTests,
  ttsModel,
  ttsFallbackModel,
  isBusy,
  onUpdateCharacter,
  onAddCharacter,
  onRunAudition,
}: Props) {
  const [passages, setPassages] = useState<VoicePassage[]>([]);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [selectedPassageId, setSelectedPassageId] = useState('vt_narrator_desc');
  const [selectedVoiceId, setSelectedVoiceId] = useState('Charon');
  const [selectedModel, setSelectedModel] = useState(ttsModel);
  const [customText, setCustomText] = useState('');
  const [newCharName, setNewCharName] = useState('');
  const [newCharGender, setNewCharGender] = useState('Male');
  const [newCharVoice, setNewCharVoice] = useState('Puck');

  useEffect(() => {
    fetch('/api/voice-studio/passages')
      .then((r) => r.json())
      .then((data: { passages?: VoicePassage[]; voices?: VoiceOption[] }) => {
        if (data.passages) setPassages(data.passages);
        if (data.voices) setVoices(data.voices);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSelectedModel(ttsModel);
  }, [ttsModel]);

  async function handleCreateChar(e: React.FormEvent) {
    e.preventDefault();
    if (!newCharName.trim()) return;
    await onAddCharacter({
      canonicalName: newCharName.trim(),
      gender: newCharGender,
      voiceId: newCharVoice,
    });
    setNewCharName('');
  }

  if (mode === 'voices') {
    const activePassage = passages.find((p) => p.id === selectedPassageId);
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Voice Calibration Studio (Chapter 5 Pilot)</h1>
            <p className="text-sm text-slate-600">
              Audition candidate Gemini TTS voices across the 7 Chapter Five calibration passages before locking production voice identities for all 61 chapters.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="vt-passage" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pilot Test Passage
              </label>
              <select
                id="vt-passage"
                value={selectedPassageId}
                onChange={(e) => {
                  const p = passages.find((x) => x.id === e.target.value);
                  setSelectedPassageId(e.target.value);
                  if (p) setSelectedVoiceId(p.defaultVoice);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                {passages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} · {p.category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="vt-voice" className="block text-xs font-medium text-slate-700 mb-1.5">
                Candidate Gemini Voice
              </label>
              <select
                id="vt-voice"
                value={selectedVoiceId}
                onChange={(e) => setSelectedVoiceId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="vt-model" className="block text-xs font-medium text-slate-700 mb-1.5">
                TTS Model Comparison
              </label>
              <select
                id="vt-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value={ttsModel}>{ttsModel} (Flagship)</option>
                <option value={ttsFallbackModel}>{ttsFallbackModel} (High-Efficiency)</option>
              </select>
            </div>
          </div>

          {activePassage && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="text-xs text-slate-500">
                Direction: {activePassage.styleInstruction}
              </div>
              <p className="text-base text-slate-900 leading-relaxed">{activePassage.text}</p>
            </div>
          )}

          <div>
            <label htmlFor="vt-custom" className="block text-xs font-medium text-slate-700 mb-1.5">
              Optional Custom Amharic Audition Line
            </label>
            <textarea
              id="vt-custom"
              rows={2}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Leave blank to use the selected Chapter 5 passage above…"
              className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="text-xs text-slate-500">
              {voices.find((v) => v.id === selectedVoiceId)?.description}
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onRunAudition({
                  passageId: selectedPassageId,
                  voiceId: selectedVoiceId,
                  model: selectedModel,
                  customText,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isBusy ? <RotateCw className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
              Generate Voice Audition
            </button>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recorded Audition Comparisons</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">{voiceTests.length} samples</span>
          </div>
          {voiceTests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No auditions recorded yet. Generate voice samples above to compare Amharic pronunciation and register.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {voiceTests.map((vt) => (
                <div key={vt.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="text-xs font-mono text-slate-500">
                      {vt.label} · Voice: {vt.voiceId} · {vt.model} · {vt.durationSec}s
                    </div>
                    <p className="text-sm text-slate-900">{vt.text}</p>
                  </div>
                  {vt.audioUrl && (
                    <audio controls src={vt.audioUrl} className="h-9 w-full md:w-72 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Character Bible View
  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">Master Character & Voice Bible</h1>
          <p className="text-sm text-slate-600">
            Permanent speaker identities across all 61 chapters. Chapter 5 provisional profiles update progressively as additional chapters are analyzed.
          </p>
        </div>

        <form onSubmit={handleCreateChar} className="flex flex-wrap sm:flex-nowrap items-end gap-2 shrink-0">
          <div>
            <label htmlFor="new-char-name" className="block text-xs text-slate-600 mb-1">
              Add Character
            </label>
            <input
              id="new-char-name"
              type="text"
              value={newCharName}
              onChange={(e) => setNewCharName(e.target.value)}
              placeholder="Amharic name…"
              className="h-9 w-44 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            aria-label="New character gender"
            value={newCharGender}
            onChange={(e) => setNewCharGender(e.target.value)}
            className="h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Neutral">Neutral</option>
          </select>
          <select
            aria-label="New character voice"
            value={newCharVoice}
            onChange={(e) => setNewCharVoice(e.target.value)}
            className="h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {characters.map((char) => (
          <section key={char.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {char.characterCode} · {char.gender} · {char.provisional ? 'Provisional' : 'Confirmed'}
                </div>
                <h2 className="text-lg font-semibold text-slate-900">{char.canonicalName}</h2>
              </div>
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-slate-400" />
                <select
                  aria-label={`Voice identity for ${char.canonicalName}`}
                  value={char.voiceId}
                  onChange={(e) => onUpdateCharacter({ ...char, voiceId: e.target.value })}
                  className="h-8 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  {['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'].map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500">Age: </span>
                <span className="text-slate-800">{char.age}</span>
              </div>
              <div>
                <span className="text-slate-500">Pitch: </span>
                <span className="text-slate-800">{char.pitch}</span>
              </div>
              <div>
                <span className="text-slate-500">Speed: </span>
                <span className="font-mono tabular-nums text-slate-800">{char.speakingSpeed}x</span>
              </div>
              <div>
                <span className="text-slate-500">Texture: </span>
                <span className="text-slate-800">{char.vocalTexture}</span>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              <span className="font-medium text-slate-900">Personality & Style:</span> {char.personality} {char.speechCharacteristics}
            </p>
            <p className="text-xs text-slate-500">
              <span className="font-medium text-slate-700">Consistency Rule:</span> {char.consistencyRules}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
