import { ai, classifyGeminiError, withRetry } from './geminiClient';
import {
  appendHistory,
  getChapterInventory,
  getCharacterBible,
  getModelConfig,
  getProjectState,
  getPronunciations,
  saveChapterAnalysis,
  saveChapterInventory,
  saveChapterScript,
  saveCharacterBible,
  saveModelConfig,
  saveProjectState,
} from './projectStore';
import { segmentParagraphForTTS, verifyManuscriptIntegrity } from '../../src/shared/manuscriptUtils';
import type {
  ChapterAnalysis,
  CharacterProfile,
  EmotionLabel,
  MusicCategory,
  NarrationSegment,
  ParagraphRecord,
  PronunciationEntry,
  SoundEffectCategory,
  SpeechCategory,
} from '../../src/shared/types';

function updateQuotaStateFromError(err: unknown): never {
  const classified = classifyGeminiError(err);
  const models = getModelConfig();
  const state = getProjectState();
  if (classified.isQuotaExhausted) {
    models.quotaStatus = 'EXHAUSTED';
    models.lastError = classified.message;
    state.quotaRecoveryMessage =
      'Gemini API quota exhausted. Production paused at last saved checkpoint. Export your portable project ZIP and resume once quota resets or on another authorized account.';
  } else if (classified.isTemporaryRateLimit) {
    models.quotaStatus = 'RATE_LIMITED';
    models.lastError = classified.message;
  } else {
    models.lastError = classified.message;
  }
  models.lastCheckedAt = new Date().toISOString();
  saveModelConfig(models);
  saveProjectState(state);
  throw err;
}

/**
 * Splits an Amharic paragraph into alternating narration and direct-dialogue spans
 * so author prose is preserved 100% verbatim while speakers switch accurately at quotes.
 */
export function splitQuoteSpansPreservingText(paragraphText: string): { text: string; isQuoted: boolean }[] {
  const quoteRegex = /(“[^”]+”|«[^»]+»|"[^"]+")/g;
  const parts: { text: string; isQuoted: boolean }[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = quoteRegex.exec(paragraphText)) !== null) {
    if (match.index > lastIndex) {
      const before = paragraphText.slice(lastIndex, match.index).trim();
      if (before) parts.push({ text: before, isQuoted: false });
    }
    const quoted = match[0].trim();
    if (quoted) parts.push({ text: quoted, isQuoted: true });
    lastIndex = quoteRegex.lastIndex;
  }

  if (lastIndex < paragraphText.length) {
    const after = paragraphText.slice(lastIndex).trim();
    if (after) parts.push({ text: after, isQuoted: false });
  }

  return parts.length > 0 ? parts : [{ text: paragraphText.trim(), isQuoted: false }];
}

export async function analyzeChapterWithGemini(
  chapterNumber: number,
  title: string,
  paragraphs: ParagraphRecord[]
): Promise<ChapterAnalysis> {
  const models = getModelConfig();
  const characters = getCharacterBible();

  const numberedText = paragraphs
    .map((p) => `[${p.paragraphId}] ${p.text}`)
    .join('\n\n');

  const knownCharsSummary = characters
    .map((c) => `${c.id}: ${c.canonicalName} (${c.gender})`)
    .join('; ');

  const prompt = `Analyze Chapter ${chapterNumber} ("${title}") of the Amharic literary novel "ለባሕር በር".
Do NOT translate, rewrite, or invent facts not present in the paragraphs below. Distinguish explicit textual facts from inferences.
Known character registry: ${knownCharsSummary}

Manuscript paragraphs (with IDs):
${numberedText}

Return structured JSON matching the schema with:
1. narrativePerspective & mainNarratorDescription
2. scenes (sceneId, title, paragraphRange [start1Based, end1Based], timeContext, locationContext, isFlashback, narrativeFocus, dominantEmotion, musicCategory, environmentalSounds, acoustics)
3. charactersDetected (only characters who actually appear or are named in this chapter, with evidenceParagraphs)
4. emotionsDetected
5. environmentalCues (weather, vehicle, ocean waves, footsteps, machinery, electronic equipment, wind, silence, etc. tied to paragraphId)
6. ambiguousSegments (any dialogue or reference where speaker identity is genuinely ambiguous).`;

  try {
    const interaction = await withRetry(
      () =>
        ai.interactions.create({
          model: models.textModel,
          input: prompt,
          system_instruction:
            'You are a computational linguistics and Amharic literary analysis engine. Cite exact paragraphIds. Never invent character ages, biographies, or dialogue absent from the text.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                narrativePerspective: { type: 'string' },
                mainNarratorDescription: { type: 'string' },
                scenes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      sceneId: { type: 'string' },
                      title: { type: 'string' },
                      startParagraphIndex: { type: 'integer' },
                      endParagraphIndex: { type: 'integer' },
                      timeContext: { type: 'string' },
                      locationContext: { type: 'string' },
                      isFlashback: { type: 'boolean' },
                      narrativeFocus: { type: 'string' },
                      dominantEmotion: { type: 'string' },
                      musicCategory: { type: 'string' },
                      environmentalSounds: { type: 'array', items: { type: 'string' } },
                      acoustics: { type: 'string' },
                    },
                    required: ['sceneId', 'title', 'startParagraphIndex', 'endParagraphIndex', 'timeContext', 'locationContext', 'dominantEmotion', 'musicCategory'],
                  },
                },
                charactersDetected: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      role: { type: 'string' },
                      gender: { type: 'string' },
                      explicitAge: { type: 'string' },
                      estimatedAge: { type: 'string' },
                      isInference: { type: 'boolean' },
                      evidenceParagraphs: { type: 'array', items: { type: 'string' } },
                      personalityNotes: { type: 'array', items: { type: 'string' } },
                      emotionalTendencies: { type: 'array', items: { type: 'string' } },
                      speakingHabits: { type: 'array', items: { type: 'string' } },
                      regionalCharacteristics: { type: 'string' },
                    },
                    required: ['name', 'role', 'gender', 'isInference', 'evidenceParagraphs'],
                  },
                },
                emotionsDetected: { type: 'array', items: { type: 'string' } },
                environmentalCues: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      paragraphId: { type: 'string' },
                      category: { type: 'string' },
                      description: { type: 'string' },
                    },
                    required: ['paragraphId', 'category', 'description'],
                  },
                },
                ambiguousSegments: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      paragraphId: { type: 'string' },
                      excerpt: { type: 'string' },
                      reason: { type: 'string' },
                    },
                    required: ['paragraphId', 'excerpt', 'reason'],
                  },
                },
              },
              required: ['narrativePerspective', 'mainNarratorDescription', 'scenes', 'charactersDetected', 'emotionsDetected', 'environmentalCues', 'ambiguousSegments'],
            },
          },
        }),
      {
        onRetry: (attempt, delayMs) => {
          appendHistory({
            phase: 'PHASE 3: Literary Analysis',
            chapterNumber,
            segmentId: null,
            level: 'WARN',
            message: `Temporary API rate limit during analysis; retry ${attempt} in ${delayMs}ms.`,
          });
        },
      }
    );

    const parsed = JSON.parse(interaction.output_text || '{}') as {
      narrativePerspective?: string;
      mainNarratorDescription?: string;
      scenes?: Array<{
        sceneId: string;
        title: string;
        startParagraphIndex: number;
        endParagraphIndex: number;
        timeContext: string;
        locationContext: string;
        isFlashback?: boolean;
        narrativeFocus?: string;
        dominantEmotion: string;
        musicCategory: string;
        environmentalSounds?: string[];
        acoustics?: string;
      }>;
      charactersDetected?: Array<{
        name: string;
        role: string;
        gender: string;
        explicitAge?: string;
        estimatedAge?: string;
        isInference: boolean;
        evidenceParagraphs: string[];
        personalityNotes?: string[];
        emotionalTendencies?: string[];
        speakingHabits?: string[];
        regionalCharacteristics?: string;
      }>;
      emotionsDetected?: string[];
      environmentalCues?: Array<{ paragraphId: string; category: string; description: string }>;
      ambiguousSegments?: Array<{ paragraphId: string; excerpt: string; reason: string }>;
    };

    const analysis: ChapterAnalysis = {
      chapterNumber,
      chapterTitle: title,
      narrativePerspective: parsed.narrativePerspective || 'Third-person limited literary narration',
      mainNarratorDescription: parsed.mainNarratorDescription || 'Mature literary Amharic narrator',
      scenes: (parsed.scenes || []).map((s) => ({
        sceneId: s.sceneId,
        title: s.title,
        paragraphRange: [s.startParagraphIndex || 1, s.endParagraphIndex || paragraphs.length],
        timeContext: s.timeContext || '',
        locationContext: s.locationContext || '',
        isFlashback: Boolean(s.isFlashback),
        narrativeFocus: s.narrativeFocus || '',
        dominantEmotion: (s.dominantEmotion as EmotionLabel) || 'neutral',
        musicCategory: (s.musicCategory as MusicCategory) || 'neutral_ambience',
        environmentalSounds: (s.environmentalSounds || []) as SoundEffectCategory[],
        acoustics: (s.acoustics as ChapterAnalysis['scenes'][0]['acoustics']) || 'outdoor_open',
      })),
      charactersDetected: (parsed.charactersDetected || []).map((c) => ({
        name: c.name,
        role: c.role,
        gender: c.gender,
        explicitAge: c.explicitAge || null,
        estimatedAge: c.estimatedAge || null,
        isInference: Boolean(c.isInference),
        evidenceParagraphs: c.evidenceParagraphs || [],
        personalityNotes: c.personalityNotes || [],
        emotionalTendencies: c.emotionalTendencies || [],
        speakingHabits: c.speakingHabits || [],
        regionalCharacteristics: c.regionalCharacteristics || null,
      })),
      emotionsDetected: (parsed.emotionsDetected || []) as EmotionLabel[],
      environmentalCues: (parsed.environmentalCues || []).map((e) => ({
        paragraphId: e.paragraphId,
        category: (e.category as SoundEffectCategory) || 'room_ambience',
        description: e.description,
      })),
      ambiguousSegments: (parsed.ambiguousSegments || []).map((a) => ({
        paragraphId: a.paragraphId,
        excerpt: a.excerpt,
        reason: a.reason,
        resolved: false,
      })),
      analyzedAt: new Date().toISOString(),
      modelUsed: models.textModel,
    };

    saveChapterAnalysis(chapterNumber, analysis);

    // Update Character Bible with any newly discovered speaking characters
    const updatedChars = [...characters];
    const voicePool = ['Puck', 'Fenrir', 'Kore', 'Charon', 'Zephyr'];
    for (const det of analysis.charactersDetected) {
      const exists = updatedChars.find(
        (c) =>
          c.canonicalName.includes(det.name) ||
          det.name.includes(c.canonicalName) ||
          c.alternativeSpellings.some((sp) => det.name.includes(sp) || sp.includes(det.name))
      );
      if (exists) {
        if (!exists.sourceChapters.includes(chapterNumber)) {
          exists.sourceChapters.push(chapterNumber);
        }
      } else if (det.role && !det.role.toLowerCase().includes('narrator')) {
        const nextNum = updatedChars.filter((c) => !c.isNarrator).length + 1;
        const suggestedVoice = det.gender.toLowerCase().includes('female')
          ? 'Kore'
          : voicePool[nextNum % voicePool.length];
        updatedChars.push({
          id: `CHAR_${String(nextNum).padStart(3, '0')}`,
          characterCode: `CHARACTER ${String(nextNum).padStart(3, '0')}`,
          canonicalName: det.name,
          alternativeSpellings: [],
          gender: det.gender || 'Unspecified',
          age: det.explicitAge || det.estimatedAge || 'Not established',
          ageIsInference: !det.explicitAge,
          personality: det.personalityNotes.join('; ') || 'Observed in manuscript',
          background: det.role,
          relationships: 'Discovered during chapter analysis',
          speechCharacteristics: det.speakingHabits.join('; ') || 'Natural Amharic delivery',
          voiceId: suggestedVoice,
          pitch: det.gender.toLowerCase().includes('female') ? 'Medium' : 'Medium-low',
          vocalTexture: 'Natural literary',
          speakingSpeed: 1.0,
          accent: det.regionalCharacteristics || 'Standard Ethiopian Amharic',
          emotionalRange: det.emotionalTendencies.join(', ') || 'Controlled',
          pronunciationNotes: '',
          consistencyRules: 'Maintain permanent voice identity across all chapters.',
          isNarrator: false,
          provisional: true,
          sourceChapters: [chapterNumber],
        });
      }
    }
    saveCharacterBible(updatedChars);

    // Update chapter status
    const inventory = getChapterInventory();
    const chItem = inventory.find((c) => c.chapterNumber === chapterNumber);
    if (chItem) {
      chItem.status = 'ANALYZED';
      chItem.lastUpdated = new Date().toISOString();
      saveChapterInventory(inventory);
    }

    models.quotaStatus = 'AVAILABLE';
    models.lastError = null;
    saveModelConfig(models);

    appendHistory({
      phase: 'PHASE 3: Literary Analysis',
      chapterNumber,
      segmentId: null,
      level: 'SUCCESS',
      message: `Completed literary analysis for Chapter ${chapterNumber} (${analysis.scenes.length} scenes, ${analysis.charactersDetected.length} characters, ${analysis.ambiguousSegments.length} flagged ambiguities).`,
    });

    return analysis;
  } catch (err) {
    updateQuotaStateFromError(err);
  }
}

export async function generateNarrationScriptWithGemini(
  chapterNumber: number,
  paragraphs: ParagraphRecord[],
  analysis: ChapterAnalysis | null,
  characters: CharacterProfile[],
  pronunciations: PronunciationEntry[]
): Promise<NarrationSegment[]> {
  const models = getModelConfig();
  const charList = characters
    .map((c) => `${c.id} (${c.canonicalName}, gender=${c.gender}, isNarrator=${c.isNarrator})`)
    .join('\n');

  const sceneSummary = analysis
    ? analysis.scenes
        .map((s) => `${s.sceneId} (p${s.paragraphRange[0]}-p${s.paragraphRange[1]}): ${s.title}, mood=${s.musicCategory}, cues=${s.environmentalSounds.join(',')}`)
        .join('\n')
    : 'No prior scene summary';

  // Process paragraphs in batches of 18 to guarantee rich, complete turn attribution without truncation
  const batchSize = 18;
  const paragraphAnnotations = new Map<
    string,
    Array<{
      quotedOrSpanText: string;
      speakerId: string;
      speechCategory: SpeechCategory;
      emotion: EmotionLabel;
      emotionalIntensity: 'low' | 'medium' | 'high';
      vocalDelivery: string;
      pace: 'slow' | 'measured' | 'natural' | 'urgent';
      pitchDirection: string;
      pauseBeforeMs: number;
      pauseAfterMs: number;
      sceneContext: string;
      backgroundAmbience: MusicCategory | 'none';
      soundEffectCue: SoundEffectCategory | 'none';
      needsReview: boolean;
    }>
  >();

  try {
    for (let start = 0; start < paragraphs.length; start += batchSize) {
      const batch = paragraphs.slice(start, start + batchSize);
      const batchText = batch.map((p) => `[${p.paragraphId}] ${p.text}`).join('\n\n');

      const prompt = `Direct the multi-character Amharic audiobook narration script for Chapter ${chapterNumber}.
Available Speaker IDs:
${charList}

Scene Context:
${sceneSummary}

Rules:
- Preserve EVERY paragraph verbatim. Never rewrite, translate, or summarize Amharic text.
- Separate direct quoted dialogue (“...”) into the speaking character's speakerId, and return to NARRATOR immediately for attribution ("አለ ቴዎድሮስ።", "ብላ ጠየቀች ሰላም።") or description.
- Indirect speech / narrated thoughts without direct quotation marks MUST stay NARRATOR.
- For server monitor / terminal text in quotes (e.g. "በደህና ተመለስክ..."), use CHAR_SYSTEM with speechCategory SYSTEM_MESSAGE.
- If speaker is genuinely ambiguous, set needsReview: true.

Paragraphs:
${batchText}`;

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: models.textModel,
          input: prompt,
          system_instruction:
            'You are an audiobook voice director for Ethiopian Amharic literature. Return strictly accurate speaker attribution per paragraph span.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                paragraphs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      paragraphId: { type: 'string' },
                      turns: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            spanText: { type: 'string' },
                            speakerId: { type: 'string' },
                            speechCategory: { type: 'string' },
                            emotion: { type: 'string' },
                            emotionalIntensity: { type: 'string' },
                            vocalDelivery: { type: 'string' },
                            pace: { type: 'string' },
                            pitchDirection: { type: 'string' },
                            pauseBeforeMs: { type: 'integer' },
                            pauseAfterMs: { type: 'integer' },
                            sceneContext: { type: 'string' },
                            backgroundAmbience: { type: 'string' },
                            soundEffectCue: { type: 'string' },
                            needsReview: { type: 'boolean' },
                          },
                          required: ['spanText', 'speakerId', 'speechCategory', 'emotion', 'vocalDelivery'],
                        },
                      },
                    },
                    required: ['paragraphId', 'turns'],
                  },
                },
              },
              required: ['paragraphs'],
            },
          },
        })
      );

      const parsed = JSON.parse(interaction.output_text || '{"paragraphs":[]}') as {
        paragraphs?: Array<{
          paragraphId: string;
          turns: Array<{
            spanText: string;
            speakerId: string;
            speechCategory: string;
            emotion: string;
            emotionalIntensity?: string;
            vocalDelivery: string;
            pace?: string;
            pitchDirection?: string;
            pauseBeforeMs?: number;
            pauseAfterMs?: number;
            sceneContext?: string;
            backgroundAmbience?: string;
            soundEffectCue?: string;
            needsReview?: boolean;
          }>;
        }>;
      };

      for (const pEntry of parsed.paragraphs || []) {
        paragraphAnnotations.set(
          pEntry.paragraphId,
          (pEntry.turns || []).map((t) => ({
            quotedOrSpanText: t.spanText,
            speakerId: t.speakerId || 'NARRATOR',
            speechCategory: (t.speechCategory as SpeechCategory) || 'MAIN_NARRATOR',
            emotion: (t.emotion as EmotionLabel) || 'neutral',
            emotionalIntensity: (t.emotionalIntensity as 'low' | 'medium' | 'high') || 'medium',
            vocalDelivery: t.vocalDelivery || 'natural literary delivery',
            pace: (t.pace as NarrationSegment['pace']) || 'natural',
            pitchDirection: t.pitchDirection || 'medium',
            pauseBeforeMs: t.pauseBeforeMs ?? 250,
            pauseAfterMs: t.pauseAfterMs ?? 400,
            sceneContext: t.sceneContext || '',
            backgroundAmbience: (t.backgroundAmbience as MusicCategory | 'none') || 'neutral_ambience',
            soundEffectCue: (t.soundEffectCue as SoundEffectCategory | 'none') || 'none',
            needsReview: Boolean(t.needsReview),
          }))
        );
      }
    }

    // Reconstruct NarrationSegment[] strictly preserving original paragraph text verbatim
    const segments: NarrationSegment[] = [];
    const charMap = new Map(characters.map((c) => [c.id, c]));

    for (const para of paragraphs) {
      const spans = splitQuoteSpansPreservingText(para.text);
      const aiTurns = paragraphAnnotations.get(para.paragraphId) || [];

      for (let sIdx = 0; sIdx < spans.length; sIdx++) {
        const span = spans[sIdx];
        const chunks = segmentParagraphForTTS(span.text, 420);

        // Match AI turn annotation for this span
        const matchingTurn =
          aiTurns.find((t) => span.text.includes(t.quotedOrSpanText.slice(0, 16)) || t.quotedOrSpanText.includes(span.text.slice(0, 16))) ||
          aiTurns[Math.min(sIdx, aiTurns.length - 1)];

        let resolvedSpeakerId = matchingTurn?.speakerId || 'NARRATOR';
        if (!charMap.has(resolvedSpeakerId)) resolvedSpeakerId = 'NARRATOR';
        // Safety rule: non-quoted descriptive/attribution spans belong to Narrator unless explicitly marked INTERNAL_THOUGHT by narrator
        if (!span.isQuoted && resolvedSpeakerId !== 'NARRATOR') {
          resolvedSpeakerId = 'NARRATOR';
        }
        const speakerObj = charMap.get(resolvedSpeakerId) || charMap.get('NARRATOR')!;

        for (const chunk of chunks) {
          const matchingPron = pronunciations
            .filter((pr) => chunk.includes(pr.term))
            .map((pr) => `${pr.term}: ${pr.phoneticGuide}`)
            .join('; ');

          const orderIndex = segments.length;
          segments.push({
            segmentId: `ch${String(chapterNumber).padStart(2, '0')}_seg_${String(orderIndex + 1).padStart(3, '0')}`,
            chapterNumber,
            paragraphId: para.paragraphId,
            orderIndex,
            originalText: chunk,
            speakerId: speakerObj.id,
            speakerName: speakerObj.canonicalName,
            speechCategory: span.isQuoted
              ? (matchingTurn?.speechCategory && matchingTurn.speechCategory !== 'MAIN_NARRATOR'
                  ? matchingTurn.speechCategory
                  : 'DIRECT_DIALOGUE')
              : 'MAIN_NARRATOR',
            emotion: matchingTurn?.emotion || 'neutral',
            emotionalIntensity: matchingTurn?.emotionalIntensity || 'medium',
            vocalDelivery: matchingTurn?.vocalDelivery || speakerObj.speechCharacteristics,
            pace: matchingTurn?.pace || 'natural',
            pitchDirection: matchingTurn?.pitchDirection || speakerObj.pitch,
            pronunciationNotes: matchingPron,
            pauseBeforeMs: orderIndex === 0 ? 500 : matchingTurn?.pauseBeforeMs ?? (span.isQuoted ? 220 : 320),
            pauseAfterMs: matchingTurn?.pauseAfterMs ?? (span.isQuoted ? 260 : 420),
            sceneContext: matchingTurn?.sceneContext || (analysis?.scenes[0]?.title ?? ''),
            backgroundAmbience: matchingTurn?.backgroundAmbience || 'neutral_ambience',
            soundEffectCue: matchingTurn?.soundEffectCue || 'none',
            status: 'PENDING',
            audioFile: null,
            durationSec: 0,
            retryCount: 0,
            lastError: null,
            needsReview: Boolean(matchingTurn?.needsReview) || (span.isQuoted && speakerObj.id === 'NARRATOR'),
          });
        }
      }
    }

    // Verify 100% manuscript integrity before saving
    const integrity = verifyManuscriptIntegrity(paragraphs, segments);
    if (!integrity.passed) {
      appendHistory({
        phase: 'PHASE 5: Narration Script',
        chapterNumber,
        segmentId: null,
        level: 'WARN',
        message: `Integrity warning during script alignment: ${integrity.issues.join(' | ')}`,
      });
    }

    saveChapterScript(chapterNumber, segments);

    const inventory = getChapterInventory();
    const chItem = inventory.find((c) => c.chapterNumber === chapterNumber);
    if (chItem) {
      chItem.status = 'SCRIPT_READY';
      chItem.segmentCount = segments.length;
      chItem.completedSegments = 0;
      chItem.failedSegments = 0;
      chItem.needsReviewCount = segments.filter((s) => s.needsReview).length;
      chItem.lastUpdated = new Date().toISOString();
      saveChapterInventory(inventory);
    }

    appendHistory({
      phase: 'PHASE 5: Narration Script',
      chapterNumber,
      segmentId: null,
      level: 'SUCCESS',
      message: `Generated ${segments.length} verbatim Amharic narration segments for Chapter ${chapterNumber}.`,
    });

    return segments;
  } catch (err) {
    updateQuotaStateFromError(err);
  }
}
