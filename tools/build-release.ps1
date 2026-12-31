#Requires -Version 5.1
<#
    Builds the files published to GitHub Releases:
    - Cutting-Tools-PRO-vX.zip       (portable installer BAT + extension + documentation)
    - Install-Cutting-Tools-vX.exe   (self-contained installer for Windows)
    - SHA256SUMS.txt
#>
[CmdletBinding()]
param(
    [string]$Version,
    [switch]$SkipExe
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$extension = Join-Path $root 'extension'
$manifestPath = Join-Path $extension 'CSXS\manifest.xml'
$screenshots = Join-Path $root 'screenshots'
$requiredScreenshots = @(
    'hero.png', 'workspace.png', 'arrange-layers.png', 'silhouettes.png',
    'exporter.png', 'color-picker.png', 'guides.png', 'narrow-panel.png'
)

if (-not (Test-Path -LiteralPath $manifestPath)) {
    throw "Manifest not found: $manifestPath"
}
if (-not $Version) {
    [xml]$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8
    $Version = [string]$manifest.ExtensionManifest.ExtensionBundleVersion
}
if (-not $Version) {
    throw 'Could not determine the version. Pass -Version 1.1.2.'
}

if (-not (Test-Path -LiteralPath $screenshots)) {
    throw "Screenshots folder not found: $screenshots"
}
$missingScreenshots = @($requiredScreenshots | Where-Object { -not (Test-Path -LiteralPath (Join-Path $screenshots $_) -PathType Leaf) })
if ($missingScreenshots.Count -gt 0) {
    throw "Missing required screenshots in ${screenshots}: $($missingScreenshots -join ', ')"
}

$dist = Join-Path $root 'dist'
if (Test-Path -LiteralPath $dist) {
    $resolvedDist = (Resolve-Path -LiteralPath $dist).Path
    if ($resolvedDist -ne [System.IO.Path]::GetFullPath($dist)) {
        throw "Unexpected dist path: $resolvedDist"
    }
    Remove-Item -LiteralPath $dist -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $dist | Out-Null

$stage = Join-Path $env:TEMP ('cutting-tools-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $stage | Out-Null

function Copy-PortableFile {
    param([string]$Name)
    $from = Join-Path $root $Name
    if (-not (Test-Path -LiteralPath $from)) {
        throw "Required portable file not found: $from"
    }
    Copy-Item -LiteralPath $from -Destination (Join-Path $portableRoot $Name) -Force
}

try {
    Write-Host ''
    Write-Host "  Packaging Cutting Tools PRO v$Version" -ForegroundColor Cyan
    Write-Host '  ---------------------------------------------' -ForegroundColor DarkGray

    # ------------------------------------------------------------ Portable ZIP
    $portableRoot = Join-Path $stage "Cutting-Tools-PRO-v$Version"
    New-Item -ItemType Directory -Force -Path $portableRoot | Out-Null
    Copy-Item -LiteralPath $extension -Destination (Join-Path $portableRoot 'extension') -Recurse -Force

    foreach ($name in @(
        'install.bat', 'install.ps1',
        'setup-python.bat', 'setup-python.ps1',
        'uninstall.bat', 'uninstall.ps1',
        'diagnostics.bat', 'diagnostics.ps1',
        'README.md', 'CHANGELOG.md', 'HOW-TO-INSTALL.txt', 'requirements.txt'
    )) {
        Copy-PortableFile $name
    }

    $portableScreenshots = Join-Path $portableRoot 'screenshots'
    New-Item -ItemType Directory -Force -Path $portableScreenshots | Out-Null
    foreach ($name in $requiredScreenshots) {
        Copy-Item -LiteralPath (Join-Path $screenshots $name) -Destination (Join-Path $portableScreenshots $name) -Force
    }

    $zipPath = Join-Path $dist "Cutting-Tools-PRO-v$Version.zip"
    Compress-Archive -Path $portableRoot -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Host "  [1/3] Portable ZIP: $([System.IO.Path]::GetFileName($zipPath))" -ForegroundColor Green

    # ------------------------------------------------------------ Installer EXE
    $exePath = Join-Path $dist "Install-Cutting-Tools-v$Version.exe"
    if ($SkipExe) {
        Write-Host '  [2/3] EXE skipped (-SkipExe).' -ForegroundColor DarkYellow
    }
    else {
        $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        if (-not (Test-Path -LiteralPath $csc)) {
            throw "csc.exe not found at $csc"
        }

        $payloadDir = Join-Path $stage 'payload'
        New-Item -ItemType Directory -Force -Path $payloadDir | Out-Null
        Copy-Item -LiteralPath $extension -Destination (Join-Path $payloadDir 'extension') -Recurse -Force
        Copy-Item -LiteralPath (Join-Path $root 'install.ps1') -Destination (Join-Path $payloadDir 'install.ps1') -Force
        Copy-Item -LiteralPath (Join-Path $root 'setup-python.ps1') -Destination (Join-Path $payloadDir 'setup-python.ps1') -Force
        Copy-Item -LiteralPath (Join-Path $root 'requirements.txt') -Destination (Join-Path $payloadDir 'requirements.txt') -Force
        $payloadZip = Join-Path $stage 'payload.zip'
        Compress-Archive -Path (Join-Path $payloadDir '*') -DestinationPath $payloadZip -CompressionLevel Optimal

        $installerSource = Join-Path $PSScriptRoot 'Installer.cs'
        if (-not (Test-Path -LiteralPath $installerSource)) {
            throw "Installer source not found: $installerSource"
        }
        $icon = Join-Path $PSScriptRoot 'installer.ico'
        if (-not (Test-Path -LiteralPath $icon)) {
            throw "Installer icon not found: $icon"
        }

        $cscArgs = @(
            '/nologo', '/target:exe', '/optimize+', '/platform:anycpu',
            '/r:System.IO.Compression.dll',
            "/win32icon:$icon",
            "/resource:$payloadZip,payload.zip",
            "/out:$exePath",
            $installerSource
        )
        & $csc @cscArgs
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $exePath)) {
            throw 'Failed to compile the installer EXE.'
        }
        Write-Host "  [2/3] Installer EXE: $([System.IO.Path]::GetFileName($exePath))" -ForegroundColor Green
    }

    # ------------------------------------------------------------ Verification
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        $entries = @($zip.Entries | ForEach-Object { $_.FullName.Replace('\', '/') })
        $requiredEntries = @(
            'install.bat', 'install.ps1',
            'setup-python.bat', 'setup-python.ps1',
            'uninstall.bat', 'uninstall.ps1',
            'diagnostics.bat', 'diagnostics.ps1',
            'README.md', 'CHANGELOG.md', 'HOW-TO-INSTALL.txt', 'requirements.txt',
            'extension/index.html', 'extension/CSXS/manifest.xml',
            'extension/js/workspace.js', 'extension/python/siluetas_lote.py'
        )
        foreach ($name in $requiredScreenshots) {
            $requiredEntries += "screenshots/$name"
        }
        foreach ($required in $requiredEntries) {
            $suffix = '/' + $required
            if (-not ($entries | Where-Object { $_ -eq $required -or $_.EndsWith($suffix) })) {
                throw "Missing $required inside the portable ZIP."
            }
        }
        if ($entries | Where-Object { $_ -match '__pycache__|\.pyc$' }) {
            throw 'The portable ZIP contains Python cache files that must not be published.'
        }
    }
    finally {
        $zip.Dispose()
    }

    $hashes = @()
    Get-ChildItem -LiteralPath $dist -File | Where-Object { $_.Name -ne 'SHA256SUMS.txt' } | Sort-Object Name | ForEach-Object {
        $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        $hashes += "$hash *$($_.Name)"
    }
    $hashes | Set-Content -LiteralPath (Join-Path $dist 'SHA256SUMS.txt') -Encoding ASCII
    Write-Host '  [3/3] Verification and SHA256 complete.' -ForegroundColor Green
    Write-Host ''
    Write-Host "  Files generated in: $dist" -ForegroundColor White
    Get-ChildItem -LiteralPath $dist -File | Sort-Object Name | ForEach-Object {
        Write-Host ("    {0}  ({1:N0} KB)" -f $_.Name, ($_.Length / 1KB)) -ForegroundColor Gray
    }
    Write-Host ''
}
finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}
