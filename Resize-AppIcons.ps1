[CmdletBinding()]
param (
    [Parameter(Mandatory = $true, HelpMessage = "Path to the high-resolution source image (e.g. 1024x1024 PNG).")]
    [string]$SourcePath,

    [Parameter(Mandatory = $false)]
    [ValidateSet('both', 'customserver', 'customvideoserver')]
    [string]$Extension = 'both',

    [Parameter(Mandatory = $false)]
    [string]$OutputPath = $null,

    [Parameter(Mandatory = $false)]
    [switch]$GeneralApp
)

# Load standard .NET GDI+ assembly for image resizing
try {
    Add-Type -AssemblyName System.Drawing
} catch {
    Write-Error "Failed to load System.Drawing assembly. Ensure you are running this in a Windows environment."
    exit 1
}

# Helper function to resize and save the image
function Resize-Image {
    param (
        [string]$SrcPath,
        [string]$DestPath,
        [int]$Width,
        [int]$Height
    )

    # Convert destination to an absolute path so .NET GDI+ Save works reliably
    if (-not [System.IO.Path]::IsPathRooted($DestPath)) {
        $absoluteDest = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot $DestPath))
    } else {
        $absoluteDest = $DestPath
    }

    $parentDir = Split-Path $absoluteDest
    if (-not (Test-Path $parentDir)) {
        New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
    }

    try {
        # Load the original image file
        $srcImage = [System.Drawing.Image]::FromFile($SrcPath)
        
        # Create a blank destination bitmap with high-quality rendering support
        $destBitmap = New-Object System.Drawing.Bitmap($Width, $Height)
        $graphics = [System.Drawing.Graphics]::FromImage($destBitmap)
        
        # Configure high-quality options
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        
        # Draw and scale the source image into the destination bitmap
        $graphics.DrawImage($srcImage, 0, 0, $Width, $Height)
        
        # Save scaled image in PNG format
        $destBitmap.Save($absoluteDest, [System.Drawing.Imaging.ImageFormat]::Png)
        
        Write-Host "  [+] Resized & Copied: $absoluteDest ($Width x $Height px)" -ForegroundColor Green
    }
    catch {
        Write-Error "  [-] Failed to resize/save image to $absoluteDest. Error: $_"
    }
    finally {
        # Dispose system resources to avoid file locks
        if ($null -ne $graphics) { $graphics.Dispose() }
        if ($null -ne $destBitmap) { $destBitmap.Dispose() }
        if ($null -ne $srcImage) { $srcImage.Dispose() }
    }
}

# Resolve target absolute paths
$resolvedSource = Resolve-Path $SourcePath
if (-not (Test-Path $resolvedSource)) {
    Write-Error "Source file not found at: $SourcePath"
    exit 1
}

Write-Host "Starting App Icon scaling workflow..." -ForegroundColor Cyan
Write-Host "Source Image: $resolvedSource`n" -ForegroundColor Gray

if ($GeneralApp) {
    if ([string]::IsNullOrEmpty($OutputPath)) {
        Write-Error "OutputPath is required when using -GeneralApp switch."
        exit 1
    }
    $absoluteOutput = [System.IO.Path]::GetFullPath($OutputPath)
    Write-Host "--- Generating General App Icons (Android & iOS Sets) ---" -ForegroundColor Yellow
    Write-Host "Output Directory: $absoluteOutput`n" -ForegroundColor Gray

    # 1. Android Set
    $androidRoot = Join-Path $absoluteOutput "android"
    $androidIcons = @(
        @{ Path = "res/mipmap-mdpi/ic_launcher.png"; Size = 48 },
        @{ Path = "res/mipmap-hdpi/ic_launcher.png"; Size = 72 },
        @{ Path = "res/mipmap-xhdpi/ic_launcher.png"; Size = 96 },
        @{ Path = "res/mipmap-xxhdpi/ic_launcher.png"; Size = 144 },
        @{ Path = "res/mipmap-xxxhdpi/ic_launcher.png"; Size = 192 },
        @{ Path = "play_store_market_icon.png"; Size = 512 }
    )
    foreach ($icon in $androidIcons) {
        Resize-Image -SrcPath $resolvedSource -DestPath (Join-Path $androidRoot $icon.Path) -Width $icon.Size -Height $icon.Size
    }

    # 2. iOS Set
    $iosRoot = Join-Path $absoluteOutput "ios/AppIcon.appiconset"
    $iosIcons = @(
        @{ Name = "icon-20@2x.png"; Size = 40 }, @{ Name = "icon-20@3x.png"; Size = 60 },
        @{ Name = "icon-29@2x.png"; Size = 58 }, @{ Name = "icon-29@3x.png"; Size = 87 },
        @{ Name = "icon-40@2x.png"; Size = 80 }, @{ Name = "icon-40@3x.png"; Size = 120 },
        @{ Name = "icon-60@2x.png"; Size = 120 }, @{ Name = "icon-60@3x.png"; Size = 180 },
        @{ Name = "icon-20-ipad@1x.png"; Size = 20 }, @{ Name = "icon-20-ipad@2x.png"; Size = 40 },
        @{ Name = "icon-29-ipad@1x.png"; Size = 29 }, @{ Name = "icon-29-ipad@2x.png"; Size = 58 },
        @{ Name = "icon-40-ipad@1x.png"; Size = 40 }, @{ Name = "icon-40-ipad@2x.png"; Size = 80 },
        @{ Name = "icon-76@1x.png"; Size = 76 }, @{ Name = "icon-76@2x.png"; Size = 152 },
        @{ Name = "icon-83.5@2x.png"; Size = 167 }, @{ Name = "icon-1024.png"; Size = 1024 }
    )
    foreach ($icon in $iosIcons) {
        Resize-Image -SrcPath $resolvedSource -DestPath (Join-Path $iosRoot $icon.Name) -Width $icon.Size -Height $icon.Size
    }
    
    # Generate Contents.json
    $contentsJson = '{"images":[{"size":"20x20","idiom":"iphone","filename":"icon-20@2x.png","scale":"2x"},{"size":"20x20","idiom":"iphone","filename":"icon-20@3x.png","scale":"3x"},{"size":"29x29","idiom":"iphone","filename":"icon-29@2x.png","scale":"2x"},{"size":"29x29","idiom":"iphone","filename":"icon-29@3x.png","scale":"3x"},{"size":"40x40","idiom":"iphone","filename":"icon-40@2x.png","scale":"2x"},{"size":"40x40","idiom":"iphone","filename":"icon-40@3x.png","scale":"3x"},{"size":"60x60","idiom":"iphone","filename":"icon-60@2x.png","scale":"2x"},{"size":"60x60","idiom":"iphone","filename":"icon-60@3x.png","scale":"3x"},{"size":"20x20","idiom":"ipad","filename":"icon-20-ipad@1x.png","scale":"1x"},{"size":"20x20","idiom":"ipad","filename":"icon-20-ipad@2x.png","scale":"2x"},{"size":"29x29","idiom":"ipad","filename":"icon-29-ipad@1x.png","scale":"1x"},{"size":"29x29","idiom":"ipad","filename":"icon-29-ipad@2x.png","scale":"2x"},{"size":"40x40","idiom":"ipad","filename":"icon-40-ipad@1x.png","scale":"1x"},{"size":"40x40","idiom":"ipad","filename":"icon-40-ipad@2x.png","scale":"2x"},{"size":"76x76","idiom":"ipad","filename":"icon-76@1x.png","scale":"1x"},{"size":"76x76","idiom":"ipad","filename":"icon-76@2x.png","scale":"2x"},{"size":"83.5x83.5","idiom":"ipad","filename":"icon-83.5@2x.png","scale":"2x"},{"size":"1024x1024","idiom":"ios-marketing","filename":"icon-1024.png","scale":"1x"}],"info":{"version":1,"author":"xcode"}}'
    $contentsJson | Out-File -FilePath (Join-Path $iosRoot "Contents.json") -Encoding utf8 -Force
    Write-Host "  [+] Generated Contents.json for Xcode" -ForegroundColor Green
}
else {
    # Extension Icon copying mode (default)
    Write-Host "--- Copying extension icons to workspace resources ---" -ForegroundColor Yellow
    
    # Standard Android densities to generate
    $densities = @(
        @{ Name = "mipmap-mdpi"; Size = 48 },
        @{ Name = "mipmap-hdpi"; Size = 72 },
        @{ Name = "mipmap-xhdpi"; Size = 96 },
        @{ Name = "mipmap-xxhdpi"; Size = 144 },
        @{ Name = "mipmap-xxxhdpi"; Size = 192 }
    )

    # Comic extension (customserver / keiyoushi)
    if ($Extension -eq 'both' -or $Extension -eq 'customserver') {
        Write-Host "Processing Custom Server (Comic) extension..." -ForegroundColor Gray
        foreach ($d in $densities) {
            $subPath = "res/$($d.Name)/ic_launcher.png"
            $srcDest = "src/all/customserver/$subPath"
            $buildDest = "build-env/keiyoushi/src/all/customserver/$subPath"

            # Update source directory (source of truth)
            Resize-Image -SrcPath $resolvedSource -DestPath $srcDest -Width $d.Size -Height $d.Size
            # Update build environment directory
            Resize-Image -SrcPath $resolvedSource -DestPath $buildDest -Width $d.Size -Height $d.Size
        }
    }

    # Video extension (customvideoserver / aniyomi)
    if ($Extension -eq 'both' -or $Extension -eq 'customvideoserver') {
        Write-Host "Processing Custom Video Server (Video) extension..." -ForegroundColor Gray
        foreach ($d in $densities) {
            $subPath = "res/$($d.Name)/ic_launcher.png"
            $srcDest = "src/all/customvideoserver/$subPath"
            $buildDest = "build-env/aniyomi/src/all/customvideoserver/$subPath"

            # Update source directory (source of truth)
            Resize-Image -SrcPath $resolvedSource -DestPath $srcDest -Width $d.Size -Height $d.Size
            # Update build environment directory
            Resize-Image -SrcPath $resolvedSource -DestPath $buildDest -Width $d.Size -Height $d.Size
        }
    }
}

Write-Host "`nAll operations completed successfully!" -ForegroundColor Cyan
