package eu.kanade.tachiyomi.extension.all.customserver

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import androidx.preference.EditTextPreference
import androidx.preference.PreferenceScreen
import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.network.GET
import eu.kanade.tachiyomi.source.ConfigurableSource
import eu.kanade.tachiyomi.source.model.FilterList
import eu.kanade.tachiyomi.source.model.MangasPage
import eu.kanade.tachiyomi.source.online.HttpSource
import keiyoushi.utils.getPreferencesLazy
import keiyoushi.utils.parseAs
import okhttp3.Headers
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Request
import okhttp3.Response
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.get

class CustomServer : HttpSource(), ConfigurableSource {
    override val name = "Custom Manga Server"
    
    // Fallback base URL - default is standard Android Emulator localhost address
    override val baseUrl: String
        get() = preferences.getString(PREF_BASE_URL_KEY, PREF_BASE_URL_DEFAULT) ?: PREF_BASE_URL_DEFAULT
        
    override val lang = "all"
    override val supportsLatest = true

    // Retrieve shared preferences using Keiyoushi utility helpers
    private val preferences: SharedPreferences by getPreferencesLazy()

    override fun headersBuilder() = super.headersBuilder().apply {
        val token = preferences.getString(PREF_API_TOKEN_KEY, PREF_API_TOKEN_DEFAULT)
        if (!token.isNullOrEmpty()) {
            add("X-API-Token", token)
        }
    }

    // --- Popular Manga ---
    override fun popularMangaRequest(page: Int): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("manga")
            addQueryParameter("page", page.toString())
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun popularMangaParse(response: Response): MangasPage {
        val data = response.parseAs<MangaListResponseDto>()
        return MangasPage(data.manga.map { it.toSManga() }, data.hasNextPage)
    }

    // --- Latest Manga ---
    override fun latestUpdatesRequest(page: Int): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("manga")
            addPathSegment("latest")
            addQueryParameter("page", page.toString())
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun latestUpdatesParse(response: Response): MangasPage = popularMangaParse(response)

    // --- Search ---
    override fun searchMangaRequest(page: Int, query: String, filters: FilterList): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("manga")
            addQueryParameter("page", page.toString())
            if (query.isNotEmpty()) {
                addQueryParameter("query", query)
            }
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun searchMangaParse(response: Response): MangasPage = popularMangaParse(response)

    // --- Manga Details ---
    override fun mangaDetailsRequest(manga: SManga): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("manga")
            addPathSegment(manga.url)
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun mangaDetailsParse(response: Response): SManga {
        return response.parseAs<MangaDetailDto>().toSManga()
    }

    // --- Chapter List ---
    override fun chapterListRequest(manga: SManga): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("manga")
            addPathSegment(manga.url)
            addPathSegment("chapters")
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun chapterListParse(response: Response): List<SChapter> {
        val chapters = response.parseAs<List<ChapterDto>>()
        return chapters.map { it.toSChapter() }
    }

    // --- Pages List ---
    override fun pageListRequest(chapter: SChapter): Request {
        val url = baseUrl.toHttpUrl().newBuilder().apply {
            addPathSegment("chapters")
            chapter.url.split("/").forEach { addPathSegment(it) }
            addPathSegment("pages")
        }.build()
        return GET(url, headersBuilder().build())
    }

    override fun pageListParse(response: Response): List<Page> {
        val data = response.parseAs<PageListResponseDto>()
        return data.pages.mapIndexed { index, imageUrl ->
            Page(index, "", imageUrl)
        }
    }

    override fun imageUrlParse(response: Response): String = 
        throw UnsupportedOperationException("CustomServer directly returns complete image URLs inside pageListParse")

    // --- Settings Preferences UI ---
    override fun setupPreferenceScreen(screen: PreferenceScreen) {
        EditTextPreference(screen.context).apply {
            key = PREF_BASE_URL_KEY
            title = "Server Base URL"
            summary = "The root URL of your custom manga server. Currently: %s"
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
