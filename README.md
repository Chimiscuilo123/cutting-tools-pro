<p align="center">
  <img src="screenshots/hero.png" alt="Cutting Tools PRO — 15 cutting tools, true-shape nesting, live previews, and Brother CanvasWorkspace export inside Adobe Illustrator" width="100%">
</p>

<h1 align="center">Cutting Tools PRO</h1>

<p align="center">
  <strong>15 cutting tools. One live workspace. Built for Adobe Illustrator.</strong><br>
  Nest by true shape, draw production-ready cut lines, and export to Brother CanvasWorkspace — previewing every change before it touches your artboard.
</p>

<p align="center">
  <img alt="Version 1.1.3" src="https://img.shields.io/badge/version-1.1.3-2563eb?style=flat-square">
  <img alt="Platform: Windows 10 and 11" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0ea5e9?style=flat-square">
  <img alt="Adobe Illustrator 2022 or later" src="https://img.shields.io/badge/Adobe%20Illustrator-2022%2B-ff9a00?style=flat-square">
  <img alt="Interface: English and Spanish" src="https://img.shields.io/badge/interface-English%20%7C%20Espa%C3%B1ol-10b981?style=flat-square">
  <img alt="License: all rights reserved" src="https://img.shields.io/badge/license-all%20rights%20reserved-6b7280?style=flat-square">
</p>

<p align="center">
  <a href="dist/Install-Cutting-Tools-v1.1.3.exe"><b>Download the Windows installer (.exe)</b></a>
  &nbsp;·&nbsp;
  <a href="dist/Cutting-Tools-PRO-v1.1.3.zip"><b>Portable ZIP</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Chimiscuilo123/cutting-tools-pro/releases"><b>GitHub Releases</b></a>
</p>

**Current release:** v1.1.3 · 2026-12-31 — detects and repairs incomplete OpenCV installations on client machines. Download the installer or portable ZIP from [GitHub Releases](https://github.com/Chimiscuilo123/cutting-tools-pro/releases) or from [`dist/`](dist/), and see [CHANGELOG.md](CHANGELOG.md) for the full history.

**Jump to:** [Why Cutting Tools PRO](#why-cutting-tools-pro) · [Requirements](#requirements) · [Installation](#installation) · [How it works](#how-it-works) · [The 15 tools](#the-15-tools) · [Arrange Objects](#arrange-objects-in-depth) · [PRO Exporter](#pro-exporter) · [Project structure](#project-structure) · [Troubleshooting](#troubleshooting) · [License](#license)

---

## Why Cutting Tools PRO

Cutting Tools PRO adds a complete production workspace to Adobe Illustrator. Fifteen tools share the same live preview bed, so you can see placements, cut contours, guides, frames, and marks *before* anything changes on your document — then apply in one click.

- **One workspace, fifteen tools.** From resizing and nesting to guides, registration marks, Snake Cut, and CanvasWorkspace export, everything happens inside one dockable CEP panel.
- **Preview first, apply second.** Every option redraws the bed instantly: piece sizes, true-shape outlines, cut lines, frames, marks, and layer batches are all visible before you commit.
- **True-shape nesting.** Arrange Objects packs by real cut contours — closed vector paths or automatically detected PNG silhouettes — with spacing, rotation, copies, search effort, ordering, and optional internal-hole filling.
- **Apply on layers.** When one pass is not enough, extra batches go to new layers inside the same active artboard. No extra artboards, and each batch can be shown or hidden independently.
- **Brother CanvasWorkspace, end to end.** Import `.cwprj` projects and export `.cwprj`, cut-ready SVG, print-ready PNG, or all three, with layers, groups, registration marks, and per-piece images preserved.
- **Bilingual interface.** Switch between English and Spanish at any time; the choice is remembered for the next session.
- **Local and private.** Everything runs locally in Illustrator. No files or data are uploaded to any server.
- **Proven by tests.** 322 automated checks cover geometry, nesting, multi-layer distribution, localization, exports, and host commands.

## What's new in v1.1.3

- **OpenCV is tested for real functions, not only for its name.** The installer no longer trusts any module that merely imports as `cv2`: it verifies `imread`, `imdecode`, `imencode`, color conversion, morphology, contours and a small in-memory BMP round-trip. The same check is used for the global Python and for `python-deps`.
- **Incomplete or fake OpenCV installations are repaired.** If a client has a `cv2` module that imports but lacks `imread`, the installer now installs the official OpenCV inside the extension. The local packages take precedence over the broken global module, so Image Silhouettes work.
- **A damaged `python-deps` folder is replaced safely.** The previous local folder is moved aside only during the repair and restored if the download fails. A broken local copy can no longer shadow a working global Python installation.
- **Clearer message.** If OpenCV is incomplete, the panel now says which functions are missing and tells the user to run `setup-python.bat`.
- No changes to the 15 Illustrator tools or the bilingual ES/EN interface.

## v1.1.2 — Python setup for clients without pip

- **Works when Python has no pip and no ensurepip.** Some client computers have Python 3 with both missing. The installer now downloads the official `get-pip.py` bootstrap into a temporary folder, uses that temporary pip once to install the optional packages inside the extension, and removes the temporary copy afterwards.
- **The client's Python installation is not modified.** pip is not installed globally, no administrator rights are required, and the temporary bootstrap is cleaned up.
- **Same one-click repair.** `setup-python.bat` repeats the check and uses the same pip bootstrap when needed.
- **Clear error if pip cannot be downloaded.** The installer tells you to check the internet connection and run `setup-python.bat` again.
- Internet is still needed only when pip or the optional packages must be downloaded.
- No changes to the 15 Illustrator tools or the bilingual interface.

## v1.1.1 — Python setup for client machines

- **Client-ready Python setup.** The installer detects Python 3 and installs `opencv-python`, `numpy`, `Pillow`, `svgelements` and `pycryptodome` inside the extension itself when the client does not already have them. The user's global Python environment is not modified.
- **One-click repair tool.** `setup-python.bat` can install or repair the optional packages at any time without reinstalling the whole extension.
- **Better diagnostics.** The diagnostics script now checks Python 3 and the optional packages, for a total of 28 checks.
- **Clearer bilingual error** when OpenCV/NumPy are missing, with the exact next step to run.
- Internet is needed only when the packages are not already available on the client.

## v1.1.0 — initial public release

- **Apply on layers** in Arrange Objects: the first batch goes on the active layer, and remaining batches are placed on new layers (`Layer 2`, `Layer 3`, …) without creating extra artboards.
- **Batch, cached PNG silhouette detection**, so the panel stays responsive with large selections.
- **Optional Real preview**, off by default and switched on automatically only in **Image Silhouettes**.
- **Safer artboard resizing** in multi-artboard documents: the active artboard keeps its position and the others do not move.
- **More reliable copies and rotations** during multi-layer distribution.
- **English UI polish** — dynamic status details, hints and numbered layers now follow the interface language (`Layer 2` in English, `Capa 2` in Spanish).
- Self-contained `.EXE` installer, `.BAT` installer, uninstaller, and diagnostics.
- GitHub-ready documentation and a release build workflow.

The full history lives in [CHANGELOG.md](CHANGELOG.md).

## Requirements

- **Windows 10 or 11.**
- **Adobe Illustrator 2022 or later.** Tested with Illustrator 2026 (30.3.0).
- **Windows PowerShell 5.1 or later** (included with Windows 10 and 11) to run the `.bat` installers.
- **Python 3 (optional)** — needed only for:
  - Image Silhouettes and automatic PNG silhouette detection;
  - importing and exporting Brother CanvasWorkspace `.cwprj` projects.

  The Windows installer automatically installs the optional packages **inside the extension** when Python 3 is available. The packages are reused from the client's Python environment when they are already present. Python installations without pip or ensurepip are supported: the installer bootstraps a temporary pip with `get-pip.py`. An incomplete or unrelated `cv2` module is detected and repaired with a local OpenCV copy. This one-time setup requires an internet connection only if packages must be downloaded.

  To repair or repeat that setup at any time, run:

  ```powershell
  .\setup-python.bat
  ```

  You can also install the dependencies into the global Python environment manually:

  ```powershell
  python -m pip install -r requirements.txt
  ```

  This installs `opencv-python`, `numpy`, and `Pillow` for silhouettes, and `svgelements` for CWPRJ conversion. `pycryptodome` is included as an optional speed-up for CWPRJ decryption; the converter also works without it.

The extension works locally: it does not upload files or data to any server.

---

## Installation

Download the installer or the portable ZIP from [GitHub Releases](https://github.com/Chimiscuilo123/cutting-tools-pro/releases), or use the direct links below (the same files are stored in `dist/`).

### Option A — Windows installer (recommended)

1. Close Illustrator.
2. Download and run [`Install-Cutting-Tools-v1.1.3.exe`](dist/Install-Cutting-Tools-v1.1.3.exe).
3. Open Illustrator and go to **Window → Extensions → Cutting Tools PRO**.

> [!NOTE]
> The interface is bilingual (English / Español), while the Illustrator extension entry is listed as **Cutting Tools PRO**. Some Illustrator versions list extensions under **Window → Extensions (Legacy)**.

### Option B — Portable ZIP

1. Download and extract [`Cutting-Tools-PRO-v1.1.3.zip`](dist/Cutting-Tools-PRO-v1.1.3.zip) to a local folder. Do not run `install.bat` from inside the ZIP preview.
2. Close Illustrator.
3. Double-click **`install.bat`**.
4. Open Illustrator and go to **Window → Extensions → Cutting Tools PRO**.

> [!NOTE]
> The installer is local and is not digitally signed. Windows SmartScreen may ask for confirmation; this is normal for independent installers without a commercial signature.

| Step | What the installer does |
| --- | --- |
| 1 | Enables `PlayerDebugMode` under `HKCU\Software\Adobe\CSXS.9…12` so unsigned extensions can load. |
| 2 | Copies the extension to `%APPDATA%\Adobe\CEP\extensions\com.diegotools.herramientascorte`. |
| 3 | Verifies the panel, the modules, and all 15 tools. |
| 4 | Installs the optional Python packages inside the extension when Python 3 is available. |

For unattended or custom installs, `install.ps1` accepts `-Destination <path>` to install somewhere other than the default CEP extensions folder, and `-NoDebugMode` to skip changing `PlayerDebugMode` (useful if you already manage unsigned extensions yourself).

Verify the download against [`SHA256SUMS.txt`](dist/SHA256SUMS.txt) if you like:

```powershell
Get-FileHash .\Install-Cutting-Tools-v1.1.3.exe -Algorithm SHA256
```

> [!TIP]
> The panel is designed for a wide layout (1000 × 720 by default), but it also works well when docked narrow: the tool list moves to a scrollable top row and the bed takes the full width. See [Narrow panel](#narrow-panel).

---

## How it works

```text
1. Choose a bed or sheet  →  defaults to the document's real artboard, or pick a machine/sheet (⇄ rotates it)
2. Bring the selection    →  the panel reads each object's real size and position
3. Pick a tool            →  its options open on the right and the bed updates instantly
4. Apply                  →  Illustrator executes exactly what the preview shows
```

![Cutting Tools PRO workspace with the tool list, live bed preview, and contextual tool options](screenshots/workspace.png)

*The workspace: choose a tool, tune its options, and preview the result on the bed before applying it to your document.*

The bed shows a grid, a dashed safety margin, and every piece with its number and size. When a tool draws something (guides, frames, marks, or a grid), it is overlaid on the bed.

### Bed selector

- The selector starts at **Document bed**, which reads the size of the Illustrator artboard.
- The **CanvasWorkspace (work bed)** group contains Brother's preset sizes: **12 × 12 in (305 × 305 mm)**, **12 × 24 in (305 × 610 mm)**, **A4 (210 × 297 mm)**, **Postcard (100 × 148 mm)**, **Letter (215.9 × 279.4 mm)**, **A3 (297 × 420 mm)**, and **Ledger (279.4 × 431.8 mm)**. Exporting to CWPRJ uses the matching `CuttingMatID` for each one.
- **Custom size (for Tiling)…** lives in the same group. Selecting it reveals **width** and **height** fields in millimeters. CWPRJ is exported as **Tiling** (`CuttingMatID=11`) covering the full area of that size, just like CanvasWorkspace's custom size.
- The **auto** checkbox next to the selector (on by default) resizes the document artboard automatically when you choose another bed, sheet, or custom area, and re-reads the selection so pieces stay in place. When resizing, the **active artboard keeps its position** (it does not move) and only the art belonging to that artboard is re-centered; other artboards are not touched. If the active artboard overlaps another, it is only resized and no art is moved. With **auto** off, the chosen bed is drawn as a dashed frame and is applied only when you press **Apply to bed**.

### Panel controls

- **Options bar:** at the end of the options is a compact bar with four buttons (icon + short label): **Reset**, **Save template**, **Load template**, and **Undo**. Hover over each one to see what it does.
- **Clear bed** (top, next to **Bring selection**) empties only the panel preview, as if there were no selection. It does not delete or modify anything in Illustrator's layers. Press **Bring selection** to see your selection again.
- **Language:** the **EN / ES** button in the top bar switches the interface language (tools, options, and main messages). The language is remembered for the next time.
- **Zoom:** scroll the mouse wheel over the bed (or Ctrl + wheel) to zoom in and out; the **− / 100% / +** buttons in the corner do the same. When zoomed in, drag to pan; press **100%** (or double-click) to reset.
- **Real preview:** the button in the zoom bar turns on real capture of the selection for preview thumbnails. It can be slow, and leaving it off keeps the panel fast. It is **off by default** and is switched on automatically only in **Image Silhouettes**; in every other tool you can turn it on or off manually.

---

## The 15 tools

All 15 tools live in the panel and apply from there, without opening separate windows. Each row lists the tool name exactly as it appears in the extension's English interface.

| # | Tool | What it does |
| --- | --- | --- |
| 1 | **Work Bed** | Fits the work table to your machine mat (Cricut, Silhouette, Brother, and others) with a grid and the usable work area. |
| 2 | **Resize Selection** | Sets an exact width × height in **millimeters** for each selected piece (for example, `50` = 50 mm = 5 cm; previously entered in centimeters). Previews every piece at its target size. |
| 3 | **Arrange Objects** | True-shape nesting with PNG silhouette detection, fast rectangle packing, or a uniform grid. Controls spacing, margin, rotation, copies, search effort, piece order, and inner-hole filling — plus **Apply on layers**. |
| 4 | **Fill Bed** | **Automatic** fills the bed (with optional exact copies); **Manual** places exactly the chosen columns × rows. Supports spacing, margin, brick offset, and rotation, and warns when pieces will not fit. |
| 5 | **Image Silhouettes** | Detects silhouettes in a PNG/JPG with OpenCV and draws cut contours on the `CORTE` layer. Optional **Separate silhouettes** (`PIEZAS` layer) and **Ink spread**. |
| 6 | **Cut Guides** | Vertical and horizontal guide lines with custom bleed, thickness, and color, all in millimeters. |
| 7 | **Outline / Peel Frame** | One outline or peel frame per object — straight, rounded, circular, or automatic — with margin, color, and optional ink spread. |
| 8 | **Registration Marks** | Cut corners and registration targets around the bed, on their own layer. |
| 9 | **Snake Cut** | Traces a snake path through rows or columns of touching circles, with two-stroke (out and back) or single closed-stroke delivery. |
| 10 | **Circular Crop** | Frames the image in a circle with adjustable crop sliders and a background fill. |
| 11 | **Mirror (textile vinyl)** | Mirrors the selection in place for cutting from the back, with an optional copy. The reflection is shown in each piece's label. |
| 12 | **Center on Bed** | Centers the selection on the active bed, on one axis or both, with an optional margin. |
| 13 | **Fit to Bed** | Scales the selection to fit the bed while preserving proportions and layers. |
| 14 | **Vector Grid** | Overlays a grid of guides on the selection for precise manual vectorization. |
| 15 | **PRO Exporter** | Exports **CWPRJ** for Brother CanvasWorkspace, cut-ready **SVG**, print-ready **PNG**, or all three, with print/cut layer mapping and registration marks. Its options are built into the panel. |

Every tool in the list is applied from the panel. The old **Print Template** and **Sheet / Template** entries are no longer shown: repeating rows × columns is now covered by the **Manual** mode of **Fill Bed**, and producing a full sheet is handled by **Registration Marks** and the **PRO Exporter**.

### Cut Guides in the preview

Cut Guides draws its vertical and horizontal lines — with the configured bleed, thickness, and color — directly on the live bed, so spacing and margins can be checked before applying.

![Cut Guides overlaid on the live bed preview](screenshots/guides.png)

*Cut Guides updates the live bed as bleed, thickness, and color change.*

### Arrange Objects in depth

**Automatic (by shape)** mode uses the selection's closed contours to fit pieces by their true shape. If a linked image (PNG/JPG) has no vector contour, **Detect PNG silhouette automatically** (on by default) analyses its transparency or background and uses the detected silhouette; an embedded or rotated image without a contour is arranged as a rectangle. Analysis runs **in batches** (one Python/OpenCV process for all images), scales each image to 700 px per side only for the silhouette calculation, and stores a **cache** so the same files are not analysed again.

The available controls are:

- **Minimum spacing**, **margin**, **rotation** (no rotation, 90°, or automatic 0°/90°/180°/270°), and **copies per piece**.
- **Search effort**: fast, balanced, exhaustive, or maximum. Higher effort tests more order combinations; it can take longer, but it keeps the most compact result it finds.
- **Piece order**: automatic, or forced by area, true-shape area, side, height, width, or original order.
- **Use internal holes** (off by default): places pieces inside gaps in other pieces.

The preview draws each silhouette and clips its thumbnail to that shape. **Rectangles (fast)** uses MaxRects packing with rotation; **Uniform grid** keeps a regular grid. Automatic rotation can turn artwork 180° — if your art contains text, choose **Rotate 90°** or **No rotation**.

**Apply** works only on the **active artboard** and warns if something does not fit. To split extra pieces across batches, use **Apply on layers** in Arrange Objects: the first batch stays on the active layer, and each extra batch is placed on a new layer (`Layer 2`, `Layer 3`, … in English; `Capa 2`, `Capa 3`, … in Spanish), all inside the same active artboard and at the same position. No new artboards are created. You can show or hide each layer to work on one batch at a time. Each click performs the full distribution, and there is no numeric option for a maximum number of layers.

![Arrange Objects with Apply on layers distributing extra batches onto new layers](screenshots/arrange-layers.png)

*Apply on layers: the first batch stays on the active layer, and each additional batch gets its own layer on the same active artboard.*

### Image Silhouettes

**Image Silhouettes** analyses the selected image with OpenCV and draws its contours on the `CORTE` layer. With **Separate silhouettes** enabled, it also creates a `PIEZAS` layer with one clipping mask per silhouette. **Ink spread** performs a second pass at `margin + mm`: it fills those dilated contours in the chosen color **behind the artwork** (on the image's layer, at the bottom of the stack), while the cut stays at the original margin. Fills are named `ESCURRIMIENTO n` and are replaced when the tool is applied again.

![Image Silhouettes detecting cut contours from a raster PNG and splitting pieces](screenshots/silhouettes.png)

*Image Silhouettes turns raster artwork into cut contours and can separate each silhouette into its own masked piece.*

### Snake Cut

**Snake Cut** detects rows and columns of circles and traces a snake path through them. Working column by column (or row by row in a horizontal layout), the outbound pass draws alternating semicircles and the return pass draws the complementary ones, completing the outline of every circle. Under **Snake delivery**, choose **Two separate strokes (out and back)** — the default — or **One closed stroke (Snake Cut)**. Set the bleed to `0` and make the circles touch.

### Color picker

The color options (**Cut Guides**, **Outline**, and the **Ink spread** used by Outline and Image Silhouettes) show a **color swatch** and its HEX code. Click the swatch to open an interactive picker with a saturation/brightness square, a hue bar, **HEX** and **RGB** fields, an **eyedropper** (when Illustrator's Chromium allows it), and **quick swatches**. Changes appear instantly in the preview and in the swatch. You can also type a HEX value by hand (`#RGB` and `#RRGGBB` are accepted). Older templates that store color names (red, magenta, and so on) are converted to HEX automatically.

![Interactive color picker with saturation and brightness square, hue bar, HEX and RGB fields](screenshots/color-picker.png)

*Pick a color visually or enter HEX or RGB values; the preview and the swatch update instantly.*

---

## Importing Brother projects (.cwprj)

The **Import…** button in the bed header accepts:

- **`.cwprj`** — a Brother CanvasWorkspace project. The panel decrypts it and converts it to SVG with the bundled converter (`extension\python\cwprj_a_svg.py`), opens the SVG in Illustrator, and reads the pieces automatically.
- **`.svg`** — opens directly in Illustrator.

Requirements for `.cwprj`: **Python 3** installed (the panel looks for `python`, `py -3`, and `C:\Program Files\PyManager\python.exe`). Node must be enabled in CEP; the manifest already sets `--enable-nodejs` and `--mixed-context`.

The converted SVG is saved to a temporary folder and opened as a new document. The original `.cwprj` file is never modified.

---

## PRO Exporter

The PRO Exporter no longer opens a separate window: selecting it shows its options in the panel. By default the panel displays only the essentials — **What to export?**, **Destination folder**, and the export button. Choose **CWPRJ for Brother (CanvasWorkspace)**, **Cut SVG**, **Print PNG**, or **Everything: CWPRJ + SVG + PNG**; the button changes to **Export CWPRJ**, **Export SVG**, **Export PNG**, or **Export all**. Everything else is preconfigured; enable **Show advanced options** when you need to change layers, resolution, background, and so on.

The panel **remembers the exporter settings** (format, folder, advanced options, image per piece, and so on) for next time. **Reset** returns to the defaults. By default, the CWPRJ image is **One: full image**; **Separate pieces (one image per piece)** is available under advanced options.

In CWPRJ, coordinates start at the **top-left corner of the cutting area**, as in CanvasWorkspace, and the design is exported centered on the chosen sheet (A4, Letter, and so on). CanvasWorkspace shows A4 or Letter sheets on a visual 12 × 12 in (305 × 305 mm) mat with the sheet in the top-left corner; if you want the drawing centered on the entire mat, choose that 12 × 12 in size as the bed.

![PRO Exporter options integrated in the Cutting Tools PRO panel](screenshots/exporter.png)

*The PRO Exporter lives in the same panel: pick a format, confirm the destination, and export. Layer, resolution, and background settings are one toggle away.*

| Option | What it does |
| --- | --- |
| **What to export?** | Choose the format: **CWPRJ for Brother (CanvasWorkspace)** (requires Python + `svgelements`; the intermediate PNG and SVG are deleted when it finishes), **Cut SVG**, **Print PNG**, or **Everything: CWPRJ + SVG + PNG**. |
| **What to export** (advanced) | **By layers**: one layer for the PNG and another for the SVG. **All layers**: exports the whole drawing — images, silhouettes, text, and paths from every layer — without using the layer selectors. |
| **PRINT layer** | Layer (or sublayer) captured as the PNG image (by-layer mode only). |
| **CUT layer** | Layer whose contours are exported to SVG (by-layer mode only). |
| **Include REGISTRATION** | Adds the registration layer to the cut SVG. |
| **All tables** | Exports every artboard; otherwise only the active one is exported. |
| **Image in CWPRJ** | **One**: embeds the full capture. **Separate pieces**: crops the print PNG **for each current piece on the bed** and embeds one `ImageElement` per piece at its real `Offset`. If several copies of the same sticker share one detected silhouette (touching circles), it crops a rectangle for each copy. Uses the active bed (turn off **All tables**). |
| **PNG resolution** | 150, 300, 450, 600, or 750 DPI (default 750, original quality). |
| **PNG background** | Transparent, white, or black. |
| **Base name** | File prefix (empty = document name). |
| **Destination folder** | Where files are saved (pre-filled with Illustrator's Documents folder; created if it does not exist). |
| **Overwrite / Open folder** | If the output exists, it is replaced; when exporting finishes, the folder opens. |

Layers are detected automatically by name (for example, `IMPRESIÓN` / `DISEÑO` for print and `CORTE` / `TROQUEL` for cut), and the exporter never starts with the same layer selected for both.

### From silhouettes to separate pieces

To carry separate silhouettes into `.cwprj`, select **CWPRJ for Brother** and choose **Image in CWPRJ → Separate pieces**. The exporter crops the print PNG for each **current piece** (even when several copies touch and the detected silhouette is a single shape) and writes one `ImageElement` per piece at the same scale as the full image, with the `Offset` of its real position. If there is a single piece with an analysed silhouette, it uses its mask (with transparency); if there are several copies, it crops a rectangle for each piece. This uses the active bed, so do it before exporting (do not switch bed or document).

You do not need to analyse silhouettes first: **Separate pieces** uses the current pieces already shown on the bed (from **Bring selection**), even if copies touch or no Image Silhouettes analysis was run.

When exporting, Illustrator **layers and groups are preserved**: each layer or group is rebuilt in the temporary SVG and passed as a group to the `.cwprj` (for example, `Snake_Cut_Contorno` → `Columna_Snake_1…4`). Loose pieces from an SVG without groups remain independent (no root group is invented). Separate images go into the `IMAGENES_IMPRESION` group, each with its real `Offset`.

**Illustrator is not frozen**: the export is done artboard by artboard. The button shows "Exporting 1 / N…" and the **Example** button turns into **Cancel** so you can stop it between artboards.

---

## Narrow panel

![Cutting Tools PRO docked at a narrow width, with the tool list in a top row](screenshots/narrow-panel.png)

*Below 720 px, the tool list moves to a scrollable top row and the bed uses the remaining space — a comfortable layout for docking the panel to the side.*

Below 720 px wide, the tool list is placed at the top in a scrollable row and the bed takes the rest. It is the comfortable mode for docking the panel to one side of the workspace.

---

## Project structure

```text
cutting-tools-pro/
├─ .github/workflows/release.yml   GitHub Actions: builds release assets and publishes a Release
├─ dist/                           release assets for GitHub Releases
│  ├─ Cutting-Tools-PRO-v1.1.3.zip
│  ├─ Install-Cutting-Tools-v1.1.3.exe
│  └─ SHA256SUMS.txt
├─ docs/PUBLISH-TO-GITHUB.md       repository and release publishing guide
├─ screenshots/
│  ├─ hero.png
│  ├─ workspace.png
│  ├─ arrange-layers.png
│  ├─ silhouettes.png
│  ├─ exporter.png
│  ├─ color-picker.png
│  ├─ guides.png
│  └─ narrow-panel.png
├─ tools/build-release.ps1         builds ZIP, EXE, and SHA256SUMS.txt
├─ tools/Installer.cs              self-contained installer source
├─ tools/installer.ico             installer icon
├─ extension/
│  ├─ CSXS/manifest.xml            CEP manifest (ID, ILST host, version, size)
│  ├─ index.html                   workspace (tools | bed)
│  ├─ css/panel.css                styles, including the responsive layout
│  ├─ js/
│  │  ├─ cep.js                    minimal CEP bridge
│  │  ├─ i18n.js                   English / Spanish translations
│  │  ├─ ui.js                     notices and utilities
│  │  ├─ tools.js                  registry of the 15 tools and icons
│  │  ├─ machines.js               machine mats and sheet sizes (mm)
│  │  ├─ layout.js                 nesting engine: shape nesting, grid, fill
│  │  ├─ silueta-auto.js           normalizes PNG silhouettes for Arrange
│  │  ├─ model.js                  options, preview, and apply
│  │  ├─ preview.js                draws the bed, pieces, and layers
│  │  ├─ host.js                   ExtendScript commands
│  │  ├─ workspace.js              UI: tool list, options, status, actions
│  │  ├─ cwprj.js / exporter.js    export and import flow
│  │  └─ colorpicker.js            color picker
│  ├─ python/                      CWPRJ/SVG converters and silhouette scripts
│  ├─ icons/                       panel icon
│  └─ jsx/                         scripts for the 15 tools (UTF-8, no #target)
├─ install.bat / install.ps1       portable installer
├─ setup-python.bat / setup-python.ps1  installs optional Python packages inside the extension
├─ uninstall.bat / uninstall.ps1   removes the extension
├─ diagnostics.bat / diagnostics.ps1  checks the installation and CEP runtime
├─ HOW-TO-INSTALL.txt              quick instructions for the portable package
├─ requirements.txt                optional Python dependencies
├─ README.md
└─ CHANGELOG.md
```

---

## Adding a tool with live preview

1. Create the `.jsx` in `extension\jsx\` (no `#target`, UTF-8 without BOM) and register it in `tools.js` like any other tool.
2. Add its model in `extension\js\model.js`:

```js
MODELS.my_tool = {
    options: [
        { key: 'margin', label: 'Margin', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 }
    ],
    build: function (ctx) {
        // return { placements, overlays, detail }
        return { placements: [], overlays: [], detail: '2 mm' };
    },
    apply: function (ctx) {
        // { kind: 'place', placements }  or  { kind: 'script', es: '...' }
        return { kind: 'script', es: Host.myScript({ margin: ctx.opts.margin }) };
    }
};
```

With that, the tool gets integrated options, a live preview, and an Apply button without touching the interface: the tool list and options panel are generated automatically.

---

## Troubleshooting

**The panel does not appear in Window → Extensions**

1. Run `diagnostics.bat` and review its warnings.
2. Check that `PlayerDebugMode = 1` is set for `CSXS.12` (Illustrator 2026 uses CEP 12.1).
3. Restart Illustrator completely.
4. In some versions the menu is under **Window → Extensions (Legacy)**.

**"Selection lost"**

The Illustrator selection changed since you brought the pieces in. The panel blocks Apply to avoid placing objects in the wrong place: press **Bring selection** again.

**"N pieces do not fit"**

Reduce the spacing or margin, choose another bed or sheet, or change the mode. Pieces that do not fit are not placed, and the panel tells you how many there were.

**"Missing OpenCV/NumPy" or "No module named 'cv2'"**

The client has Python 3 but the optional packages are missing. Close Illustrator and run `setup-python.bat` from the installer folder. It installs `opencv-python`, `numpy`, `Pillow`, `svgelements` and `pycryptodome` inside the extension; no global Python changes are needed. The current installer also performs this step automatically. If the message says Python 3 was not found, install Python 3 from python.org and run `setup-python.bat` again.

**"module 'cv2' has no attribute 'imread'"**

The Python in use has an incomplete or unrelated module named `cv2` that imports but does not contain OpenCV's functions. Close Illustrator and run `setup-python.bat` from the installer folder. The current installer also detects this case automatically and installs the official OpenCV inside the extension, which takes precedence over the broken module. If the message persists, run `diagnostics.bat` and check for another file or folder named `cv2` earlier in the Python path.

**"pip is not available for this Python installation"**

The client has Python 3, but neither pip nor ensurepip is present. Current installers and `setup-python.bat` handle this case automatically: they download `get-pip.py` and use a temporary copy of pip. The client's Python is not modified. If the download fails, check the internet connection and run `setup-python.bat` again.

**Logs:** `%TEMP%\CEP12-ILST.log`

---

## Uninstall

Close Illustrator, double-click **`uninstall.bat`**, then reopen Illustrator. You can also run:

```powershell
powershell -ExecutionPolicy Bypass -File uninstall.ps1
```

Pass `-CleanDebugMode` to also remove `PlayerDebugMode` from CSXS 9–12 (this affects other unsigned extensions you have installed):

```powershell
powershell -ExecutionPolicy Bypass -File uninstall.ps1 -CleanDebugMode
```

---

## Technical notes and limits

- **Format:** a CEP panel (HTML/JS with an ExtendScript bridge). Tested with Illustrator 2026 (30.3.0); the manifest accepts Illustrator 2022 and later. The installer enables `PlayerDebugMode` for CSXS 9–12.
- **Units:** millimeters; conversion to points (`2.834645 pt/mm`) happens in the last step.
- **Preview:** the real image of the selection (captured at 72 DPI with transparency and cropped per piece, respecting rotation and mirroring) is shown only while **Real preview** is enabled. It is off by default and forced on in **Image Silhouettes**. Without it you see the schematic view with silhouettes, outlines, and labels, plus the outer rectangle. For a PNG with transparency, empty areas show the bed and no white box is painted.
- **Read limit:** up to 120 objects per selection.
- **Smoothing:** the passes use Chaikin, followed by a circular moving average (window 2^passes + 1) that removes edge "sawtooth" without over-rounding corners. Nodes are then reduced with a 0.1 px tolerance: with **Simplify** at 0.6 px and 4 passes, 59,920 points drop to ~5,300 while looking equally smooth (Apply takes tenths of a second instead of seconds). The host's Bézier finishing is applied only when 2,500 or fewer points remain; polygons with more than 8,191 points are subsampled to Illustrator's limit.
- **Apply on layers:** **Apply** creates no extra artboards and warns about anything that does not fit. The **Apply on layers** button in Arrange Objects distributes batches across the active artboard, with one layer per batch (the first stays on the active layer). No new artboards are created.
- **Layer names in the current build:** some layer names created or detected by the extension are fixed literals and keep their names in both UI languages: `IMPRESIÓN` / `DISEÑO` (print), `CORTE` / `TROQUEL` (cut), `PIEZAS` (pieces), `ESCURRIMIENTO n` (ink spread), `Snake_Cut_Contorno`, and `IMAGENES_IMPRESION`. Numbered overflow layers follow the interface language (`Layer 2` or `Capa 2`).
- **Python dependencies:** when the client does not already have the required packages, the installer downloads them once into `%APPDATA%\Adobe\CEP\extensions\com.diegotools.herramientascorte\python-deps`. They stay inside the extension and are removed with it. An internet connection is required only for that download.
- **Tests:** 322 automated checks (geometry, shape nesting, multi-layer distribution, English UI details, resizing the bed without moving artboards, copies, holes, cut silhouettes, centering, guides, frames, grid, marks, snake, outline, crop, scale, host commands, ink spread, and separate pieces). Ink spread and separate pieces were additionally verified in Illustrator 2026 (30.3.0) by comparing the cropped masks against the exported cut paths.

---

## License

Copyright © 2026 Diego Tools. All rights reserved.

No `LICENSE` file has been added to this repository yet. The source code and installers are published so the official tool can be installed, used, and redistributed. Reusing the code under an open-source license requires adding the corresponding `LICENSE` file.

---

<p align="center"><sub>Cutting Tools PRO · v1.1.3 · Built for Adobe Illustrator by Diego Tools</sub></p>
