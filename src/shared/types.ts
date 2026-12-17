export type ChapterStatus =
  | 'NOT_STARTED'
  | 'INGESTED'
  | 'ANALYZED'
  | 'VOICE_MAPPED'
  | 'SCRIPT_READY'
  | 'AUDIO_GENERATING'
  | 'AUDIO_GENERATED'
  | 'MIXING'
  | 'QA_PENDING'
  | 'QA_FAILED'
  | 'NEEDS_REVIEW'
  | 'VERIFIED'
  | 'EXPORTED';

export type LanguageMode = 'en' | 'am' | 'bilingual';

export type SpeechCategory =
  | 'MAIN_NARRATOR'
  | 'DIRECT_DIALOGUE'
  | 'INTERNAL_THOUGHT'
  | 'QUOTED_SPEECH'
  | 'NARRATED_DIALOGUE'
  | 'NONVERBAL_SOUND'
  | 'SYSTEM_MESSAGE';

export type EmotionLabel =
  | 'neutral'
  | 'happiness'
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'anxiety'
  | 'suspense'
  | 'nostalgia'
  | 'affection'
  | 'sarcasm'
  | 'confidence'
  | 'uncertainty'
  | 'determination'
  | 'humour'
  | 'restraint'
  | 'silence';

export type MusicCategory =
  | 'suspense'
  | 'mystery'
  | 'reflection'
  | 'sadness'
  | 'romance'
  | 'historical'
  | 'adventure'
  | 'tension'
  | 'resolution'
  | 'neutral_ambience';

export type SoundEffectCategory =
  | 'wind'
  | 'rain'
  | 'ocean_waves'
  | 'footsteps'
  | 'vehicle_engine'
  | 'traffic'
  | 'room_ambience'
  | 'machinery'
  | 'electronic_equipment'
  | 'silence';

export interface ParagraphRecord {
  paragraphId: string;
  index: number;
  text: string;
  checksum: string;
}

export interface ChapterInventoryItem {
  id: string;
  chapterNumber: number;
  title: string;
  status: ChapterStatus;
  checksum: string;
  sourceFormat: 'PDF' | 'DOCX' | 'TXT' | 'ZIP' | 'MISSING';
  originalFileName: string | null;
  paragraphCount: number;
  wordCount: number;
  segmentCount: number;
  completedSegments: number;
  failedSegments: number;
  durationSec: number;
  hasMasterWav: boolean;
  hasListeningMp3: boolean;
  needsReviewCount: number;
  lastUpdated: string;
  notes?: string;
}

export interface SceneAnalysis {
  sceneId: string;
  title: string;
  paragraphRange: [number, number];
  timeContext: string;
  locationContext: string;
  isFlashback: boolean;
  narrativeFocus: string;
  dominantEmotion: EmotionLabel;
  musicCategory: MusicCategory;
  environmentalSounds: SoundEffectCategory[];
  acoustics: 'outdoor_open' | 'vehicle_cabin' | 'coastal_night' | 'concrete_server_room' | 'indoor_quiet';
}

export interface CharacterDetection {
  name: string;
  role: string;
  gender: string;
  explicitAge: string | null;
  estimatedAge: string | null;
  isInference: boolean;
  evidenceParagraphs: string[];
  personalityNotes: string[];
  emotionalTendencies: string[];
  speakingHabits: string[];
  regionalCharacteristics: string | null;
}

export interface AmbiguousFlag {
  paragraphId: string;
  excerpt: string;
  reason: string;
  resolved: boolean;
}

export interface ChapterAnalysis {
  chapterNumber: number;
  chapterTitle: string;
  narrativePerspective: string;
  mainNarratorDescription: string;
  scenes: SceneAnalysis[];
  charactersDetected: CharacterDetection[];
  emotionsDetected: EmotionLabel[];
  environmentalCues: {
    paragraphId: string;
    category: SoundEffectCategory;
    description: string;
  }[];
  ambiguousSegments: AmbiguousFlag[];
  analyzedAt: string;
  modelUsed: string;
}

export interface CharacterProfile {
  id: string;
  characterCode: string;
  canonicalName: string;
  alternativeSpellings: string[];
  gender: string;
  age: string;
  ageIsInference: boolean;
  personality: string;
  background: string;
  relationships: string;
  speechCharacteristics: string;
  voiceId: string;
  pitch: string;
  vocalTexture: string;
  speakingSpeed: number;
  accent: string;
  emotionalRange: string;
  pronunciationNotes: string;
  consistencyRules: string;
  isNarrator: boolean;
  provisional: boolean;
  sourceChapters: number[];
}

export interface NarrationSegment {
  segmentId: string;
  chapterNumber: number;
  paragraphId: string;
  orderIndex: number;
  originalText: string;
  speakerId: string;
  speakerName: string;
  speechCategory: SpeechCategory;
  emotion: EmotionLabel;
  emotionalIntensity: 'low' | 'medium' | 'high';
  vocalDelivery: string;
  pace: 'slow' | 'measured' | 'natural' | 'urgent';
  pitchDirection: string;
  pronunciationNotes: string;
  pauseBeforeMs: number;
  pauseAfterMs: number;
  sceneContext: string;
  backgroundAmbience: MusicCategory | 'none';
  soundEffectCue: SoundEffectCategory | 'none';
  status: 'PENDING' | 'GENERATED' | 'FAILED' | 'NEEDS_REVIEW';
  audioFile: string | null;
  durationSec: number;
  retryCount: number;
  lastError: string | null;
  needsReview: boolean;
}

export interface PronunciationEntry {
  id: string;
  term: string;
  category: 'CHARACTER_NAME' | 'PLACE_NAME' | 'TECHNICAL' | 'LITERARY' | 'ACRONYM' | 'FOREIGN_WORD';
  phoneticGuide: string;
  notes: string;
  uncertain: boolean;
  sourceChapters: number[];
}

export interface SoundDesignCue {
  id: string;
  chapterNumber: number;
  sceneId: string;
  category: SoundEffectCategory | MusicCategory;
  title: string;
  description: string;
  fileName: string;
  license: string;
  gainDb: number;
  duckingDb: number;
  fadeInMs: number;
  fadeOutMs: number;
  startSec: number;
  durationSec: number;
  enabled: boolean;
}

export interface QACheckResult {
  passed: boolean;
  summary: string;
  details: string[];
}

export interface QAReport {
  chapterNumber: number;
  checkedAt: string;
  overallPassed: boolean;
  recommendedStatus: ChapterStatus;
  manuscriptIntegrity: QACheckResult;
  speakerIntegrity: QACheckResult;
  languageQuality: QACheckResult;
  audioQuality: QACheckResult;
  soundDesign: QACheckResult;
  transcriptionPass?: {
    model: string;
    transcriptExcerpt: string;
    discrepancies: string[];
    skippedReason?: string;
  };
}

export interface VoiceTestSample {
  id: string;
  label: string;
  category: string;
  speakerId: string;
  voiceId: string;
  model: string;
  text: string;
  styleInstruction: string;
  audioUrl: string | null;
  durationSec: number;
  createdAt: string;
  status: 'READY' | 'ERROR';
  error?: string;
}

export interface ModelConfiguration {
  textModel: string;
  ttsModel: string;
  ttsFallbackModel: string;
  transcriptionModel: string;
  availableModels: {
    id: string;
    role: 'text' | 'tts' | 'transcription';
    available: boolean;
    note: string;
  }[];
  quotaStatus: 'AVAILABLE' | 'RATE_LIMITED' | 'EXHAUSTED' | 'UNKNOWN';
  lastError: string | null;
  lastCheckedAt: string;
}

export interface ProcessingHistoryEntry {
  id: string;
  timestamp: string;
  phase: string;
  chapterNumber: number | null;
  segmentId: string | null;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  message: string;
}

export interface AudioInventoryItem {
  id: string;
  chapterNumber: number;
  segmentId: string | null;
  type: 'SEGMENT_WAV' | 'MASTER_WAV' | 'LISTENING_MP3' | 'VOICE_TEST_WAV' | 'AMBIENCE_WAV';
  fileName: string;
  sizeBytes: number;
  durationSec: number;
  sampleRate: number;
  truePeakDbtp: number | null;
  createdAt: string;
}

export interface ProjectState {
  projectId: string;
  title: string;
  totalChapters: number;
  languageMode: LanguageMode;
  currentPhase: string;
  currentTask: string;
  isAutonomousRunning: boolean;
  lastCheckpointAt: string;
  lastCompletedSegmentId: string | null;
  totalAudioDurationSec: number;
  totalStorageBytes: number;
  pendingTasksCount: number;
  failedSegmentsCount: number;
  quotaRecoveryMessage: string | null;
}

export interface StudioBundle {
  project: ProjectState;
  models: ModelConfiguration;
  chapters: ChapterInventoryItem[];
  characters: CharacterProfile[];
  pronunciations: PronunciationEntry[];
  history: ProcessingHistoryEntry[];
  audioInventory: AudioInventoryItem[];
  voiceTests: VoiceTestSample[];
}
