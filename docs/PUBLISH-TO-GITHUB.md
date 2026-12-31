# Publishing Cutting Tools PRO to GitHub

This guide prepares the repository
[`Chimiscuilo123/cutting-tools-pro`](https://github.com/Chimiscuilo123/cutting-tools-pro)
for publication. It does not upload anything automatically.

- Owner: `Chimiscuilo123` (verified GitHub account)
- Repository: `cutting-tools-pro`
- URL: `https://github.com/Chimiscuilo123/cutting-tools-pro`
- Default branch: `main`
- Current release: `v1.1.3`

## 1. Review what will be published

- The README screenshots live in `screenshots/` (`hero.png`, `workspace.png`,
  `arrange-layers.png`, `silhouettes.png`, `exporter.png`, `color-picker.png`, `guides.png`,
  `narrow-panel.png`). Make sure they are images you want to make public.
- Do not add working documents that contain personal artwork or data.
- `dist/` contains the files that are attached to the release. Do not publish old local builds.
- The repository has no license file, so all rights are reserved by the author. See section 5
  before making the repository public.
- `.gitignore` excludes Python caches, editor folders, logs, and local `.env` files. Review
  `git status` before every push.

## 2. Create the repository and push the project

Create a new repository named `cutting-tools-pro` in the `Chimiscuilo123` account. Do not add a
README, `.gitignore`, or license on GitHub: the project already includes its README and
`.gitignore` and intentionally has no license file.

Suggested description:

> Adobe Illustrator CEP extension with 15 cutting tools, shape-based nesting, Brother
> CanvasWorkspace export, and live preview. Available in Spanish and English.

Suggested topics:

`adobe-illustrator`, `illustrator-plugin`, `cep-extension`, `cutting`, `nesting`, `svg`,
`cwprj`, `brother-canvasworkspace`, `vinyl-cutting`, `cutting-plotter`

### From the GitHub website

1. Open <https://github.com/Chimiscuilo123/cutting-tools-pro> (or create it with
   **New repository**).
2. Select **Add file > Upload files**.
3. Drag the contents of the project root (the folder that contains `README.md`) into the upload
   area; do not drag the parent folder.
4. Enter the commit message `Cutting Tools PRO v1.1.3` and click **Commit changes**.

### From Git on the command line

```powershell
cd "C:\path\to\cutting-tools-pro"
git init
git add .
git commit -m "Cutting Tools PRO v1.1.3"
git branch -M main
git remote add origin https://github.com/Chimiscuilo123/cutting-tools-pro.git
git push -u origin main
```

If the `origin` remote already exists, run
`git remote set-url origin https://github.com/Chimiscuilo123/cutting-tools-pro.git` instead of
`git remote add origin ...`. If the remote repository already has commits, pull or rebase before
pushing.

## 3. Publish release v1.1.3

The release assets for `v1.1.3` are generated in `dist/` by `tools/build-release.ps1`:

- `Install-Cutting-Tools-v1.1.3.exe` - self-contained Windows installer.
- `Cutting-Tools-PRO-v1.1.3.zip` - portable ZIP with the extension, installer scripts,
  Python dependency setup, documentation, and screenshots.
- `SHA256SUMS.txt` - SHA-256 checksums for the two assets.

Build them from the project root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

The version is read from `extension/CSXS/manifest.xml` (currently `1.1.3`). The build requires
the eight screenshot files listed in section 1. Pass `-Version 1.1.3` to set the version
explicitly, or `-SkipExe` to build only the portable ZIP and checksums.

### From the GitHub website

1. Open <https://github.com/Chimiscuilo123/cutting-tools-pro/releases/new>.
2. Set **Choose a tag** to `v1.1.3` and create the tag from `main` if it does not exist.
3. Set the title to `Cutting Tools PRO v1.1.3`.
4. Attach the three files from `dist/` listed above.
5. Click **Publish release**.

### With GitHub CLI

```powershell
gh auth status
gh release create v1.1.3 `
  dist/Install-Cutting-Tools-v1.1.3.exe `
  dist/Cutting-Tools-PRO-v1.1.3.zip `
  dist/SHA256SUMS.txt `
  --title "Cutting Tools PRO v1.1.3" `
  --generate-notes
```

Run `gh auth login` first if `gh auth status` reports that you are not logged in. If the local
tag does not exist yet, `gh release create` creates it at the current commit.

## 4. Automate with GitHub Actions

The workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml):

- runs manually from the repository's **Actions** tab (select the release workflow, then
  **Run workflow**);
- also runs when a `v*` tag is pushed;
- builds the ZIP and EXE on a `windows-latest` runner with `./tools/build-release.ps1`;
- uploads every file in `dist/` as a workflow artifact;
- when triggered by a tag, creates the GitHub Release with `gh` and attaches every file in
  `dist/`.

The workflow already has the required `contents: write` permission. For `v1.1.3`, either push
the tag (recommended, because the workflow then creates the release automatically) or run the
workflow manually from `main` to download the build artifacts and attach them to a release by
hand.

## 5. License

The repository has **no license file**: all rights are reserved by the author. Making the
repository public does not grant anyone permission to reuse it. If you want the project to be
open source, add a `LICENSE` file (for example MIT or Apache 2.0), update the **License**
section of the README, and commit both changes before publishing the repository.

## 6. Final checks

- The README references the eight screenshots in `screenshots/` and links to the `v1.1.3` asset
  names.
- Release `v1.1.3` contains `Install-Cutting-Tools-v1.1.3.exe`,
  `Cutting-Tools-PRO-v1.1.3.zip`, and `SHA256SUMS.txt`.
- `Get-FileHash -Algorithm SHA256 -Path .\dist\*.exe, .\dist\*.zip` matches the checksums in
  `SHA256SUMS.txt` (case-insensitive).
- On a clean machine, the EXE copies the extension and the panel appears under
  **Window > Extensions > Cutting Tools PRO**.
- The portable ZIP installs with `install.bat` without using the EXE.
- `HOW-TO-INSTALL.txt` inside the ZIP matches the current release asset names and installer
  behavior.
