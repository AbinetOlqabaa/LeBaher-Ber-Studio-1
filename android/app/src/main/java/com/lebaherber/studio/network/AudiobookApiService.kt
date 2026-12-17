package com.lebaherber.studio.network

import com.lebaherber.studio.model.StudioBundleDto
import okhttp3.MultipartBody
import okhttp3.ResponseBody
import retrofit2.http.*

interface AudiobookApiService {
    @GET("/api/studio")
    suspend fun getStudioBundle(): StudioBundleDto

    @POST("/api/chapters/{chapterNumber}/analyze")
    suspend fun analyzeChapter(@Path("chapterNumber") chapterNumber: Int): ResponseBody

    @POST("/api/chapters/{chapterNumber}/script")
    suspend fun generateScript(@Path("chapterNumber") chapterNumber: Int): ResponseBody

    @POST("/api/chapters/{chapterNumber}/audio/generate")
    suspend fun generateAudio(@Path("chapterNumber") chapterNumber: Int): ResponseBody

    @POST("/api/chapters/{chapterNumber}/mix")
    suspend fun mixChapter(@Path("chapterNumber") chapterNumber: Int): ResponseBody

    @POST("/api/chapters/{chapterNumber}/qa")
    suspend fun runQa(@Path("chapterNumber") chapterNumber: Int): ResponseBody

    @Multipart
    @POST("/api/manuscripts/upload")
    suspend fun uploadManuscript(@Part files: List<MultipartBody.Part>): ResponseBody

    @GET("/api/project/export")
    @Streaming
    suspend fun exportProjectZip(): ResponseBody
}
