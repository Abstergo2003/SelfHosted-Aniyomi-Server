# Custom Server Extensions Build & Sync Automation Script
# Runs on Windows PowerShell / PowerShell Core

$ErrorActionPreference = "Stop"

# --- Configuration ---
$JavaHomePath = "C:\Program Files\Java\jdk-23"
$SourceComicsDir = "src/all/customserver"
$SourceVideosDir = "src/all/customvideoserver"
$BuildComicsDir = "build-env/keiyoushi/src/all/customserver"
$BuildVideosDir = "build-env/aniyomi/src/all/customvideoserver"
$OutputApksDir = "apks"

# Colored Output Helpers
function Write-Header ($text) {
    Write-Host "`n=======================================================" -ForegroundColor Cyan
    Write-Host "  $text" -ForegroundColor Cyan
    Write-Host "=======================================================" -ForegroundColor Cyan
}

function Write-Success ($text) {
    Write-Host "  [SUCCESS] $text" -ForegroundColor Green
}

function Write-Info ($text) {
    Write-Host "  [INFO] $text" -ForegroundColor White
}

function Write-WarningMsg ($text) {
    Write-Host "  [WARNING] $text" -ForegroundColor Yellow
}

function Write-ErrorMsg ($text) {
    Write-Host "  [ERROR] $text" -ForegroundColor Red
}

# --- Step 1: Environment Validation ---
Write-Header "Step 1: Validating Environment"

# Verify Java Installation
if (Test-Path $JavaHomePath) {
    $env:JAVA_HOME = $JavaHomePath
    Write-Success "JAVA_HOME set to: $env:JAVA_HOME"
} else {
    Write-WarningMsg "JDK 23 not found at default path: $JavaHomePath"
    # Search for alternative JDKs in standard Program Files directory
    $AlternativeJdks = Get-ChildItem -Path "C:\Program Files\Java\" -Filter "jdk-*" -Directory -ErrorAction SilentlyContinue
    if ($AlternativeJdks) {
        $env:JAVA_HOME = $AlternativeJdks[0].FullName
        Write-Success "Found and selected alternative JDK: $env:JAVA_HOME"
    } else {
        Write-ErrorMsg "No JDK found under C:\Program Files\Java\. Please install a JDK (version 21 or 23 recommended) and update `$JavaHomePath."
        exit 1
    }
}

# Ensure Output Directory exists
if (!(Test-Path $OutputApksDir)) {
    New-Item -ItemType Directory -Path $OutputApksDir | Out-Null
    Write-Info "Created output directory: $OutputApksDir"
}

# --- Step 2: Synchronize Source & Resources ---
Write-Header "Step 2: Synchronizing Source & Resource Files"

# Sync Comic/Manga Extension
Write-Info "Syncing Comic extension files..."
if (Test-Path $BuildComicsDir) {
    # Remove existing files except build folder to prevent conflicts
    Get-ChildItem -Path $BuildComicsDir -Exclude "build" -Recurse | Remove-Item -Recurse -Force
} else {
    New-Item -ItemType Directory -Path $BuildComicsDir | Out-Null
}
Copy-Item -Path "$SourceComicsDir/*" -Destination $BuildComicsDir -Recurse -Force
Write-Success "Comic extension synced."

# Sync Video/Anime Extension
Write-Info "Syncing Video extension files..."
if (Test-Path $BuildVideosDir) {
    Get-ChildItem -Path $BuildVideosDir -Exclude "build" -Recurse | Remove-Item -Recurse -Force
} else {
    New-Item -ItemType Directory -Path $BuildVideosDir | Out-Null
}
Copy-Item -Path "$SourceVideosDir/*" -Destination $BuildVideosDir -Recurse -Force
Write-Success "Video extension synced."

# --- Step 3: Compile Comic Extension (Mihon/Tachiyomi) ---
Write-Header "Step 3: Compiling Comic Extension (Mihon/Tachiyomi) [RELEASE]"
Write-Info "Running Gradle build in build-env/keiyoushi..."

Push-Location "build-env/keiyoushi"
try {
    ./gradlew :src:all:customserver:assembleRelease
    if ($LASTEXITCODE -ne 0) { throw "Gradle compilation failed with exit code $LASTEXITCODE" }
    Write-Success "Comic extension built successfully."
} catch {
    Write-ErrorMsg "Failed to compile Comic extension. Error: $_"
    Pop-Location
    exit 1
}
Pop-Location

# Copy Comic APK to output folder
$ComicApkFolder = "build-env/keiyoushi/src/all/customserver/build/outputs/apk/release"
$ComicApkFile = Get-ChildItem -Path $ComicApkFolder -Filter "*.apk" | Select-Object -First 1
if ($ComicApkFile) {
    $ComicApkSrc = $ComicApkFile.FullName
    $ComicApkDestName = $ComicApkFile.Name
    # Clear old comic APKs from target to prevent cluttering
    Get-ChildItem -Path $OutputApksDir -Filter "tachiyomi-all.customserver-*.apk" | Remove-Item -Force
    Copy-Item -Path $ComicApkSrc -Destination "$OutputApksDir/$ComicApkDestName" -Force
    Write-Success "Copied Comic APK ($ComicApkDestName) to: $OutputApksDir/"
} else {
    Write-ErrorMsg "Comic APK compiled successfully but no .apk file could be found in: $ComicApkFolder"
    exit 1
}

# --- Step 4: Compile Video Extension (Aniyomi) ---
Write-Header "Step 4: Compiling Video Extension (Aniyomi) [RELEASE]"
Write-Info "Running Gradle build in build-env/aniyomi..."

Push-Location "build-env/aniyomi"
try {
    ./gradlew :src:all:customvideoserver:assembleRelease
    if ($LASTEXITCODE -ne 0) { throw "Gradle compilation failed with exit code $LASTEXITCODE" }
    Write-Success "Video extension built successfully."
} catch {
    Write-ErrorMsg "Failed to compile Video extension. Error: $_"
    Pop-Location
    exit 1
}
Pop-Location

# Copy Video APK to output folder
$VideoApkFolder = "build-env/aniyomi/src/all/customvideoserver/build/outputs/apk/release"
$VideoApkFile = Get-ChildItem -Path $VideoApkFolder -Filter "*.apk" | Select-Object -First 1
if ($VideoApkFile) {
    $VideoApkSrc = $VideoApkFile.FullName
    $VideoApkDestName = $VideoApkFile.Name
    # Clear old video APKs from target to prevent cluttering
    Get-ChildItem -Path $OutputApksDir -Filter "aniyomi-all.customvideoserver-*.apk" | Remove-Item -Force
    Copy-Item -Path $VideoApkSrc -Destination "$OutputApksDir/$VideoApkDestName" -Force
    Write-Success "Copied Video APK ($VideoApkDestName) to: $OutputApksDir/"
} else {
    Write-ErrorMsg "Video APK compiled successfully but no .apk file could be found in: $VideoApkFolder"
    exit 1
}

# --- Step 5: Summary ---
Write-Header "Build Completed Successfully!"
Write-Host "  All custom extensions have been compiled and packaged!" -ForegroundColor Green
Write-Host "  You can find the ready-to-install APK files under: $OutputApksDir/" -ForegroundColor White
Write-Host "  - $ComicApkDestName" -ForegroundColor Green
Write-Host "  - $VideoApkDestName`n" -ForegroundColor Green
