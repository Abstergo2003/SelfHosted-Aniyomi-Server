package eu.kanade.tachiyomi.animeextension.all.customvideoserver

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import androidx.preference.EditTextPreference
import androidx.preference.PreferenceScreen
import eu.kanade.tachiyomi.animesource.ConfigurableAnimeSource
import eu.kanade.tachiyomi.animesource.model.AnimeFilterList
import eu.kanade.tachiyomi.animesource.model.AnimesPage
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.Video
import eu.kanade.tachiyomi.animesource.online.AnimeHttpSource
import eu.kanade.tachiyomi.network.GET
import kotlinx.serialization.json.Json
import okhttp3.Headers
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Request
import okhttp3.Response
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.get

class CustomVideoServer : AnimeHttpSource(), ConfigurableAnimeSource {
    override val name = "Custom Video Server"
    
    override val baseUrl: String
        get() = preferences.getString(PREF_BASE_URL_KEY, PREF_BASE_URL_DEFAULT) ?: PREF_BASE_URL_DEFAULT
        
    override val lang = "all"
    override val supportsLatest = true

    private val preferences: SharedPreferences by lazy {
        Injekt.get<Application>().getSharedPreferences("source_$id", 0)
    }

    private val json: Json by lazy { Injekt.get() }

    private inline fun <reified T> Response.parseAs(): T {
        return use { json.decodeFromString(body.string()) }
    }

    override fun headersBuilder() = super.headersBuilder().apply {
        val token = preferences.getString(PREF_API_TOKEN_KEY, PREF_API_TOKEN_DEFAULT)
        if (!token.isNullOrEmpty()) {
            add("X-API-Token", token)
        }
    }

    // --- Popular Anime ---
    override fun popularAnimeRequest(page: Int): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("anime")
            addQueryParameter("page", page.toString())
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun popularAnimeParse(response: Response): AnimesPage {
        val data = response.parseAs<AnimeListResponseDto>()
        return AnimesPage(data.anime.map { it.toSAnime() }, data.hasNextPage)
    }

    // --- Latest Anime ---
    override fun latestUpdatesRequest(page: Int): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("anime")
            addPathSegment("latest")
            addQueryParameter("page", page.toString())
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun latestUpdatesParse(response: Response): AnimesPage = popularAnimeParse(response)

    // --- Search ---
    override fun searchAnimeRequest(page: Int, query: String, filters: AnimeFilterList): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("anime")
            addQueryParameter("page", page.toString())
            if (query.isNotEmpty()) {
                addQueryParameter("query", query)
            }
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun searchAnimeParse(response: Response): AnimesPage = popularAnimeParse(response)

    // --- Anime Details ---
    override fun animeDetailsRequest(anime: SAnime): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("anime")
            addPathSegment(anime.url)
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun animeDetailsParse(response: Response): SAnime {
        return response.parseAs<AnimeDetailDto>().toSAnime()
    }

    // --- Episode List ---
    override fun episodeListRequest(anime: SAnime): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("anime")
            addPathSegment(anime.url)
            addPathSegment("episodes")
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun episodeListParse(response: Response): List<SEpisode> {
        val episodes = response.parseAs<List<EpisodeDto>>()
        return episodes.map { it.toSEpisode() }
    }

    // --- Video List (Streams) ---
    override fun videoListRequest(episode: SEpisode): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("episodes")
            episode.url.split("/").forEach { addPathSegment(it) }
            addPathSegment("videos")
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun videoListParse(response: Response): List<Video> {
        val data = response.parseAs<VideoListResponseDto>()
        return data.videos.map { it.toVideo() }
    }

    // --- Settings Preferences UI ---
    override fun setupPreferenceScreen(screen: PreferenceScreen) {
        EditTextPreference(screen.context).apply {
            key = PREF_BASE_URL_KEY
            title = "Server Base URL"
            summary = "The root URL of your custom video server. Currently: %s"
            setDefaultValue(PREF_BASE_URL_DEFAULT)
            dialogTitle = "Enter Server Base URL"
        }.let(screen::addPreference)

        EditTextPreference(screen.context).apply {
            key = PREF_API_TOKEN_KEY
            title = "API Token (X-API-Token)"
            summary = "Authentication token for your server. Currently: %s"
            setDefaultValue(PREF_API_TOKEN_DEFAULT)
            dialogTitle = "Enter API Token"
        }.let(screen::addPreference)
    }

    companion object {
        private const val PREF_BASE_URL_KEY = "pref_base_url"
        private const val PREF_BASE_URL_DEFAULT = "http://10.0.2.2:8080"

        private const val PREF_API_TOKEN_KEY = "pref_api_token"
        private const val PREF_API_TOKEN_DEFAULT = ""
    }
}
