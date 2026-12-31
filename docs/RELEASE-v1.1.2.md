# Cutting Tools PRO v1.1.2 — Works on client PCs without pip

![Cutting Tools PRO](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.2/screenshots/hero.png)

This maintenance release fixes the next client-machine error:

> **pip is not available for this Python installation.**
> **Reinstall Python 3 with pip enabled, then run setup-python.bat.**

Some client computers already have Python 3, but that Python was installed without **pip** and without **ensurepip**, the bundled module that can restore pip offline. v1.1.1 detected this case and stopped. v1.1.2 repairs it automatically.

## What changed

- **Automatic pip bootstrap.** When Python 3 has neither pip nor ensurepip, the installer downloads the official `get-pip.py` bootstrap into a temporary folder and uses that temporary pip to install the optional packages.
- **The client's Python is never modified.** pip is not installed globally, no administrator rights are required, and the temporary bootstrap is removed when the installation finishes.
- **The repair tool uses the same fallback.** `setup-python.bat` installs or repairs OpenCV/NumPy/Pillow/svgelements/pycryptodome without reinstalling the extension.
- **Clear error if the download fails.** The installer tells the user to check the internet connection and run `setup-python.bat` again.
- **No changes to the 15 Illustrator tools**, the bilingual interface, or existing documents and settings.

## How it works

1. The installer looks for a working Python 3 (`python`, then `py -3`, then `C:\Program Files\PyManager\python.exe`).
2. If the required packages are already available, nothing else is downloaded.
3. If pip is missing, the installer first tries Python's bundled `ensurepip`.
4. If ensurepip is also missing, the installer downloads `get-pip.py` and bootstraps a temporary pip in `%TEMP%`.
5. The temporary pip installs the packages into:

   ```text
   %APPDATA%\Adobe\CEP\extensions\com.diegotools.herramientascorte\python-deps
   ```

6. The temporary folder is removed. The client's Python installation is left exactly as it was.
7. `setup-python.bat` can repeat the check and repair at any time.

An internet connection is needed only when pip or the optional packages must be downloaded. Python 3 itself is still required for the silhouette and CWPRJ features; the installer reports that clearly if it is missing.

## Installation

### Windows installer

1. Download `Install-Cutting-Tools-v1.1.2.exe` below.
2. Close Adobe Illustrator.
3. Run the installer. It installs the extension and prepares the optional Python packages, including the pip bootstrap when needed.
4. Open Illustrator and choose **Window → Extensions → Cutting Tools PRO**.

### Portable ZIP

1. Download and extract `Cutting-Tools-PRO-v1.1.2.zip`.
2. Close Illustrator.
3. Double-click `install.bat`.
4. Open **Window → Extensions → Cutting Tools PRO**.

### Repairing Python features later

Close Illustrator and double-click `setup-python.bat` in the installer folder. It installs or repairs OpenCV, NumPy, Pillow, svgelements and pycryptodome without touching the global Python environment.

## Upgrading from v1.1.0 or v1.1.1

Run the v1.1.2 installer or the portable `install.bat`. Your installed version, settings, documents and Illustrator artwork are not changed. The extension ID remains `com.diegotools.herramientascorte`. Existing packages in `python-deps` are preserved and reused.

## Assets

| Asset | Purpose |
| --- | --- |
| `Install-Cutting-Tools-v1.1.2.exe` | Self-contained Windows installer |
| `Cutting-Tools-PRO-v1.1.2.zip` | Portable installer + extension + documentation + screenshots |
| `SHA256SUMS.txt` | SHA-256 checksums |

## Verification

- 322 automated checks pass.
- The dependency installer was tested with an isolated Python 3 created with `venv --without-pip` and no third-party packages:
  - before the test, `python -m pip --version` failed;
  - the installer downloaded the pip bootstrap, installed pip temporarily, then installed OpenCV, NumPy, Pillow, svgelements and pycryptodome into `python-deps`;
  - after the test, the isolated Python still had no pip, confirming that the client's Python was not modified;
  - the actual silhouette script imported the locally installed packages and processed a test image successfully.
- A second installation on the same destination reused `python-deps` without downloading anything again.
- The extension was installed into an isolated destination: **39/39 extension files matched the source**, plus the locally installed Python packages.
- Diagnostics: **28 passed, 0 warnings, 0 errors**.
- The published Windows installer and portable ZIP are built from the same source as this release.

## Requirements

- Windows 10 or 11.
- Adobe Illustrator 2022 or newer; tested with Illustrator 2026 (30.3.0).
- Windows PowerShell 5.1 or newer.
- Python 3 for Image Silhouettes, automatic PNG silhouette detection, and `.cwprj` import/export.
- Internet access only when pip or the optional Python packages must be downloaded.

## License

Copyright © 2026 Diego Tools. All rights reserved. No open-source license is included in this release.
