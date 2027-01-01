# Packages clean, store-ready ZIP archives for Firefox (AMO) and Chrome/Chromium.
# Uses forward-slash ZIP paths for strict Firefox Add-ons (AMO) compatibility.

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = $PSScriptRoot
$distDir = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

$baseManifest = Get-Content -Raw (Join-Path $root "manifest.json") | ConvertFrom-Json
$version = $baseManifest.version

$extensionFiles = @(
  "background.js",
  "content-steam.js",
  "app.html",
  "styles.css",
  "icons/icon16.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "src/app.js",
  "src/steamApi.js",
  "src/preloader.js",
  "src/i18n.js"
)

function New-ExtensionZip {
  param(
    [string]$ZipPath,
    [string]$ManifestJson
  )

  if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }

  $zip = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    # Write tailored manifest.json
    $manifestEntry = $zip.CreateEntry("manifest.json", [System.IO.Compression.CompressionLevel]::Optimal)
    $writer = New-Object System.IO.StreamWriter($manifestEntry.Open(), (New-Object System.Text.UTF8Encoding($false)))
    $writer.Write($ManifestJson)
    $writer.Dispose()

    # Add extension runtime files with forward-slash paths
    foreach ($relPath in $extensionFiles) {
      $fullPath = Join-Path $root $relPath
      if (-not (Test-Path $fullPath)) {
        throw "Missing extension file: $relPath"
      }
      $entryName = $relPath -replace '\\', '/'
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip,
        $fullPath,
        $entryName,
        [System.IO.Compression.CompressionLevel]::Optimal
      ) | Out-Null
    }
  } finally {
    $zip.Dispose()
  }
}

# 1. Firefox (AMO) package: background.scripts + browser_specific_settings
$ffManifest = Get-Content -Raw (Join-Path $root "manifest.json") | ConvertFrom-Json
$ffManifest.background = [ordered]@{ scripts = @("background.js") }
$ffJson = ($ffManifest | ConvertTo-Json -Depth 10)
$ffZip = Join-Path $distDir "steam-wishlist-organizer-v$version-firefox.zip"
New-ExtensionZip -ZipPath $ffZip -ManifestJson $ffJson

# 2. Chrome / Edge / Brave / Opera package: background.service_worker, no gecko settings
$chManifest = Get-Content -Raw (Join-Path $root "manifest.json") | ConvertFrom-Json
$chManifest.background = [ordered]@{ service_worker = "background.js" }
$chManifest.PSObject.Properties.Remove("browser_specific_settings")
$chJson = ($chManifest | ConvertTo-Json -Depth 10)
$chZip = Join-Path $distDir "steam-wishlist-organizer-v$version-chrome.zip"
New-ExtensionZip -ZipPath $chZip -ManifestJson $chJson

Write-Output "Built packages:"
Get-ChildItem $distDir -Filter "*.zip" | ForEach-Object {
  Write-Output " - $($_.Name) ($([Math]::Round($_.Length / 1KB, 1)) KB)"
}
