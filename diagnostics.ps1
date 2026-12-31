#Requires -Version 5.1
<#
    Diagnostics for the "Cutting Tools PRO" extension.
    Checks the Illustrator installation, CEP runtime, Developer Mode,
    extension files, manifest, and tool registry.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Continue'
$bundleId = 'com.diegotools.herramientascorte'
$destination = Join-Path $env:APPDATA "Adobe\CEP\extensions\$bundleId"
$passed = 0
$warnings = 0
$failed = 0

function Show-Section([string]$title) {
    Write-Host ''
    Write-Host "  $title" -ForegroundColor Cyan
    Write-Host ('  ' + ('-' * 60)) -ForegroundColor DarkGray
}

function Show-Ok([string]$text) { $script:passed++; Write-Host "   [OK]   $text" -ForegroundColor Green }
function Show-Warn([string]$text) { $script:warnings++; Write-Host "   [!]    $text" -ForegroundColor Yellow }
function Show-Fail([string]$text) { $script:failed++; Write-Host "   [X]    $text" -ForegroundColor Red }
function Show-Detail([string]$text) { Write-Host "          $text" -ForegroundColor DarkGray }

Write-Host ''
Write-Host '  DIAGNOSTICS - Cutting Tools PRO' -ForegroundColor White

# ------------------------------------------------------------ Illustrator
Show-Section '1. Adobe Illustrator'

$appPaths = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Illustrator.exe'
$exe = $null
if (Test-Path $appPaths) {
    $exe = (Get-ItemProperty $appPaths).'(default)'
}

if ($exe -and (Test-Path $exe)) {
    $illustratorVersion = (Get-Item $exe).VersionInfo.ProductVersion
    $directory = Split-Path $exe -Parent
    Show-Ok "Illustrator $illustratorVersion"
    Show-Detail $exe
    $cepExe = Join-Path $directory 'CEPHtmlEngine\CEPHtmlEngine.exe'
    if (Test-Path $cepExe) {
        $cepVersion = (Get-Item $cepExe).VersionInfo.ProductVersion
        Show-Ok "CEP runtime $cepVersion"
        $cepMajor = [int]($cepVersion.Split('.')[0])
    }
    else {
        Show-Warn 'CEPHtmlEngine.exe was not found; the CEP version cannot be read.'
        $cepMajor = 12
    }
}
else {
    Show-Fail 'Illustrator.exe was not found in App Paths.'
    $cepMajor = 12
}

$process = Get-Process -Name Illustrator -ErrorAction SilentlyContinue
if ($process) { Show-Warn 'Illustrator is running (restart it after installing or updating).' }
else { Show-Ok 'Illustrator is not running.' }

# ------------------------------------------------------------ Developer Mode
Show-Section '2. Developer Mode (PlayerDebugMode)'

foreach ($v in 9..12) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (Test-Path $key) {
        $value = (Get-ItemProperty $key -Name PlayerDebugMode -ErrorAction SilentlyContinue).PlayerDebugMode
        if ($value -eq '1') {
            Show-Ok "CSXS.$v PlayerDebugMode = 1"
        }
        elseif ($null -eq $value) {
            Show-Warn "CSXS.$v exists but PlayerDebugMode is not set"
        }
        else {
            Show-Warn "CSXS.$v PlayerDebugMode = $value (expected 1)"
        }
    }
    else {
        Show-Warn "CSXS.$v does not exist"
    }
}
if ($cepMajor -ge 9 -and $cepMajor -le 12) {
    Show-Detail "Your Illustrator uses CSXS.$cepMajor; that key must be set to 1."
}

# ------------------------------------------------------------ Files
Show-Section '3. Extension files'

if (-not (Test-Path -LiteralPath $destination)) {
    Show-Fail "Not installed at $destination"
    Show-Detail 'Run install.bat to install it.'
}
else {
    Show-Ok "Installed at $destination"

    $required = @(
        'index.html',
        'CSXS\manifest.xml',
        'css\panel.css',
        'js\workspace.js',
        'js\model.js',
        'js\cwprj.js',
        'python\cwprj_a_svg.py',
        'js\layout.js',
        'js\preview.js',
        'js\host.js',
        'js\ui.js',
        'js\tools.js',
        'js\machines.js',
        'js\cep.js',
        'icons\panel.png'
    )
    foreach ($r in $required) {
        if (Test-Path (Join-Path $destination $r)) { Show-Ok "Exists $r" }
        else { Show-Fail "Missing $r" }
    }

    $jsx = @(Get-ChildItem (Join-Path $destination 'jsx') -Filter '*.jsx' -File -ErrorAction SilentlyContinue)
    $toolCount = 0
    $toolsFile = Join-Path $destination 'js\tools.js'
    if (Test-Path $toolsFile) {
        $toolCount = ([regex]::Matches((Get-Content $toolsFile -Raw -Encoding UTF8), "file:\s*'([^']+)'")).Count
    }
    if ($toolCount -gt 0 -and $jsx.Count -eq $toolCount) {
        Show-Ok "$($jsx.Count) .jsx scripts found (matches the tool registry)"
    }
    elseif ($toolCount -gt 0) {
        Show-Fail "Found $($jsx.Count) scripts, but the registry declares $toolCount"
    }
    else {
        Show-Warn "$($jsx.Count) .jsx scripts found"
    }

    # Manifest
    $manifest = Join-Path $destination 'CSXS\manifest.xml'
    if (Test-Path $manifest) {
        try {
            [xml]$x = Get-Content $manifest -Raw -Encoding UTF8
            $hostEntry = $x.ExtensionManifest.ExecutionEnvironment.HostList.Host
            $runtime = $x.ExtensionManifest.ExecutionEnvironment.RequiredRuntimeList.RequiredRuntime
            $menu = $x.ExtensionManifest.DispatchInfoList.Extension.DispatchInfo.UI.Menu
            if ($hostEntry) { Show-Ok "Valid manifest - Host $($hostEntry.Name) $($hostEntry.Version)" }
            if ($runtime) { Show-Ok "Minimum CSXS runtime $($runtime.Version)" }
            if ($menu) { Show-Detail "Menu: Window > Extensions > $menu" }
            if ($x.ExtensionManifest.ExtensionBundleId -ne $bundleId) {
                Show-Fail "Unexpected ExtensionBundleId: $($x.ExtensionManifest.ExtensionBundleId)"
            }
        }
        catch {
            Show-Fail "The manifest is not valid XML: $($_.Exception.Message)"
        }
    }
}

# ------------------------------------------------------------ Python features
Show-Section '4. Python features (optional)'
$pythonSetup = Join-Path $PSScriptRoot 'setup-python.ps1'
if (Test-Path -LiteralPath $pythonSetup -PathType Leaf) {
    & $pythonSetup -CheckOnly -Quiet
    $pythonResult = $LASTEXITCODE
    if ($pythonResult -eq 0) {
        Show-Ok 'Python 3 and the silhouette/CWPRJ packages are available.'
    }
    elseif ($pythonResult -eq 2) {
        Show-Warn 'Python 3 was not found. Silhouettes and CWPRJ import/export need it.'
        Show-Detail 'Install Python 3 from python.org, then run setup-python.bat.'
    }
    else {
        Show-Warn 'Python 3 was found, but OpenCV/NumPy/Pillow/svgelements are missing or incomplete.'
        Show-Detail 'Close Illustrator and run setup-python.bat. The script installs the packages inside the extension.'
    }
}
else {
    Show-Warn 'setup-python.ps1 was not found next to diagnostics.ps1.'
}

# ------------------------------------------------------------ CEP processes
Show-Section '5. Running CEP runtime'
$cepProcesses = @(Get-Process -Name 'CEPHtmlEngine', 'CEPHtmlEngineHelper' -ErrorAction SilentlyContinue)
if ($cepProcesses.Count -gt 0) { Show-Detail "$($cepProcesses.Count) active CEP process(es)" }
else { Show-Detail 'No active CEP processes (normal when Illustrator is closed)' }

# ------------------------------------------------------------ Log
Show-Section '6. CEP log'
$logPath = Join-Path $env:TEMP 'CEP12-ILST.log'
if (Test-Path $logPath) {
    Show-Ok "Log found: $logPath"
    $tail = Get-Content $logPath -Tail 6 -ErrorAction SilentlyContinue
    foreach ($line in $tail) { Show-Detail $line }
}
else {
    Show-Warn 'No CEP12-ILST.log in %TEMP% (start Illustrator at least once).'
}

# ------------------------------------------------------------ Summary
Write-Host ''
Write-Host ('  RESULT: {0} passed, {1} warnings, {2} errors' -f $passed, $warnings, $failed) -ForegroundColor White
Write-Host ''
if ($failed -gt 0) {
    Write-Host '  Review the items marked [X]; they are usually resolved by' -ForegroundColor Yellow
    Write-Host '  running install.bat and restarting Illustrator.' -ForegroundColor Yellow
}
elseif ($warnings -gt 0) {
    Write-Host '  Everything essential is in place; review the warnings if the panel' -ForegroundColor Yellow
    Write-Host '  does not appear under Window > Extensions.' -ForegroundColor Yellow
}
else {
    Write-Host '  Installation looks good. Open Illustrator and go to Window > Extensions.' -ForegroundColor Green
}
Write-Host ''
