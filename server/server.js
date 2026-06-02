const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { Transform } = require('stream');

// Load .env manually if it exists to avoid external dependencies
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split(/\r?\n/).forEach(line => {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match) {
            const key = match[1];
            let value = (match[2] || '').trim();
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
            if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
            process.env[key] = value;
        }
    });
}

const app = express();
const PORT = process.env.PORT || 8080;

// API security token configuration - matching what is in the extensions
const API_TOKEN = process.env.API_TOKEN || "";
const XOR_KEY = process.env.XOR_KEY || "MySecretXORKey";

// XOR stream decryption transform stream class
class XorTransform extends Transform {
    constructor(key, startOffset = 0) {
        super();
        this.key = Buffer.from(key);
        this.offset = startOffset;
    }

    _transform(chunk, encoding, callback) {
        const len = this.key.length;
        for (let i = 0; i < chunk.length; i++) {
            chunk[i] = chunk[i] ^ this.key[(this.offset + i) % len];
        }
        this.offset += chunk.length;
        this.push(chunk);
        callback();
    }
}

// Configure paths for media directories
const MEDIA_DIR = process.env.MEDIA_DIR || path.join(__dirname, '../media');
const COMICS_DIR = path.join(MEDIA_DIR, 'comics');
const VIDEOS_DIR = path.join(MEDIA_DIR, 'videos');

// Automatically create media directories on startup
fs.mkdirSync(COMICS_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });

const verifyToken = (req, res, next) => {
    if (API_TOKEN) {
        const token = req.headers['x-api-token'];
        if (token !== API_TOKEN) {
            return res.status(401).json({ error: "Unauthorized access token" });
        }
    }
    next();
};

app.use(cors());
app.use(express.json());
app.use(verifyToken);

// Helper: Serve decrypted range/stream of an encrypted file
const serveEncryptedFile = (filePath, req, res) => {
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    // Determine target Content-Type from original extension before .enc
    const originalExt = path.extname(filePath.slice(0, -4));
    let contentType = 'application/octet-stream';
    if (/\.(jpg|jpeg)$/i.test(originalExt)) contentType = 'image/jpeg';
    else if (/\.png$/i.test(originalExt)) contentType = 'image/png';
    else if (/\.webp$/i.test(originalExt)) contentType = 'image/webp';
    else if (/\.mp4$/i.test(originalExt)) contentType = 'video/mp4';
    else if (/\.mkv$/i.test(originalExt)) contentType = 'video/x-matroska';
    else if (/\.webm$/i.test(originalExt)) contentType = 'video/webm';

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);

    if (range) {
        // Parse range header
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

        if (start >= fileSize || end >= fileSize) {
            res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
            return res.end();
        }

        const chunksize = (end - start) + 1;
        res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Content-Length': chunksize,
        });

        const decryptStream = new XorTransform(XOR_KEY, start);
        fs.createReadStream(filePath, { start, end }).pipe(decryptStream).pipe(res);
    } else {
        res.writeHead(200, {
            'Content-Length': fileSize,
        });
        const decryptStream = new XorTransform(XOR_KEY, 0);
        fs.createReadStream(filePath).pipe(decryptStream).pipe(res);
    }
};

// Expose the media directory statically, with on-the-fly decryption for any encrypted file (.enc)
app.use('/static', (req, res, next) => {
    const relativePath = decodeURIComponent(req.path);
    const fullPath = path.join(MEDIA_DIR, relativePath);
    const encPath = fullPath + '.enc';

    if (fs.existsSync(encPath)) {
        return serveEncryptedFile(encPath, req, res);
    } else if (fs.existsSync(fullPath) && fullPath.toLowerCase().endsWith('.enc')) {
        return serveEncryptedFile(fullPath, req, res);
    }
    
    next();
});

// Fallback: Expose the media directory statically to stream videos and serve pages normally
app.use('/static', express.static(MEDIA_DIR));

// Helper: Natural alphanumeric sort (e.g. "Chapter 2" before "Chapter 10")
const naturalCompare = (a, b) => {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
};

// Helper: Dynamically read description, tags/genres, author, and artist from local files
const readMetadataFiles = (dirPath, defaultDescription, defaultGenres, defaultAuthor = "Local Archive", defaultArtist = "Local Archive") => {
    let description = defaultDescription;
    let genres = defaultGenres;
    let author = defaultAuthor;
    let artist = defaultArtist;

    try {
        const descPath = path.join(dirPath, 'description.txt');
        if (fs.existsSync(descPath)) {
            description = fs.readFileSync(descPath, 'utf8').trim();
        }
    } catch (e) {
        console.error(`Error reading description.txt in ${dirPath}:`, e.message);
    }

    try {
        const authorPath = path.join(dirPath, 'author.txt');
        if (fs.existsSync(authorPath)) {
            author = fs.readFileSync(authorPath, 'utf8').trim();
        }
    } catch (e) {
        console.error(`Error reading author.txt in ${dirPath}:`, e.message);
    }

    try {
        const artistPath = path.join(dirPath, 'artist.txt');
        if (fs.existsSync(artistPath)) {
            artist = fs.readFileSync(artistPath, 'utf8').trim();
        }
    } catch (e) {
        console.error(`Error reading artist.txt in ${dirPath}:`, e.message);
    }

    try {
        let tagsContent = '';
        const tagsPath = path.join(dirPath, 'tags.txt');
        const genresPath = path.join(dirPath, 'genres.txt');
        
        if (fs.existsSync(tagsPath)) {
            tagsContent = fs.readFileSync(tagsPath, 'utf8');
        } else if (fs.existsSync(genresPath)) {
            tagsContent = fs.readFileSync(genresPath, 'utf8');
        }

        if (tagsContent) {
            // Split by commas, semicolons, or newlines
            genres = tagsContent
                .split(/[\n,;]+/)
                .map(t => t.trim())
                .filter(t => t.length > 0);
        }
    } catch (e) {
        console.error(`Error reading tags/genres file in ${dirPath}:`, e.message);
    }

    return { description, genres, author, artist };
};

// ============================================================================
// COMIC / MANGA ENDPOINTS (Mihon/Tachiyomi Extension)
// ============================================================================

// Catalog list & Search
app.get('/manga', (req, res) => {
    const { query } = req.query;
    try {
        const dirs = fs.readdirSync(COMICS_DIR, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
        
        let mangaList = dirs.map(dirName => {
            const mangaPath = path.join(COMICS_DIR, dirName);
            
            // Search for local cover image inside the manga folder (e.g. cover.jpg or cover.jpg.enc)
            let coverUrl = 'https://picsum.photos/400/600?random=10';
            const coverFile = fs.readdirSync(mangaPath)
                .find(file => file.toLowerCase().startsWith('cover.') && /\.(jpg|jpeg|png|webp)(\.enc)?$/i.test(file));
            
            if (coverFile) {
                const clientFile = coverFile.toLowerCase().endsWith('.enc') ? coverFile.slice(0, -4) : coverFile;
                coverUrl = `${req.protocol}://${req.get('host')}/static/comics/${encodeURIComponent(dirName)}/${encodeURIComponent(clientFile)}?v=${Math.round(fs.statSync(path.join(mangaPath, coverFile)).mtimeMs)}`;
            }
            
            return {
                id: dirName,
                title: dirName,
                coverUrl: coverUrl
            };
        });
        
        if (query) {
            mangaList = mangaList.filter(m => {
                const titleMatch = m.title.toLowerCase().includes(query.toLowerCase());
                
                // Also check if any local tags match the search query
                const mangaPath = path.join(COMICS_DIR, m.id);
                const metadata = readMetadataFiles(mangaPath, '', []);
                const tagMatch = metadata.genres.some(tag => tag.toLowerCase().includes(query.toLowerCase()));
                
                return titleMatch || tagMatch;
            });
        }
        
        res.json({ manga: mangaList, hasNextPage: false });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Latest Updates
app.get('/manga/latest', (req, res) => {
    res.redirect(`/manga?page=${req.query.page || 1}`);
});

// Manga Details
app.get('/manga/:mangaId', (req, res) => {
    const { mangaId } = req.params;
    const mangaPath = path.join(COMICS_DIR, mangaId);
    if (!fs.existsSync(mangaPath)) {
        return res.status(404).json({ error: "Manga not found" });
    }
    
    try {
        let coverUrl = 'https://picsum.photos/400/600?random=10';
        const coverFile = fs.readdirSync(mangaPath)
            .find(file => file.toLowerCase().startsWith('cover.') && /\.(jpg|jpeg|png|webp)(\.enc)?$/i.test(file));
        if (coverFile) {
            const clientFile = coverFile.toLowerCase().endsWith('.enc') ? coverFile.slice(0, -4) : coverFile;
            coverUrl = `${req.protocol}://${req.get('host')}/static/comics/${encodeURIComponent(mangaId)}/${encodeURIComponent(clientFile)}?v=${Math.round(fs.statSync(path.join(mangaPath, coverFile)).mtimeMs)}`;
        }

        const defaultDesc = `Local comic scanned dynamically from folder: ${mangaPath}`;
        const defaultGenres = ["Local", "Scanned"];
        const metadata = readMetadataFiles(mangaPath, defaultDesc, defaultGenres, "Local Archive", "Local Archive");

        res.json({
            title: mangaId,
            author: metadata.author,
            artist: metadata.artist,
            description: metadata.description,
            status: "ongoing",
            genres: metadata.genres,
            coverUrl: coverUrl
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Chapter List
app.get('/manga/:mangaId/chapters', (req, res) => {
    const { mangaId } = req.params;
    const mangaPath = path.join(COMICS_DIR, mangaId);
    if (!fs.existsSync(mangaPath)) {
        return res.status(404).json({ error: "Manga not found" });
    }
    
    try {
        // Each directory inside the manga folder represents a chapter
        const chapters = fs.readdirSync(mangaPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => {
                const chPath = path.join(mangaPath, dirent.name);
                const stat = fs.statSync(chPath);
                return {
                    id: `${mangaId}/${dirent.name}`, // Encoded unique path
                    name: dirent.name,
                    timestamp: Math.round(stat.mtimeMs)
                };
            });
        
        // Sort chapters naturally newest-first (descending)
        chapters.sort((a, b) => naturalCompare(b.name, a.name));
        res.json(chapters);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Chapter Pages
app.get('/chapters/:mangaId/:chapterName/pages', (req, res) => {
    const { mangaId, chapterName } = req.params;
    const chPath = path.join(COMICS_DIR, mangaId, chapterName);
    if (!fs.existsSync(chPath)) {
        return res.status(404).json({ error: "Chapter directory not found" });
    }
    
    try {
        const files = fs.readdirSync(chPath)
            .filter(file => /\.(jpg|jpeg|png|webp|gif)(\.enc)?$/i.test(file))
            .sort(naturalCompare);
        
        const pages = files.map(file => {
            const clientFile = file.toLowerCase().endsWith('.enc') ? file.slice(0, -4) : file;
            const stat = fs.statSync(path.join(chPath, file));
            return `${req.protocol}://${req.get('host')}/static/comics/${encodeURIComponent(mangaId)}/${encodeURIComponent(chapterName)}/${encodeURIComponent(clientFile)}?v=${Math.round(stat.mtimeMs)}`;
        });
        
        res.json({ pages });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================================================
// ANIME / VIDEO ENDPOINTS (Aniyomi Video Extension)
// ============================================================================

// Catalog list & Search
app.get('/anime', (req, res) => {
    const { query } = req.query;
    try {
        const dirs = fs.readdirSync(VIDEOS_DIR, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
        
        let animeList = dirs.map(dirName => {
            const animePath = path.join(VIDEOS_DIR, dirName);
            
            // Search for local cover image inside the anime folder
            let coverUrl = 'https://picsum.photos/400/600?random=20';
            const coverFile = fs.readdirSync(animePath)
                .find(file => file.toLowerCase().startsWith('cover.') && /\.(jpg|jpeg|png|webp)(\.enc)?$/i.test(file));
            
            if (coverFile) {
                const clientFile = coverFile.toLowerCase().endsWith('.enc') ? coverFile.slice(0, -4) : coverFile;
                coverUrl = `${req.protocol}://${req.get('host')}/static/videos/${encodeURIComponent(dirName)}/${encodeURIComponent(clientFile)}`;
            }
            
            return {
                id: dirName,
                title: dirName,
                coverUrl: coverUrl
            };
        });
        
        if (query) {
            animeList = animeList.filter(a => {
                const titleMatch = a.title.toLowerCase().includes(query.toLowerCase());
                
                // Also check if any local tags match the search query
                const animePath = path.join(VIDEOS_DIR, a.id);
                const metadata = readMetadataFiles(animePath, '', []);
                const tagMatch = metadata.genres.some(tag => tag.toLowerCase().includes(query.toLowerCase()));
                
                return titleMatch || tagMatch;
            });
        }
        res.json({ anime: animeList, hasNextPage: false });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Latest Updates
app.get('/anime/latest', (req, res) => {
    res.redirect(`/anime?page=${req.query.page || 1}`);
});

// Anime Details
app.get('/anime/:animeId', (req, res) => {
    const { animeId } = req.params;
    const animePath = path.join(VIDEOS_DIR, animeId);
    if (!fs.existsSync(animePath)) {
        return res.status(404).json({ error: "Anime not found" });
    }
    
    try {
        let coverUrl = 'https://picsum.photos/400/600?random=20';
        const coverFile = fs.readdirSync(animePath)
            .find(file => file.toLowerCase().startsWith('cover.') && /\.(jpg|jpeg|png|webp)(\.enc)?$/i.test(file));
        if (coverFile) {
            const clientFile = coverFile.toLowerCase().endsWith('.enc') ? coverFile.slice(0, -4) : coverFile;
            coverUrl = `${req.protocol}://${req.get('host')}/static/videos/${encodeURIComponent(animeId)}/${encodeURIComponent(clientFile)}`;
        }

        const defaultDesc = `Local video files scanned dynamically from folder: ${animePath}`;
        const defaultGenres = ["Local", "Streaming"];
        const metadata = readMetadataFiles(animePath, defaultDesc, defaultGenres, "Local Directory", "Local Directory");

        res.json({
            title: animeId,
            author: metadata.author,
            artist: metadata.artist,
            description: metadata.description,
            status: "completed",
            genres: metadata.genres,
            coverUrl: coverUrl
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Episode List
app.get('/anime/:animeId/episodes', (req, res) => {
    const { animeId } = req.params;
    const animePath = path.join(VIDEOS_DIR, animeId);
    if (!fs.existsSync(animePath)) {
        return res.status(404).json({ error: "Anime not found" });
    }
    
    try {
        // Scans for valid video formats inside the directory (including .enc)
        const files = fs.readdirSync(animePath)
            .filter(file => /\.(mp4|mkv|avi|webm|m4v)(\.enc)?$/i.test(file))
            .sort(naturalCompare);
        
        const episodes = files.map(file => {
            const filePath = path.join(animePath, file);
            const stat = fs.statSync(filePath);
            
            // Try to extract an episode number from filename (e.g. "Episode 03.mp4" -> 3.0)
            const epNumMatch = file.match(/\d+/);
            const epNum = epNumMatch ? parseFloat(epNumMatch[0]) : -1.0;
            
            // Strip extensions for clean display name (handling .enc as well)
            let cleanName = file;
            if (file.toLowerCase().endsWith('.enc')) {
                cleanName = file.slice(0, -4);
            }
            cleanName = path.parse(cleanName).name;
            
            // Strip .enc from the file ID so the client requests standard extensions
            const clientFile = file.toLowerCase().endsWith('.enc') ? file.slice(0, -4) : file;
            
            return {
                id: `${animeId}/${clientFile}`,
                name: cleanName,
                timestamp: Math.round(stat.mtimeMs),
                episodeNumber: epNum
            };
        });
        
        // Sort episodes newest-first (descending)
        episodes.sort((a, b) => b.episodeNumber - a.episodeNumber);
        res.json(episodes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Episode Playable Video Streams
app.get('/episodes/:animeId/:fileName/videos', (req, res) => {
    const { animeId, fileName } = req.params;
    let filePath = path.join(VIDEOS_DIR, animeId, fileName);

    if (!fs.existsSync(filePath)) {
        if (fs.existsSync(filePath + '.enc')) {
            filePath = filePath + '.enc';
        } else {
            return res.status(404).json({ error: "Episode file not found" });
        }
    }
    
    // Serve direct streaming link pointing to express.static route (client requests it without .enc extension)
    const streamUrl = `${req.protocol}://${req.get('host')}/static/videos/${encodeURIComponent(animeId)}/${encodeURIComponent(fileName)}`;
    
    res.json({
        videos: [
            {
                quality: "Local Direct (Original)",
                videoUrl: streamUrl
            }
        ]
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`  Unified LOCAL MEDIA Server running on port ${PORT}`);
    console.log(`  Local Endpoint: http://localhost:${PORT}`);
    console.log(`  Comics Root:    ${COMICS_DIR}`);
    console.log(`  Videos Root:    ${VIDEOS_DIR}`);
    console.log(`  Auth Token Required: ${API_TOKEN ? API_TOKEN : "None"}`);
    console.log(`  XOR Cipher Active:   ${XOR_KEY !== "MySecretXORKey" ? "Custom Key" : "Default Key"}`);
    console.log(`=======================================================`);
});
