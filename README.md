# 🚀 Unified Local Media Server & Android Extensions

A robust, private, and secure self-hosted media server ecosystem designed to stream your local manga archives and video libraries directly to **Mihon/Tachiyomi** (Manga) and **Aniyomi** (Anime/Video) Android clients. 

This repository contains the Node.js media server, custom Android extension sources, and powerful automated scripts for local encryption, icon scaling, and production compilation.

---

## 🌟 Key Features

### 📁 Smart Local Media Scanning
*   **Comics/Manga:** Automatically parses directories into chapters and serves high-quality page images recursively.
*   **Anime/Videos:** Automatically scans directories for playable video files (`.mp4`, `.mkv`, `.avi`, `.webm`, `.m4v`), maps them to episodes, and extracts episode indices.

### 🔒 On-The-Fly XOR Stream Encryption
*   Keep your source files fully secure and scrambled on disk (e.g., `01.mp4.enc`, `cover.jpg.enc`).
*   **On-The-Fly Deciphering:** The server dynamically decodes files in-memory on request.
*   **Video Seeking:** Fully supports **HTTP Range Requests**—stream ciphers decrypt *only* the requested byte boundaries, enabling instant video seeking and minimal CPU/RAM overhead.
*   **Format Hiding:** Serves standard URLs (e.g., `01.mp4`) to the client, preventing native media players (like ExoPlayer) from rejecting the stream.

### 📝 Local File Metadata Override
Ditch hardcoded values! Add custom info to any manga or anime by adding optional text files inside the directory:
*   `description.txt` - Expose custom synopsis/descriptions.
*   `tags.txt` (or `genres.txt`) - Define comma-separated categories (e.g. `Adventure, Sci-Fi, Local`).
*   `author.txt` - Customize the author's name.
*   `artist.txt` - Customize the artist's name.
*   **Tag Search:** Mihon/Aniyomi catalog searches filter dynamically through **both entry titles and custom tags**.


---

## 📁 Repository Structure

```
├── build-env/             # Pre-configured compilation environments
│   ├── aniyomi/           # Aniyomi video extension workspace
│   └── keiyoushi/         # Mihon/Tachiyomi manga extension workspace
├── media/                 # Root media storage directory
│   ├── comics/            # Scanned manga archives
│   └── videos/            # Scanned video libraries
├── server/                # Express.js media streaming server
│   ├── server.js          # Core server code (dynamic deciphering & range requests)
│   └── Dockerfile         # Container deployment configuration
├── src/                   # Source of truth extension source codes (Kotlin)
│   └── all/
│       ├── customserver/       # Comic extension source code
│       └── customvideoserver/  # Video extension source code
├── .env                   # Server configuration variables
├── build.ps1              # Automation build script (Gradle compiler)
├── encrypt-media.js       # Stream-based local media encryption utility
└── Resize-AppIcons.ps1    # GDI+ icon scaling utility
```

---

## ⚙️ Getting Started

### 1. Configuration (`.env`)
Create or edit the `.env` file in the project root:
```ini
PORT=8080
API_TOKEN=MySecureToken123     # Security token to restrict access
XOR_KEY=MySecureXORKey123      # Key used for file encryption/decryption
```

### 2. Media Encryption Utility (`encrypt-media.js`)
Secure your raw media directories before running the server. The script processes files in streams with **near-zero memory usage**, allowing you to encrypt massive multi-gigabyte video files in seconds.

*   **Encrypt all media assets recursively:**
    ```bash
    node encrypt-media.js encrypt
    ```
    *This renames your files to `*.enc` (e.g., `01.mp4` → `01.mp4.enc`) and deletes the plain originals.*

*   **Decrypt all media assets back to plain files:**
    ```bash
    node encrypt-media.js decrypt
    ```

### 3. Run the Server
*   **Using Node.js directly:**
    ```bash
    node server/server.js
    ```
*   **Using Docker Compose:**
    ```bash
    docker-compose up --build -d
    ```

---

## 📲 Client Extension Setup

Once your server is running, install the generated APKs from your `/apks` directory on your Android device:

1. Open **Mihon/Tachiyomi** (for manga) or **Aniyomi** (for video).
2. Go to **Extensions** $\rightarrow$ **Custom Manga Server** or **Custom Video Server** preferences.
3. Configure the following parameters:
    *   **Server Base URL:** Set to `http://<your-server-local-ip>:8080` (e.g., `http://192.168.1.50:8080`).
    *   **API Token:** Match the `API_TOKEN` defined in your server's `.env` (e.g., `MySecureToken123`).

---

## 🏗️ Building & Customizing Extensions

### Compile Optimized Production APKs
To sync Kotlin modifications, format the code, and compile highly optimized release APKs:
```powershell
.\build.ps1
```
*Compiled APKs will automatically be copied to the `apks/` directory.*

### Scale and Copy App Icons
To replace the default launcher icons with your own custom design, provide a single high-resolution image (1024x1024 px PNG recommended) and run:
```powershell
.\Resize-AppIcons.ps1 -SourcePath "C:\path\to\my-icon.png"
```
*This scales your icon to all standard Android launcher densities (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`) and automatically copies them to the correct resource folders inside `src/` and `build-env/`.*

---

## 🔒 Security Notice
The XOR stream cipher prevents casual browsing, directory indexing, and basic double-clicking of files on the host filesystem. While it provides incredibly lightweight, high-performance stream capabilities, it is not a defense against targeted, sophisticated cryptographic attacks. Keep your server `API_TOKEN` and `XOR_KEY` secure.
