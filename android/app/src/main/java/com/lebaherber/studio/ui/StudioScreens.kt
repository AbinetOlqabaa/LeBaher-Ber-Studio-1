package com.lebaherber.studio.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.lebaherber.studio.model.ChapterInventoryItemDto
import com.lebaherber.studio.model.StudioBundleDto

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudioDashboardScreen(
    bundle: StudioBundleDto,
    onSelectChapter: (ChapterInventoryItemDto) -> Unit,
    onRunPilot: (Int) -> Unit,
    onExportBackup: () -> Unit
) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("${bundle.project.title} Studio") },
                actions = {
                    TextButton(onClick = onExportBackup) {
                        Text("Export ZIP")
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = bundle.project.currentPhase,
                            style = MaterialTheme.typography.labelMedium
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = bundle.project.currentTask,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = "Chapters Uploaded: ${bundle.chapters.count { it.paragraphCount > 0 }} / ${bundle.project.totalChapters}",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }

            items(bundle.chapters.filter { it.paragraphCount > 0 || it.chapterNumber == 5 }) { chapter ->
                OutlinedCard(
                    onClick = { onSelectChapter(chapter) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "ምዕራፍ ${chapter.chapterNumber} · ${chapter.title}",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "${chapter.status} · ${chapter.paragraphCount} paragraphs · ${chapter.completedSegments}/${chapter.segmentCount} audio",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        if (chapter.chapterNumber == 5) {
                            FilledTonalButton(onClick = { onRunPilot(5) }) {
                                Text("Produce")
                            }
                        }
                    }
                }
            }
        }
    }
}
