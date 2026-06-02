package eu.kanade.tachiyomi.animeextension.all.customvideoserver

import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.animesource.model.Video
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
class AnimeListResponseDto(
    val anime: List<AnimeItemDto>,
    @SerialName("hasNextPage") val hasNextPage: Boolean,
)

@Serializable
class AnimeItemDto(
    val id: String,
    val title: String,
    @SerialName("coverUrl") val coverUrl: String,
) {
    fun toSAnime() = SAnime.create().apply {
        url = id
        this.title = this@AnimeItemDto.title
        thumbnail_url = coverUrl
    }
}

@Serializable
class AnimeDetailDto(
    val title: String,
    val author: String? = null,
    val artist: String? = null,
    val description: String? = null,
    val status: String? = null,
    val genres: List<String> = emptyList(),
    @SerialName("coverUrl") val coverUrl: String? = null,
) {
    fun toSAnime() = SAnime.create().apply {
        this.title = this@AnimeDetailDto.title
        author = this@AnimeDetailDto.author
        artist = this@AnimeDetailDto.artist
        description = this@AnimeDetailDto.description
        genre = genres.joinToString()
        thumbnail_url = coverUrl
        status = when (this@AnimeDetailDto.status?.lowercase()) {
            "ongoing" -> SAnime.ONGOING
            "completed" -> SAnime.COMPLETED
            else -> SAnime.UNKNOWN
        }
    }
}

@Serializable
class EpisodeDto(
    val id: String,
    val name: String,
    val timestamp: Long? = null,
    val episodeNumber: Float? = null,
) {
    fun toSEpisode() = SEpisode.create().apply {
        url = id
        this.name = this@EpisodeDto.name
        date_upload = timestamp ?: 0L
        episode_number = episodeNumber ?: -1.0f
    }
}

@Serializable
class VideoListResponseDto(
    val videos: List<VideoItemDto>,
)

@Serializable
class VideoItemDto(
    val quality: String,
    val videoUrl: String,
) {
    fun toVideo() = Video(videoUrl, quality, videoUrl)
}
