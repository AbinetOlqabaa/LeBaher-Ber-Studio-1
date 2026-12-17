# LeBaher Ber — Android Companion (Kotlin + Jetpack Compose)

This native Android module connects directly to the shared Node.js/Express studio backend and Cloud Firestore project (`pure-light-zmn89`), sharing the exact same production pipeline, Character Bible, and chapter audio artifacts without duplicating business logic.

## Architecture
- **Networking**: Retrofit 2 + OkHttp + Kotlinx Serialization (`AudiobookApiService.kt`)
- **Domain Models**: Mirroring `src/shared/types.ts` (`StudioModels.kt`)
- **Audio Playback**: AndroidX Media3 (`ExoPlayer`) streaming `/api/audio/master/{chapterNumber}/mp3` with variable playback speed (`0.75x`–`1.5x`)
- **UI**: Jetpack Compose Material 3 with full Ethiopic (`NotoSansEthiopic`) support (`StudioScreens.kt`)
- **Firebase Sync**: `com.google.firebase:firebase-auth-ktx` & `firebase-firestore-ktx` using `ai-studio-ed2dcf1a-5bcc-4d6d-811e-7c43895f400d`
