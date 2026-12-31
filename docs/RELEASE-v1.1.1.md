# Cutting Tools PRO v1.1.1 — Automatic Python setup for every client

![Cutting Tools PRO](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.1/screenshots/hero.png)

This maintenance release fixes the most common client-machine error:

> **Missing OpenCV/numpy: No module named 'cv2'**

Python 3 was present on those computers, but the optional packages used by **Image Silhouettes** and **Brother CanvasWorkspace (.cwprj)** were not installed. v1.1.1 makes the installer handle that automatically.

## What changed

- **Automatic Python dependency setup.** On install, Cutting Tools PRO detects Python 3 and checks for `opencv-python`, `numpy`, `Pillow`, `svgelements` and `pycryptodome`.
- **Dependencies stay inside the extension.** If the packages are missing, the installer downloads them into `extension\python-deps`. It does not modify the client's global Python environment, does not require administrator rights, and removes the packages when the extension is uninstalled.
- **Instant repair tool.** `setup-python.bat` installs or repairs the optional packages without reinstalling the whole extension.
- **Better diagnostics.** `diagnostics.bat` now checks Python and the optional packages, for a total of 28 checks.
- **Clearer error message.** If the packages are still missing, the panel now shows the exact command to run (`setup-python.bat`).
- **No changes to the 15 Illustrator tools**, the bilingual interface, or existing documents and settings.

## How it works

1. The installer looks for a working Python 3 (`python`, then `py -3`, then `C:\Program Files\PyManager\python.exe`).
2. If the required packages are already available, nothing else is downloaded.
3. If they are missing, pip installs them once into:

   ```text
   %APPDATA%\Adobe\CEP\extensions\com.diegotools.herramientascorte\python-deps
   ```

4. `setup-python.bat` can repeat the check and repair at any time.

An internet connection is needed only when the packages have to be downloaded. Python 3 itself is still required for the silhouette and CWPRJ features; the installer reports that clearly if it is missing.

## Installation

### Windows installer

1. Download `Install-Cutting-Tools-v1.1.1.exe` below.
2. Close Adobe Illustrator.
3. Run the installer. It installs the extension and prepares the optional Python packages.
4. Open Illustrator and choose **Window → Extensions → Cutting Tools PRO**.

### Portable ZIP

1. Download and extract `Cutting-Tools-PRO-v1.1.1.zip`.
2. Close Illustrator.
3. Double-click `install.bat`.
4. Open **Window → Extensions → Cutting Tools PRO**.

### Repairing Python features later

Close Illustrator and double-click `setup-python.bat` in the installer folder. It installs or repairs OpenCV, NumPy, Pillow, svgelements and pycryptodome without touching the global Python environment.

## Upgrading from v1.1.0

Run the v1.1.1 installer or the portable `install.bat`. Your installed version, settings, documents and Illustrator artwork are not changed. The extension ID remains `com.diegotools.herramientascorte`.

## Assets

| Asset | Purpose |
| --- | --- |
| `Install-Cutting-Tools-v1.1.1.exe` | Self-contained Windows installer |
| `Cutting-Tools-PRO-v1.1.1.zip` | Portable installer + extension + documentation + screenshots |
| `SHA256SUMS.txt` | SHA-256 checksums |

## Verification

- 322 automated checks pass.
- The dependency installer was tested in an isolated Python environment with no packages: OpenCV/NumPy/Pillow/svgelements were installed locally and the actual silhouette script imported them successfully.
- The extension was installed into an isolated destination and compared against the source: **39/39 extension files matched**.
- Diagnostics: **28 passed, 0 warnings, 0 errors**.

## Requirements

- Windows 10 or 11.
- Adobe Illustrator 2022 or newer; tested with Illustrator 2026 (30.3.0).
- Windows PowerShell 5.1 or newer.
- Python 3 for Image Silhouettes, automatic PNG silhouette detection, and `.cwprj` import/export.
- Internet access only when optional Python packages must be downloaded.

## License

Copyright © 2026 Diego Tools. All rights reserved. No open-source license is included in this release.
