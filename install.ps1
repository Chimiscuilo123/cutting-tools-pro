#Requires -Version 5.1
<#
    Installer for the "Cutting Tools PRO" CEP extension for Adobe Illustrator.

    - Copies the extension into the current user's CEP extensions folder.
    - Enables Developer Mode (PlayerDebugMode) so unsigned extensions can load.
    - Installs the optional Python packages used by silhouettes and CWPRJ when Python 3 is available.
    - Verifies the panel, the modules, and all 15 tools.
#>
[CmdletBinding()]
param(
    [string]$Destination,
    [switch]$NoDebugMode,
    [switch]$SkipPythonDeps,
    [string]$PythonExe
)

$ErrorActionPreference = 'Stop'

$bundleId = 'com.diegotools.herramientascorte'
$productName = 'Cutting Tools PRO'
$source = Join-Path $PSScriptRoot 'extension'
$manifestPath = Join-Path $source 'CSXS\manifest.xml'
$version = '1.1.2'
if (Test-Path -LiteralPath $manifestPath) {
    try {
        [xml]$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8
        if ($manifest.ExtensionManifest.ExtensionBundleVersion) {
            $version = [string]$manifest.ExtensionManifest.ExtensionBundleVersion
        }
    }
    catch { }
}

function Write-Line([string]$Text, [string]$Color = 'Gray') {
    Write-Host $Text -ForegroundColor $Color
}

Write-Line ''
Write-Line "  $productName" 'Cyan'
Write-Line "  Version $version" 'DarkGray'
Write-Line '  ---------------------------------------------' 'DarkGray'

if (-not (Test-Path -LiteralPath $manifestPath)) {
    throw "The extension was not found in '$source'. Keep install.ps1 next to the 'extension' folder."
}

if (-not $Destination) {
    $Destination = Join-Path $env:APPDATA "Adobe\CEP\extensions\$bundleId"
}

# Resolve relative destinations so the mirror cleanup below compares full paths.
$Destination = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)

# ---------------------------------------------------------------- 1. Developer Mode
if (-not $NoDebugMode) {
    foreach ($v in 9..12) {
        $key = "HKCU:\Software\Adobe\CSXS.$v"
        if (-not (Test-Path $key)) {
            New-Item -Path $key -Force | Out-Null
        }
        New-ItemProperty -Path $key -Name 'PlayerDebugMode' -Value '1' -PropertyType String -Force | Out-Null
    }
    Write-Line '  [1/4] Developer Mode enabled (CSXS 9 to 12).' 'Green'
}
else {
    Write-Line '  [1/4] Developer Mode skipped (-NoDebugMode).' 'DarkYellow'
}

# ---------------------------------------------------------------- 2. Copy
Write-Line '  [2/4] Copying files...' 'Green'
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
Copy-Item -Path (Join-Path $source '*') -Destination $Destination -Recurse -Force

# Mirror the source files; preserve the optional Python packages in python-deps.
$sourceFiles = @{}
Get-ChildItem $source -Recurse -File | ForEach-Object { $sourceFiles[$_.FullName.Substring($source.Length + 1)] = $true }
$leftovers = @()
Get-ChildItem $Destination -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($Destination.Length + 1)
    if (-not $relative.StartsWith('python-deps\')) {
        if (-not $sourceFiles.ContainsKey($relative)) {
            $leftovers += $_.FullName
        }
    }
}
if ($leftovers.Count -gt 0) {
    $leftovers | ForEach-Object { Remove-Item -LiteralPath $_ -Force }
    Write-Host "        ($($leftovers.Count) old file(s) removed)" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------- 3. Verification
$jsxSource = @(Get-ChildItem (Join-Path $source 'jsx') -Filter '*.jsx' -File -ErrorAction SilentlyContinue)
$jsx = @(Get-ChildItem (Join-Path $Destination 'jsx') -Filter '*.jsx' -File -ErrorAction SilentlyContinue)
$missing = @()
foreach ($required in @('index.html', 'CSXS\manifest.xml', 'js\workspace.js', 'js\model.js', 'js\cwprj.js', 'js\exporter.js', 'js\i18n.js', 'js\colorpicker.js', 'js\silueta-auto.js', 'python\cwprj_a_svg.py', 'python\svg_a_cwprj.py', 'python\siluetas.py', 'python\siluetas_lote.py', 'js\layout.js', 'js\preview.js', 'js\host.js', 'js\tools.js', 'js\machines.js', 'js\ui.js', 'js\cep.js', 'css\panel.css', 'icons\panel.png')) {
    if (-not (Test-Path (Join-Path $Destination $required))) {
        $missing += $required
    }
}

if ($missing.Count -gt 0) {
    throw "Incomplete installation. Missing: $($missing -join ', ')"
}
$totalSource = @(Get-ChildItem -LiteralPath $source -Recurse -File).Count
$totalDestination = @(Get-ChildItem -LiteralPath $Destination -Recurse -File | Where-Object {
    -not $_.FullName.Substring($Destination.Length + 1).StartsWith('python-deps\')
}).Count
if ($totalSource -ne $totalDestination) {
    throw "The installation is incomplete: $totalDestination files out of $totalSource."
}
if ($jsx.Count -ne $jsxSource.Count) {
    Write-Host "  Warning: there are $($jsx.Count) installed scripts and $($jsxSource.Count) in the package." -ForegroundColor DarkYellow
}
Write-Line "  [3/4] Verified: $($jsx.Count) tools + panel." 'Green'

# ---------------------------------------------------------------- 4. Python dependencies
if ($SkipPythonDeps) {
    Write-Line '  [4/4] Python dependencies skipped (-SkipPythonDeps).' 'DarkYellow'
}
else {
    $pythonSetup = Join-Path $PSScriptRoot 'setup-python.ps1'
    if (Test-Path -LiteralPath $pythonSetup -PathType Leaf) {
        & $pythonSetup -Target (Join-Path $Destination 'python-deps') -PythonExe $PythonExe
        $pythonResult = $LASTEXITCODE
        if ($pythonResult -eq 2) {
            Write-Line '        Optional Python features will need Python 3 installed.' 'DarkYellow'
        }
        elseif ($pythonResult -ne 0) {
            Write-Line '        You can retry the Python setup with setup-python.bat.' 'DarkYellow'
        }
    }
    else {
        Write-Line '  [4/4] setup-python.ps1 not found; Python features were not configured.' 'DarkYellow'
    }
}

# ---------------------------------------------------------------- Summary
Write-Line ''
Write-Line '  Installed to:' 'Gray'
Write-Line "    $Destination" 'White'
Write-Line ''

$illustrator = Get-Process -Name Illustrator -ErrorAction SilentlyContinue
if ($illustrator) {
    Write-Line '  Illustrator is open: close it and reopen it so the new extension' 'Yellow'
    Write-Line '  is detected.' 'Yellow'
}
else {
    Write-Line '  Open Illustrator and go to:' 'Gray'
    Write-Line '    Window > Extensions > Cutting Tools PRO' 'White'
}
Write-Line ''
Write-Line '  If it does not appear in the menu, run diagnostics.bat.' 'DarkGray'
Write-Line ''
