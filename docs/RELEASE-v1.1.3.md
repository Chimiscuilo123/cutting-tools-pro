# Cutting Tools PRO v1.1.3 — Detects and repairs incomplete OpenCV installations

![Cutting Tools PRO](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.3/screenshots/hero.png)

This maintenance release fixes the next client-machine error:

> **module 'cv2' has no attribute 'imread'**

Some client computers have Python 3 and a module named `cv2` that imports successfully, but it is incomplete or unrelated to the official OpenCV package (a stub, a leftover from a partial installation, or a conflicting package). **Image Silhouettes** calls `cv2.imread`, so the missing function produced that error. Previous installers only checked that `import cv2` succeeded, so they considered the packages ready and did not install a working OpenCV.

## What changed

- **Real OpenCV validation.** The installer now checks for the functions the extension actually uses (`imread`, `imdecode`, `imencode`, color conversion, morphology, contours and more) and runs a small in-memory BMP round-trip. The same check is used for the global Python and for `python-deps`.
- **Automatic local repair.** If the existing `cv2` is incomplete, the installer now installs the official `opencv-python` inside the extension. The local copy takes precedence over the broken global module.
- **Safe replacement of a damaged `python-deps` folder.** The previous local folder is moved aside during the repair and restored if the download fails. An invalid local copy can no longer shadow a working global Python installation.
- **Clearer message.** If OpenCV is still incomplete, the panel now says which functions are missing and tells the user to run `setup-python.bat`.
- **No changes to the 15 Illustrator tools**, the bilingual interface, or existing documents and settings.

## How it works

1. The installer looks for a working Python 3 (`python`, then `py -3`, then `C:\Program Files\PyManager\python.exe`).
2. It validates OpenCV with real operations, imports NumPy/Pillow/svgelements, and checks the local `python-deps` folder first.
3. A valid local folder is reused. If the local folder is invalid but the global Python works, the invalid local copy is moved out of the way so it cannot shadow the global packages.
4. If neither is valid, the official packages are installed into:

   ```text
   %APPDATA%\Adobe\CEP\extensions\com.diegotools.herramientascorte\python-deps
   ```

5. A damaged local folder is moved aside before the install. If the download fails, the previous folder is restored; if it succeeds, the damaged copy is removed.
6. Python installations without pip or ensurepip are still supported: the installer downloads `get-pip.py` and uses a temporary pip, then cleans it up.
7. `setup-python.bat` repeats the same check and repair at any time.

An internet connection is needed only when pip or the optional packages must be downloaded. Python 3 itself is still required for the silhouette and CWPRJ features; the installer reports that clearly if it is missing.

## Installation

### Windows installer

1. Download `Install-Cutting-Tools-v1.1.3.exe` below.
2. Close Adobe Illustrator.
3. Run the installer. It installs the extension and prepares the optional Python packages, including the local OpenCV repair when needed.
4. Open Illustrator and choose **Window → Extensions → Cutting Tools PRO**.

### Portable ZIP

1. Download and extract `Cutting-Tools-PRO-v1.1.3.zip`.
2. Close Illustrator.
3. Double-click `install.bat`.
4. Open **Window → Extensions → Cutting Tools PRO**.

### Repairing Python features later

Close Illustrator and double-click `setup-python.bat` in the installer folder. It checks and repairs OpenCV, NumPy, Pillow, svgelements and pycryptodome without touching the global Python environment.

## Upgrading from v1.1.0, v1.1.1 or v1.1.2

Run the v1.1.3 installer or the portable `install.bat`. Your installed version, settings, documents and Illustrator artwork are not changed. The extension ID remains `com.diegotools.herramientascorte`. Existing valid packages in `python-deps` are preserved and reused; a damaged folder is repaired.

## Assets

| Asset | Purpose |
| --- | --- |
| `Install-Cutting-Tools-v1.1.3.exe` | Self-contained Windows installer |
| `Cutting-Tools-PRO-v1.1.3.zip` | Portable installer + extension + documentation + screenshots |
| `SHA256SUMS.txt` | SHA-256 checksums |

## Verification

- The exact error was reproduced with an isolated Python that had an importable fake `cv2` module without `imread`. The previous installer reported "dependencies already available"; Silhouettes then produced `module 'cv2' has no attribute 'imread'` and exited.
- With the fix, the installer detected the incomplete OpenCV, installed the official `opencv-python` inside `python-deps`, and the actual silhouette script imported it and processed a test image successfully. The fake global module was left untouched.
- A damaged local folder was tested against a valid global Python: it was removed and the extension used the working global packages.
- A damaged local folder was tested against the broken global Python: it was replaced with a fresh local install, with no leftover backup folders.
- A forced download failure restored the previous local folder and exited with an error, leaving no broken replacement.
- The Python-without-pip test still passed: the installer bootstrapped pip, installed the packages locally, and left the client's Python without pip.
- 322 automated checks pass.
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
