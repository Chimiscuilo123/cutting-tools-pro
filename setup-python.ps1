#Requires -Version 5.1
<#
    Installs the optional Python packages used by Cutting Tools PRO.

    The packages are installed INSIDE the CEP extension (extension\python-deps), so the
    extension does not depend on packages already present in the client's Python
    installation and does not modify the global Python environment.

    Exit codes:
      0  Python dependencies are available.
      1  Python was found, but the dependencies could not be installed.
      2  Python 3 was not found.
#>
[CmdletBinding()]
param(
    [string]$Target,
    [string]$PythonExe,
    [switch]$CheckOnly,
    [switch]$Quiet
)

# Native commands (Python and pip) can write warnings to stderr. We check their
# exit codes explicitly, so stderr must not terminate the script.
$ErrorActionPreference = 'Continue'
$bundleId = 'com.diegotools.herramientascorte'

if (-not $Target) {
    $Target = Join-Path $env:APPDATA "Adobe\CEP\extensions\$bundleId\python-deps"
}
$Target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Target)

function Write-Status([string]$Text, [string]$Color = 'Gray') {
    if (-not $Quiet) {
        Write-Host $Text -ForegroundColor $Color
    }
}

function Resolve-CuttingPython {
    $candidates = @()
    if ($PythonExe) {
        $candidates += [pscustomobject]@{ Command = $PythonExe; Prefix = @() }
    }
    else {
        $candidates += [pscustomobject]@{ Command = 'python'; Prefix = @() }
        $candidates += [pscustomobject]@{ Command = 'py'; Prefix = @('-3') }
        $candidates += [pscustomobject]@{ Command = 'C:\Program Files\PyManager\python.exe'; Prefix = @() }
    }

    foreach ($candidate in $candidates) {
        $command = $candidate.Command
        if ($command -match '[\\/]') {
            if (-not (Test-Path -LiteralPath $command -PathType Leaf)) { continue }
        }
        else {
            $found = Get-Command $command -ErrorAction SilentlyContinue
            if (-not $found) { continue }
            $command = $found.Source
        }

        $arguments = @($candidate.Prefix) + @('-c', 'import sys; print(sys.executable)')
        try {
            $output = & $command @arguments 2>$null
            if ($LASTEXITCODE -ne 0 -or -not $output) { continue }
            $exe = [string]($output | Select-Object -Last 1)
            $exe = $exe.Trim()
            if (-not $exe -or -not (Test-Path -LiteralPath $exe -PathType Leaf)) { continue }
            return [pscustomobject]@{ Exe = $exe }
        }
        catch {
            continue
        }
    }
    return $null
}

function Test-PythonModules {
    param(
        [string]$Exe,
        [string]$Path
    )
    if ($Path) {
        $safe = $Path.Replace("'", "''")
        $code = "import sys; sys.path.insert(0, r'$safe'); import cv2, numpy, PIL, svgelements"
    }
    else {
        $code = 'import cv2, numpy, PIL, svgelements'
    }
    & $Exe -c $code 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
}

$python = Resolve-CuttingPython

if (-not $python) {
    Write-Status '  Python 3 was not found. Silhouettes and CWPRJ features need Python 3.' 'Yellow'
    Write-Status '  Install Python 3 from https://www.python.org/downloads/ and run install.bat again.' 'DarkYellow'
    exit 2
}

$globalReady = Test-PythonModules -Exe $python.Exe
$localReady = $false
if (Test-Path -LiteralPath $Target -PathType Container) {
    $localReady = Test-PythonModules -Exe $python.Exe -Path $Target
}

if ($CheckOnly) {
    if ($globalReady -or $localReady) { exit 0 }
    exit 1
}

if ($globalReady) {
    Write-Status '  [4/4] Python dependencies already available.' 'Green'
    exit 0
}

if ($localReady) {
    Write-Status '  [4/4] Local Python dependencies already installed.' 'Green'
    exit 0
}

$requirements = Join-Path $PSScriptRoot 'requirements.txt'
if (-not (Test-Path -LiteralPath $requirements -PathType Leaf)) {
    Write-Status "  Python dependencies file not found: $requirements" 'Yellow'
    exit 1
}

Write-Status '  [4/4] Installing optional Python packages (first run may take a minute)...' 'Green'

function Install-CuttingDependencies {
    $script:installExitCode = 1
    $pythonExe = $python.Exe

    & $pythonExe -m pip --version 2>$null | Out-Null
    $pipReady = ($LASTEXITCODE -eq 0)

    if (-not $pipReady) {
        Write-Status '        pip is missing. Trying to enable the bundled pip...' 'DarkYellow'
        & $pythonExe -m ensurepip --user --default-pip 2>&1 | Out-Null
        & $pythonExe -m pip --version 2>$null | Out-Null
        $pipReady = ($LASTEXITCODE -eq 0)
    }

    if (-not $pipReady) {
        # Some Python installations ship without pip and without ensurepip.
        # Bootstrap pip into a temporary folder so the client's Python is untouched.
        Write-Status '        pip is not bundled with this Python. Downloading a temporary copy of pip...' 'DarkYellow'
        try {
            $script:bootstrapRoot = Join-Path ([IO.Path]::GetTempPath()) ('cutting-tools-pip-' + [guid]::NewGuid().ToString('N'))
            New-Item -ItemType Directory -Force -Path $script:bootstrapRoot | Out-Null
        }
        catch {
            Write-Status ('  Could not create a temporary folder: ' + $_.Exception.Message) 'Yellow'
            return
        }

        $getPip = Join-Path $script:bootstrapRoot 'get-pip.py'
        $download = 'import sys, urllib.request; urllib.request.urlretrieve(sys.argv[1], sys.argv[2])'
        & $pythonExe -c $download 'https://bootstrap.pypa.io/get-pip.py' $getPip 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $getPip -PathType Leaf)) {
            Write-Status '  pip could not be downloaded from https://bootstrap.pypa.io/get-pip.py.' 'Yellow'
            Write-Status '  Check the internet connection and run setup-python.bat again.' 'DarkYellow'
            return
        }

        $bootstrapDir = Join-Path $script:bootstrapRoot 'pip'
        New-Item -ItemType Directory -Force -Path $bootstrapDir | Out-Null

        # PIP_TARGET makes get-pip.py install pip only inside the temporary folder.
        $env:PIP_TARGET = $bootstrapDir
        $env:PIP_DISABLE_PIP_VERSION_CHECK = '1'
        & $pythonExe $getPip --no-warn-script-location
        $bootstrapExit = $LASTEXITCODE
        Remove-Item Env:PIP_TARGET -ErrorAction SilentlyContinue

        if ($bootstrapExit -ne 0) {
            Write-Status '  pip could not be installed for this Python installation.' 'Yellow'
            Write-Status '  Run setup-python.bat again. If it still fails, reinstall Python 3 with pip enabled.' 'DarkYellow'
            return
        }

        # Make the temporary pip importable for the real dependency install.
        if ($oldPythonPath) {
            $env:PYTHONPATH = "$bootstrapDir;$oldPythonPath"
        }
        else {
            $env:PYTHONPATH = $bootstrapDir
        }

        & $pythonExe -m pip --version 2>$null | Out-Null
        $pipReady = ($LASTEXITCODE -eq 0)
    }

    if (-not $pipReady) {
        Write-Status '  pip is not available for this Python installation.' 'Yellow'
        Write-Status '  Reinstall Python 3 with pip enabled, then run setup-python.bat.' 'DarkYellow'
        return
    }

    # A user-level PIP_TARGET would conflict with --target; remove it during install.
    Remove-Item Env:PIP_TARGET -ErrorAction SilentlyContinue

    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    & $pythonExe -m pip install --target $Target --upgrade --disable-pip-version-check --no-input --progress-bar off --retries 2 --timeout 30 -r $requirements
    if ($LASTEXITCODE -ne 0) {
        Write-Status '  Python packages could not be installed. Check the internet connection and try setup-python.bat.' 'Yellow'
        return
    }

    if (Test-PythonModules -Exe $pythonExe -Path $Target) {
        Write-Status '  Python dependencies ready for Image Silhouettes and CWPRJ.' 'Green'
        $script:installExitCode = 0
    }
    else {
        Write-Status '  Python packages were downloaded but could not be imported. Run setup-python.bat again.' 'Yellow'
    }
}

$oldPythonPath = $env:PYTHONPATH
$oldPipTarget = $env:PIP_TARGET
$oldPipVersionCheck = $env:PIP_DISABLE_PIP_VERSION_CHECK
$script:bootstrapRoot = $null
$script:installExitCode = 1

try {
    Install-CuttingDependencies
}
finally {
    if ($script:bootstrapRoot -and (Test-Path -LiteralPath $script:bootstrapRoot)) {
        Remove-Item -LiteralPath $script:bootstrapRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ($null -eq $oldPipTarget) { Remove-Item Env:PIP_TARGET -ErrorAction SilentlyContinue } else { $env:PIP_TARGET = $oldPipTarget }
    if ($null -eq $oldPipVersionCheck) { Remove-Item Env:PIP_DISABLE_PIP_VERSION_CHECK -ErrorAction SilentlyContinue } else { $env:PIP_DISABLE_PIP_VERSION_CHECK = $oldPipVersionCheck }
    if ($null -eq $oldPythonPath) { Remove-Item Env:PYTHONPATH -ErrorAction SilentlyContinue } else { $env:PYTHONPATH = $oldPythonPath }
}

exit $script:installExitCode
