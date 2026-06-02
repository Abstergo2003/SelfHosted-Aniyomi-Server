package eu.kanade.tachiyomi.extension.all.customserver

import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
class MangaListResponseDto(
    val manga: List<MangaItemDto>,
    @SerialName("hasNextPage") val hasNextPage: Boolean,
)

@Serializable
class MangaItemDto(
    val id: String,
    val title: String,
    @SerialName("coverUrl") val coverUrl: String,
) {
    fun toSManga() = SManga.create().apply {
        url = id
        this.title = this@MangaItemDto.title
        thumbnail_url = coverUrl
    }
}

@Serializable
class MangaDetailDto(
    val title: String,
    val author: String? = null,
    val artist: String? = null,
    val description: String? = null,
    val status: String? = null,
    val genres: List<String> = emptyList(),
    @SerialName("coverUrl") val coverUrl: String? = null,
) {
    fun toSManga() = SManga.create().apply {
        this.title = this@MangaDetailDto.title
        author = this@MangaDetailDto.author
        artist = this@MangaDetailDto.artist
        description = this@MangaDetailDto.description
        genre = genres.joinToString()
        thumbnail_url = coverUrl
        status = when (this@MangaDetailDto.status?.lowercase()) {
            "ongoing" -> SManga.ONGOING
            "completed" -> SManga.COMPLETED
            else -> SManga.UNKNOWN
        }
    }
}

@Serializable
class ChapterDto(
    val id: String,
    val name: String,
    val timestamp: Long? = null,
) {
    fun toSChapter() = SChapter.create().apply {
        url = id
        this.name = this@ChapterDto.name
        date_upload = timestamp ?: 0L
    }
}

@Serializable
class PageListResponseDto(
    val pages: List<String>,
)
