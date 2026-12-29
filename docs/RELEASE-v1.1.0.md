# Cutting Tools PRO v1.1.0 — First Public Release

![Cutting Tools PRO hero](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.0/screenshots/hero.png)

**15 precision tools for Adobe Illustrator — with true-shape nesting, live previews, layer distribution, and Brother CanvasWorkspace export.**

This is the first public release of Cutting Tools PRO. It packages a complete production workspace into a dark, dockable CEP panel designed to keep every change visible before it reaches the artboard.

## Highlights

- **One workspace, fifteen tools** — Work Bed, Resize Selection, Arrange Objects, Fill Bed, Image Silhouettes, Cut Guides, Outline / Peel Frame, Registration Marks, Snake Cut, Circular Crop, Mirror, Center on Bed, Fit to Bed, Vector Grid, and PRO Exporter.
- **Preview before you apply** — review piece sizes, true-shape outlines, cut lines, frames, marks and layer batches directly on the bed.
- **True-shape nesting** — Arrange Objects packs closed vector contours or automatically detected PNG silhouettes, with spacing, rotation, copies, ordering, search effort and optional internal-hole use.
- **Apply on layers** — fill the current artboard and send remaining batches to numbered layers inside the same artboard. No extra artboards are created.
- **Production-ready export** — CWPRJ for Brother CanvasWorkspace, cut SVG, print PNG, or all three, with layers, groups, registration marks and per-piece images preserved.
- **Bilingual interface** — switch between English and Español, with the choice remembered.
- **Local and private** — no files, artwork or usage data are uploaded to any server.

## New in v1.1.0

- **Apply on layers** in Arrange Objects: extra batches go to named layers (`Layer 2`, `Layer 3`, … in English; `Capa 2`, … in Spanish) without creating new artboards.
- **Faster large selections** — automatic PNG silhouette detection runs in one batch, uses a 700 px working size, and caches results on disk.
- **Optional Real preview** — off by default to keep the panel fast, and enabled automatically only in Image Silhouettes.
- **Safer multi-artboard resizing** — the active artboard keeps its position, only its art is re-centered, and other artboards are left alone.
- **More dependable copies and rotations** during multi-layer distribution.
- **Self-contained Windows installer**, portable BAT installer, uninstaller and diagnostics.

## Screenshots

### Arrange Objects

![Arrange Objects with Apply on layers](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.0/screenshots/arrange-layers.png)

*Preview shows which pieces fit and which need another layer. One click distributes the overflow on numbered layers inside the same artboard.*

### Image Silhouettes

![Image Silhouettes detecting a raster PNG](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.0/screenshots/silhouettes.png)

*Detect a cut contour from the selected raster image, preview it on the bed, and choose whether to create an ink-spread background.*

### Cut Guides and Color Picker

![Cut Guides and the interactive color picker](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.0/screenshots/color-picker.png)

*Vertical and horizontal guides with custom bleed, thickness, color and outer borders.*

### PRO Exporter

![PRO Exporter](https://raw.githubusercontent.com/Chimiscuilo123/cutting-tools-pro/v1.1.0/screenshots/exporter.png)

*Export CWPRJ, cut SVG, print PNG, or all three. Advanced options expose layer mapping, resolution, background, registration marks and separate-piece images.*

## Installation

### Windows installer

1. Download `Install-Cutting-Tools-v1.1.0.exe` from the assets below.
2. Close Adobe Illustrator.
3. Run the installer and follow the on-screen confirmation.
4. Open Illustrator and choose **Window → Extensions → Cutting Tools PRO**.

### Portable ZIP

1. Download and extract `Cutting-Tools-PRO-v1.1.0.zip`.
2. Close Illustrator.
3. Double-click `install.bat`.
4. Open **Window → Extensions → Cutting Tools PRO**.

The installer is local and unsigned. Windows SmartScreen may ask for confirmation; choose **More info → Run anyway** if you trust the downloaded file.

## Requirements

- Windows 10 or 11.
- Adobe Illustrator 2022 or newer; tested with Illustrator 2026 (30.3.0).
- Windows PowerShell 5.1 or newer.
- Python 3 is optional and is needed only for Image Silhouettes, automatic PNG silhouette detection, and Brother `.cwprj` import/export.

Optional Python dependencies:

```powershell
python -m pip install -r requirements.txt
```

## What is included

| Asset | Purpose |
| --- | --- |
| `Install-Cutting-Tools-v1.1.0.exe` | Self-contained Windows installer |
| `Cutting-Tools-PRO-v1.1.0.zip` | Portable installer + extension + documentation |
| `SHA256SUMS.txt` | SHA-256 checksums for both downloads |

## Verification

- 322 automated checks pass: geometry, true-shape nesting, multi-layer distribution, English UI details, copies, holes, silhouettes, centering, guides, frames, grids, marks, Snake Cut, outlines, crop, scaling, host commands, ink spread and separate pieces.
- The standalone EXE and portable ZIP were both installed into isolated destinations and compared file-by-file against the source: **39/39 extension files matched**.
- The installer diagnostics report: **27 passed, 0 warnings, 0 errors**.

## Notes

- The extension ID is `com.diegotools.herramientascorte`; existing installations keep their settings and update in place.
- The `PlayerDebugMode` registry flag is required because the CEP extension is not commercially code-signed. `uninstall.ps1 -CleanDebugMode` removes it.
- The interface is bilingual, but some layer names created by Illustrator tools are fixed production identifiers (`CORTE`, `PIEZAS`, `IMPRESIÓN`, `ESCURRIMIENTO n`); numbered overflow layers follow the current interface language.
- Copyright © 2026 Diego Tools. All rights reserved. No open-source license is included in this release.

## Feedback

Please use the repository's **Issues** tab to report a bug or request a feature. Include the Illustrator version, a short description of the selection, and any steps that reproduce the problem.
