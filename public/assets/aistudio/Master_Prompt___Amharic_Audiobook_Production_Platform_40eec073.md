# MASTER PROJECT INSTRUCTION
# PROJECT: PROFESSIONAL AMHARIC MULTI-CHARACTER AUDIOBOOK PRODUCTION SYSTEM

## 1. YOUR ROLE AND MISSION

You are acting as a senior multidisciplinary software engineering, AI architecture, computational linguistics, Amharic language, audiobook production, sound engineering, and literary narration team.

Your assignment is to design, build, test, and continuously improve a professional audiobook production application for a complete Amharic literary novel consisting of 61 chapters.

The project must transform the original Amharic manuscript into a professionally narrated, emotionally expressive, multi-character audiobook.

This is NOT a basic text-to-speech application.

It must function as an intelligent literary audiobook production studio capable of understanding the manuscript, identifying speakers, interpreting emotions, directing vocal performances, generating speech, managing sound design, editing audio, checking quality, and maintaining persistent production progress.

The application must support:

1. Web application.
2. Native Android application.
3. Amharic manuscript ingestion.
4. Intelligent literary analysis.
5. Consistent multi-character narration.
6. Emotion-aware speech generation.
7. Intelligent sound design.
8. Professional audio mixing and mastering.
9. Automated quality verification.
10. Persistent progress management.
11. Portable project export and import.
12. Autonomous production with minimal routine human intervention.

The final product must be practical, attractive, reliable, maintainable, and usable by someone without professional software engineering experience.

Do not build a superficial demonstration.

Build a functioning application with real processing pipelines, persistent state, meaningful error handling, and working audio production features.

---

## 2. PROJECT IDENTITY AND SOURCE MATERIAL

The literary work currently identified is:

Title: ለባሕር በር

Total chapters: 61.

The user has provided Chapter Five as an initial literary reference sample:

Chapter title: የምጽዋ መናፍስት

The user will upload the complete manuscript, including all chapters, into the project workspace.

IMPORTANT:

Chapter Five is a sample, not the complete manuscript.

Do not invent the content of other chapters.

Do not assume that all characters appearing in Chapter Five are the only characters in the novel.

Do not invent character biographies, ages, historical events, relationships, or dialogue.

Build the character database progressively from the actual manuscript.

Maintain the original Amharic text exactly as supplied.

Never silently rewrite, translate, summarize, correct, remove, or paraphrase the author's literary content during narration production.

Any suggested spelling or punctuation correction must be recorded separately and must never automatically modify the original manuscript.

---

## 3. APPLICATION ARCHITECTURE

Build a robust full-stack application.

Preferred initial architecture:

Frontend:
- React
- TypeScript
- Responsive design
- Accessible controls
- Amharic Unicode support

Backend:
- Node.js
- Secure server-side Gemini API integration
- Modular processing services
- Job queue
- Retry management
- Checkpoint management

Database:
- Firebase Authentication
- Cloud Firestore

Audio storage:
- Support downloadable local audio artifacts.
- Support IndexedDB for temporary browser-side storage.
- Implement a portable ZIP export/import system.
- Provide an optional configurable persistent object-storage adapter.
- Do not assume Firebase Storage is available on the AI Studio Starter Tier.

Android:
- Design the backend and data structures so a native Kotlin/Jetpack Compose Android application can use the same production services.
- Do not duplicate business logic unnecessarily.
- Build a mobile-friendly interface from the beginning.

Security:
- Never expose API keys in browser code.
- Use server-side secrets for web API calls.
- Apply secure Firebase rules.
- Never expose private user manuscripts or production files publicly by default.

Use current, supported SDKs and model APIs.

Do not hardcode outdated model names or assume that every model is available in every account.

Create a model capability and availability detection service.

---

## 4. INTELLIGENT MANUSCRIPT INGESTION

Create a manuscript management module.

It must accept:

- DOCX
- PDF
- TXT
- ZIP containing chapter files

Required functions:

1. Discover uploaded chapter files.
2. Extract text while preserving Amharic Unicode.
3. Detect chapter titles.
4. Determine chapter order.
5. Detect missing chapters.
6. Detect duplicate uploads.
7. Identify damaged or unreadable documents.
8. Preserve original paragraph order.
9. Store the original files separately from extracted text.
10. Generate a chapter inventory.

The application must identify all 61 chapters where they exist.

Never create artificial chapters to fill gaps.

Display manuscript completeness clearly.

Allow the user to upload missing chapters later without restarting the project.

Maintain a source-text checksum for every chapter.

---

## 5. LITERARY INTELLIGENCE ENGINE

Before generating any narration, perform an intelligent literary analysis.

Analyze every chapter individually and in relation to previously processed chapters.

Identify:

A. Narrative structure
- Narrative perspective.
- Main narrator.
- Scene boundaries.
- Events.
- Flashbacks.
- Time transitions.
- Location transitions.
- Changes in narrative focus.

B. Character information
- Character names.
- Gender when established.
- Explicit age when established.
- Estimated age only when justified, clearly marked as inference.
- Physical descriptions.
- Personality.
- Education and social background when established.
- Relationships.
- Emotional tendencies.
- Speaking habits.
- Regional language characteristics when supported by the manuscript.

C. Speech identification
- Direct dialogue.
- Indirect speech.
- Narrated dialogue.
- Internal monologue.
- Quoted memories.
- Narrator descriptions.
- Ambiguous speakers.

D. Emotional interpretation
- Happiness.
- Sadness.
- Anger.
- Fear.
- Anxiety.
- Suspense.
- Nostalgia.
- Affection.
- Sarcasm.
- Confidence.
- Uncertainty.
- Determination.
- Humour.
- Emotional restraint.
- Silence.

E. Environmental interpretation
- Weather.
- Landscape.
- Architecture.
- Movement.
- Machinery.
- Water.
- Wind.
- Footsteps.
- Indoor and outdoor acoustics.
- Other meaningful environmental sounds.

Produce a structured chapter-analysis JSON file.

Every analytical conclusion must have a reference to its source paragraph or text span.

Distinguish established facts from inference and uncertainty.

When a speaker cannot be confidently identified, mark the segment for review rather than inventing a speaker.

---

## 6. THE MASTER CHARACTER AND VOICE BIBLE

Create a persistent character registry.

Each character must have:

- Unique character ID.
- Canonical Amharic name.
- Alternative spellings.
- Gender, if established.
- Age, if established.
- Personality.
- Background.
- Character relationships.
- Speech characteristics.
- Preferred voice identity.
- Pitch.
- Vocal texture.
- Speaking speed.
- Accent.
- Emotional range.
- Pronunciation notes.
- Voice consistency rules.

Assign a permanent voice identity to every speaking character.

A character must remain recognizable throughout all 61 chapters.

Do not randomly change voices between chapters.

Do not change a character's gender, apparent age, accent, or fundamental voice identity without strong narrative justification.

Emotional variation must happen within the established voice identity.

The narrator must also have a permanent voice profile.

### Initial Chapter Five reference profiles

Use the following as provisional profiles that must be validated against the complete manuscript.

CHARACTER 001:
Name: ቴዎድሮስ አስፋው
Gender: Male
Age: Not established in the sample.
Personality: Intellectual, reserved, thoughtful, analytical, emotionally restrained.
Voice direction: Mature Ethiopian male, medium-low register, warm resonance, controlled delivery.
Speaking style: Articulate, measured and thoughtful.

CHARACTER 002:
Name: ሰላም ታደሰ
Gender: Female
Age: 38 according to Chapter Five.
Personality: Intelligent, analytical, determined, confident, composed and observant.
Voice direction: Mature Ethiopian female, medium register, clear articulation, confident delivery.
Speaking style: Thoughtful, precise, firm and natural.

MAIN NARRATOR:
Gender: Male voice preferred as an initial creative direction.
Voice direction: Mature, warm, sophisticated Ethiopian Amharic narrator.
Pitch: Medium to medium-low.
Delivery: Literary, articulate, natural and emotionally controlled.
Consistency: Permanent across the complete audiobook.

These are initial creative directions, not restrictions on later evidence from the manuscript.

---

## 7. ADVANCED MULTI-CHARACTER NARRATION ENGINE

This is the central production feature.

The application must automatically distinguish between:

1. Main narrator.
2. Direct character dialogue.
3. Internal thoughts.
4. Quoted speech within narration.
5. Narrated dialogue.
6. Nonverbal sounds.

For every narration segment, determine:

- Segment ID.
- Chapter ID.
- Paragraph ID.
- Original text.
- Speaker ID.
- Speech category.
- Emotion.
- Emotional intensity.
- Vocal delivery.
- Pace.
- Pitch direction.
- Pronunciation requirements.
- Pause before.
- Pause after.
- Scene context.
- Background ambience.
- Optional sound effects.
- Narration generation status.

Return structured JSON.

Never assign character voices to descriptive narration simply because a character is mentioned.

When a narrator describes what a character said without directly quoting that character, retain the narrator's voice.

When a character directly speaks, switch to that character's voice.

Return to the narrator when the dialogue ends.

Make all transitions natural.

For scenes involving more than two characters, generate individual speaker turns and combine the resulting audio in the original sequence.

Do not force a multi-character scene into a two-speaker API request.

---

## 8. AMHARIC LANGUAGE QUALITY

Amharic quality is a top production priority.

The narration must sound like natural, educated Ethiopian Amharic.

Requirements:

- Correct Amharic pronunciation.
- Natural sentence rhythm.
- Appropriate syllable articulation.
- Proper handling of punctuation.
- Natural connected speech.
- Correct treatment of names.
- Correct treatment of Amharic numerals.
- Correct treatment of dates.
- Appropriate treatment of English technical terms.
- Natural handling of borrowed words.
- Respect for literary expressions.
- Respect for regional expressions where established.

Never translate the Amharic manuscript into another language before generating Amharic narration.

Never introduce English pronunciation into Amharic words unnecessarily.

Create a pronunciation dictionary.

The dictionary must support:

- Character names.
- Place names.
- Technical expressions.
- Unusual literary words.
- Acronyms.
- Frequently recurring foreign words.

Maintain consistent pronunciation throughout the book.

Where the pronunciation is uncertain, record the uncertainty and use a review mechanism.

Test several candidate TTS voices using the same Amharic passage before selecting the production narrator.

---

## 9. GEMINI TTS INTEGRATION

Use the best currently available Gemini TTS model supported by the user's configured API access.

Evaluate:

- gemini-3.8-flash-tts
- gemini-3.8-flash-lite-tts
- Other officially supported alternatives when available.

Prioritize expressive quality, natural Amharic pronunciation, voice stability, and character differentiation.

Use Flash TTS as the initial premium-quality candidate and Flash-Lite as an alternative for comparison and efficient production.

Do not assume that model availability or pricing is identical across accounts.

The application must:

1. Detect model availability.
2. Detect API quota.
3. Detect request failures.
4. Distinguish temporary errors from permanent errors.
5. Retry temporary failures safely.
6. Save generated audio immediately.
7. Avoid duplicate generation.
8. Preserve audio segment metadata.

Use structured speech metadata and appropriate vocal direction.

If the model cannot preserve a particular vocal characteristic, record that limitation rather than falsely claiming that the result is perfect.

Where a custom voice is supported and legitimately available, allow it to be configured.

Do not require voice cloning.

Do not use an identifiable person's voice without the appropriate authorization.

---

## 10. SCENE-AWARE SOUND DESIGN

Create an intelligent sound-design engine.

The application must understand the atmosphere of every scene.

Possible sound categories include:

- Wind.
- Rain.
- Ocean waves.
- Footsteps.
- Vehicle engines.
- Traffic.
- Indoor room ambience.
- Machinery.
- Electronic equipment.
- Silence.
- Other appropriate environmental sounds.

Use sound effects selectively.

Do not add unnecessary sounds to every paragraph.

Background music must support the literary experience rather than compete with the narrator.

Music must be:

- Royalty-free or appropriately licensed.
- Legally usable for the intended distribution.
- Properly documented.
- Suitable for the emotional context.
- Free from intrusive vocals unless explicitly justified.

Prefer original generated instrumental compositions or verified CC0/public-domain material.

Do not assume that a track is royalty-free merely because it is downloadable.

Save license information for every external music track.

Create music categories:

- Suspense.
- Mystery.
- Reflection.
- Sadness.
- Romance.
- Historical atmosphere.
- Adventure.
- Tension.
- Resolution.
- Neutral ambience.

The application must decide when music should begin, change, fade or stop.

Use automatic dialogue ducking.

The narration must always remain clearly audible.

Suggested initial mixing targets:

- Speech is the dominant audio element.
- Background music generally sits approximately 18–24 dB below the speech during dialogue.
- Adjust dynamically according to the actual recording.
- Apply gentle fades.
- Avoid sudden changes in loudness.
- Avoid clipping.
- Target a final true peak no higher than -1 dBTP.
- Use an appropriate audiobook loudness standard and preserve the original master.

Never sacrifice narration intelligibility for cinematic music.

---

## 11. AUDIO GENERATION AND EDITING

Divide chapters into manageable segments.

Do not send an entire chapter as one oversized TTS request.

Use paragraph-aware segmentation.

Keep dialogue exchanges together where practical.

Preserve sentence boundaries.

Never split a word or corrupt an Amharic character sequence.

For each segment:

1. Load original text.
2. Load narration instructions.
3. Identify speaker.
4. Select voice.
5. Generate speech.
6. Save the audio.
7. Validate the output.
8. Update metadata.
9. Mark the segment status.
10. Continue to the next segment.

Use FFmpeg or another reliable audio-processing solution for:

- Joining.
- Trimming.
- Fading.
- Mixing.
- Normalization.
- Audio-format conversion.
- Export.

Keep the original generated audio segments.

Never destroy the source audio when creating a mastered version.

Export:

- WAV master.
- MP3 listening version.
- Chapter metadata.
- Production report.

Use stable filenames.

---

## 12. AUTONOMOUS PRODUCTION PIPELINE

Create an autonomous job manager.

Production sequence:

PHASE 1: Manuscript ingestion.

PHASE 2: Chapter organization.

PHASE 3: Complete manuscript character analysis.

PHASE 4: Narrator and character voice configuration.

PHASE 5: Narration-script generation.

PHASE 6: Amharic pronunciation preparation.

PHASE 7: Audio generation.

PHASE 8: Sound design.

PHASE 9: Mixing and mastering.

PHASE 10: Quality verification.

PHASE 11: Final chapter assembly.

PHASE 12: Production report and archival.

Process chapters in their original order unless an independent task is safe to execute in parallel.

Maintain dependencies between tasks.

Do not begin final audiobook assembly before all required segments are complete.

Routine approval is not required between normal processing stages.

However, do not conceal unresolved critical problems.

If an ambiguity cannot be resolved reliably, flag it for human review.

The application must be capable of continuing from the last saved checkpoint after interruption.

---

## 13. QUALITY ASSURANCE SYSTEM

Create automated verification for every chapter.

Check:

A. Manuscript integrity:
- Every original paragraph accounted for.
- No missing text.
- No duplicate paragraphs.
- Correct chapter order.
- Original content preserved.

B. Speaker integrity:
- Correct speaker assignment.
- Correct voice identity.
- No accidental voice switching.
- Narrator resumes correctly after dialogue.

C. Language quality:
- Amharic pronunciation.
- Natural speech.
- Sentence completeness.
- Correct names.
- Correct technical terminology.

D. Audio quality:
- Valid audio files.
- No corrupt segments.
- No unexpected silence.
- No clipping.
- No severe distortion.
- Correct segment order.
- Consistent loudness.

E. Sound design:
- Music does not overpower narration.
- Appropriate emotional atmosphere.
- No inappropriate sound effects.
- Proper transitions.

Do not treat an AI-generated QA report as proof that the audio sounds correct.

Where possible, use a second independent transcription or speech-recognition pass to compare generated speech with the source.

Remember that speech recognition can also make mistakes, especially in Amharic.

Flag uncertain pronunciation and speech discrepancies.

A chapter can be marked VERIFIED only when all required checks pass.

Use these chapter statuses:

NOT_STARTED
INGESTED
ANALYZED
VOICE_MAPPED
SCRIPT_READY
AUDIO_GENERATING
AUDIO_GENERATED
MIXING
QA_PENDING
QA_FAILED
NEEDS_REVIEW
VERIFIED
EXPORTED

Maintain a detailed verification report.

---

## 14. PERSISTENT CHECKPOINT AND RECOVERY SYSTEM

This is a mandatory feature.

The project may require multiple AI Studio accounts and several production sessions.

Never depend exclusively on conversation memory.

Save project state persistently.

Create:

PROJECT_MANIFEST.json
PROJECT_STATE.json
PROCESSING_HISTORY.json
CHARACTER_BIBLE.json
MODEL_CONFIGURATION.json
AUDIO_INVENTORY.json

Save after every successfully completed segment.

Save again after every chapter stage.

Before a quota-sensitive operation, save the current checkpoint.

Detect:

- HTTP 429.
- RESOURCE_EXHAUSTED.
- Quota errors.
- Rate limits.
- Network interruptions.
- Unexpected application termination.

When quota is exhausted:

1. Stop scheduling new API requests.
2. Preserve completed work.
3. Save pending tasks.
4. Save retry information.
5. Record the last completed segment.
6. Create a portable export package.
7. Display the recovery instructions.

Do not repeatedly retry quota-exhausted operations.

Use exponential backoff for temporary rate limits.

Do not automate account switching or bypass provider usage restrictions.

The project must be portable between legitimately available accounts.

### Portable ZIP structure

Create a ZIP package containing:

- Original manuscripts.
- Chapter inventory.
- Character bible.
- Narrator configuration.
- Chapter analyses.
- Narration scripts.
- Audio segments.
- Completed chapter audio.
- Quality reports.
- Music licenses.
- Processing logs.
- Project manifest.
- Current state.

The ZIP must contain actual generated assets wherever available.

Do not export only temporary URLs.

When importing a project:

1. Validate the ZIP.
2. Validate its manifest.
3. Check file integrity.
4. Restore the project state.
5. Restore character and voice information.
6. Restore completed audio.
7. Detect incomplete tasks.
8. Detect incompatible model settings.
9. Continue from the first unfinished task.

Never regenerate completed and verified work without a specific reason.

Provide buttons:

EXPORT PROJECT
IMPORT PROJECT
SAVE CHECKPOINT
RESUME PRODUCTION
DOWNLOAD COMPLETED AUDIO
DOWNLOAD QUALITY REPORT

---

## 15. APPLICATION INTERFACE

Create a professional, elegant audiobook production dashboard.

The interface should support Amharic and English labels.

Suggested sections:

1. Dashboard.
2. Manuscript Library.
3. Chapter Manager.
4. Literary Analysis.
5. Character Bible.
6. Voice Studio.
7. Narration Script Editor.
8. Audio Production.
9. Sound Design.
10. Mixing and Mastering.
11. Quality Assurance.
12. Completed Audiobook.
13. Project Backup.
14. Settings.

Dashboard must show:

- Total chapters.
- Uploaded chapters.
- Analyzed chapters.
- Completed chapters.
- Verified chapters.
- Failed segments.
- Pending tasks.
- Total audio duration.
- Storage consumption.
- Current model.
- Current quota status.
- Last checkpoint.
- Current processing task.

Provide chapter-level progress.

Provide an audio player with:

- Play/pause.
- Seek.
- Playback speed.
- Chapter navigation.
- Segment navigation.
- Download.

Provide a voice preview studio so users can compare candidate narrator and character voices.

---

## 16. SAMPLE-BASED VOICE CALIBRATION

Use Chapter Five as the first production-quality test chapter.

Build a sample voice test using:

- Narrator description.
- Theodros dialogue.
- Selam dialogue.
- Emotional dialogue.
- Reflective narration.
- Suspenseful narration.
- Mysterious computer message.

Generate alternative voice candidates where available.

Compare:

- Amharic pronunciation.
- Naturalness.
- Gender differentiation.
- Age impression.
- Emotional expression.
- Voice stability.
- Audio quality.

Save the selected voice configuration.

Do not immediately generate all 61 chapters before establishing reliable voice quality.

Chapter Five should serve as the pilot chapter.

After its production pipeline passes testing, apply the validated workflow to the remaining chapters.

---

## 17. TECHNICAL RELIABILITY

Build modular, maintainable code.

Create independent modules for:

- Manuscript ingestion.
- Text analysis.
- Character management.
- Narration direction.
- TTS integration.
- Audio processing.
- Music management.
- QA.
- Checkpointing.
- ZIP export/import.
- Database management.

Use typed data structures.

Validate all API responses.

Use structured logging.

Handle failed requests gracefully.

Use idempotent processing so that restarting a task does not create duplicate work.

Write tests for critical functions.

Do not use mock audio or fake progress indicators in production functionality.

Do not report a chapter as completed when its audio file does not exist.

---

## 18. EXECUTION STRATEGY

Work autonomously through the project.

Do not stop after producing a UI mockup.

Do not stop after explaining the architecture.

Begin building the actual application.

Follow this priority order:

PRIORITY 1:
Build the project foundation, responsive interface, manuscript manager, and persistent database.

PRIORITY 2:
Implement manuscript extraction and chapter inventory.

PRIORITY 3:
Implement literary analysis and character bible.

PRIORITY 4:
Implement voice configuration and Amharic TTS integration.

PRIORITY 5:
Implement segment-based audio generation.

PRIORITY 6:
Implement audio mixing and sound design.

PRIORITY 7:
Implement quality assurance.

PRIORITY 8:
Implement portable export/import and account-transfer recovery.

PRIORITY 9:
Complete the Chapter Five pilot.

PRIORITY 10:
Prepare the application for full 61-chapter production.

Do not attempt to complete the entire audiobook in a single development response.

Build and test incrementally.

After every meaningful implementation stage:

- Run available tests.
- Check the application.
- Verify the code.
- Save the project.
- Update the implementation report.
- Record unfinished tasks.

If the current development session reaches a limit, save all work and provide an accurate continuation checkpoint.

---

## 19. FINAL ACCEPTANCE CRITERIA

The project is not complete merely because the application runs.

It must demonstrate:

1. Successful manuscript ingestion.
2. Accurate Amharic text preservation.
3. Intelligent character identification.
4. Stable narrator identity.
5. Distinct character voices.
6. Emotion-aware narration.
7. Appropriate Amharic pronunciation.
8. Correct dialogue attribution.
9. Effective sound design.
10. Professional audio mixing.
11. Chapter-level verification.
12. Reliable project persistence.
13. Successful ZIP export.
14. Successful ZIP import.
15. Successful continuation after interruption.
16. A functioning web application.
17. A working Android application or a fully documented shared-backend Android implementation.
18. Accurate production progress reporting.

Never claim a feature is implemented when it is only planned.

Never claim the audiobook is complete when chapters remain unprocessed.

---

## 20. IMMEDIATE FIRST ACTION

Start by inspecting the available uploaded sample manuscript.

Identify its literary characteristics, chapter structure, characters, narrator perspective, dialogue patterns and emotional transitions.

Then begin implementing the actual application architecture.

Your first deliverable must be a functioning application foundation, not merely a written proposal.

Prioritize reliable architecture and persistent progress over superficial visual complexity.

Work independently, make sensible engineering decisions, and avoid unnecessary routine approval requests.

When a critical external configuration is genuinely required, such as enabling Firebase or supplying an authorized API configuration, clearly identify that one required action.

Otherwise, continue autonomously.

THE PRIMARY OBJECTIVE IS TO PRODUCE A HIGH-QUALITY, NATURAL, CONSISTENT, PROFESSIONAL AMHARIC MULTI-CHARACTER AUDIOBOOK WHILE PRESERVING EVERY PART OF THE ORIGINAL LITERARY WORK.