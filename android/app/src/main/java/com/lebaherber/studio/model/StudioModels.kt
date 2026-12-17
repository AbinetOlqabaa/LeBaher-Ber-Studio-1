package com.lebaherber.studio.model

import kotlinx.serialization.Serializable

@Serializable
data class StudioBundleDto(
    val project: ProjectStateDto,
    val chapters: List<ChapterInventoryItemDto>,
    val characters: List<CharacterProfileDto>
)

@Serializable
data class ProjectStateDto(
    val projectId: String,
    val title: String,
    val totalChapters: Int,
    val currentPhase: String,
    val currentTask: String,
    val totalAudioDurationSec: Double,
    val pendingTasksCount: Int,
    val failedSegmentsCount: Int,
    val lastCheckpointAt: String,
    val quotaRecoveryMessage: String? = null
)

@Serializable
data class ChapterInventoryItemDto(
    val id: String,
    val chapterNumber: Int,
    val title: String,
    val status: String,
    val checksum: String,
    val paragraphCount: Int,
    val wordCount: Int,
    val segmentCount: Int,
    val completedSegments: Int,
    val durationSec: Double,
    val hasMasterWav: Boolean,
    val hasListeningMp3: Boolean
)

@Serializable
data class CharacterProfileDto(
    val id: String,
    val characterCode: String,
    val canonicalName: String,
    val gender: String,
    val voiceId: String,
    val isNarrator: Boolean
)
