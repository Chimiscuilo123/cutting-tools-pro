#Requires -Version 5.1
<#
    Uninstalls the "Cutting Tools PRO" CEP extension.
#>
[CmdletBinding()]
param(
    [string]$Destination,
    [switch]$CleanDebugMode
)

$ErrorActionPreference = 'Stop'
$bundleId = 'com.diegotools.herramientascorte'
$destination = if ($Destination) { $Destination } else { Join-Path $env:APPDATA "Adobe\CEP\extensions\$bundleId" }

Write-Host ''
Write-Host '  Uninstalling Cutting Tools PRO' -ForegroundColor Cyan
Write-Host '  ---------------------------------------------' -ForegroundColor DarkGray

if (Test-Path -LiteralPath $destination) {
    Remove-Item -LiteralPath $destination -Recurse -Force
    Write-Host '  Extension removed from:' -ForegroundColor Green
    Write-Host "    $destination" -ForegroundColor White
}
else {
    Write-Host '  The extension was not installed for this user.' -ForegroundColor Yellow
}

if ($CleanDebugMode) {
    foreach ($v in 9..12) {
        $key = "HKCU:\Software\Adobe\CSXS.$v"
        if (Test-Path $key) {
            Remove-ItemProperty -Path $key -Name 'PlayerDebugMode' -ErrorAction SilentlyContinue
        }
    }
    Write-Host '  PlayerDebugMode removed (CSXS 9-12).' -ForegroundColor Green
    Write-Host '  Note: other unsigned extensions will no longer load.' -ForegroundColor DarkYellow
}

Write-Host ''
Write-Host '  Close and reopen Illustrator to apply the change.' -ForegroundColor Gray
Write-Host ''
