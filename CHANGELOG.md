# Changelog

Release history for **Cutting Tools PRO**.

## v1.1.3 — 2026-12-31

- **OpenCV is validated with real functions.** The dependency check now verifies `cv2.imread`, `imdecode`, `imencode`, color conversion, morphology and contours, plus a small in-memory BMP round-trip, instead of only importing a module named `cv2`. This catches incomplete or unrelated `cv2` modules that caused `module 'cv2' has no attribute 'imread'`.
- When the existing OpenCV is incomplete, the installer now installs the official `opencv-python` inside the extension. The local OpenCV takes precedence over the broken global module.
- A damaged `python-deps` folder is replaced safely: it is moved aside during the repair and restored if the installation fails. An invalid local copy can no longer shadow a working global Python.
- The panel now explains which OpenCV functions are missing and points to `setup-python.bat`.
- No changes to the 15 Illustrator tools or the ES/EN interface.

## v1.1.2 — 2026-12-31

- **Python installations without pip or ensurepip are now handled automatically.** The installer downloads the official `get-pip.py` bootstrap into a temporary folder, uses that temporary pip to install the optional packages inside the extension, and removes the temporary copy. The client's Python installation is not modified.
- `setup-python.bat` / `setup-python.ps1` use the same fallback when repairing the Python features later.
- Clear message if pip or the packages cannot be downloaded; check the internet connection and run `setup-python.bat` again.
- No changes to the 15 Illustrator tools or the ES/EN interface.

## v1.1.1 — 2026-12-31

- **Client-ready Python setup:** the installer detects Python 3 and installs `opencv-python`, `numpy`, `Pillow`, `svgelements` and `pycryptodome` inside the extension when the client does not already have them. It does not modify the global Python environment.
- Added `setup-python.bat` / `setup-python.ps1` to install or repair the optional Python packages without reinstalling the extension.
- Diagnostics now checks Python 3 and the optional packages (28 checks).
- Clearer bilingual message when OpenCV/NumPy are missing, including the exact repair command.
- No changes to the 15 Illustrator tools or the existing ES/EN interface.

## v1.1.0 — 2026-12-29 (first public release)

- **Apply on layers** in Arrange Objects:
  - the first batch is placed on the active layer;
  - the remaining batches are placed on new layers in the current artboard;
  - additional artboards are no longer created;
  - if **Apply** leaves pieces out, the notice tells you to use **Apply on layers**.
- Automatic PNG silhouette detection now runs **in batches**, at 700 px per side, with an on-disk **cache**.
- Optional **Real preview**, off by default and automatically enabled in Image Silhouettes.
- Safer artboard resizing in documents with multiple artboards: the active artboard keeps its position, and only the art that belongs to it is re-centered.
- More reliable copies and rotations in Arrange Objects: copies are created before moving or rotating.
- English UI now translates dynamic status details, hints and numbered layers (`Layer 2` / `Capa 2`), while the Spanish interface keeps its original labels.
- Self-contained `.EXE` installer, `.BAT` installer, uninstaller, and diagnostics.
- Documentation prepared for GitHub and a release build workflow.

## v1.0.0

- First stable release of Cutting Tools PRO.
- 15 tools integrated into a dedicated panel for Adobe Illustrator.
- Arrange Objects by shape, rectangles, or grid; internal holes, rotation, and copies.
- Color picker, option templates, zoom, and ES/EN language switching.
- Export to Brother CWPRJ, cut SVG, and print PNG.
- Import of `.cwprj` projects and SVG files.
- Tools for guides, outlines, silhouettes, marks, Snake Cut, cropping, mirroring, centering, and grids.
- Automated tests for geometry, host commands, and export.
