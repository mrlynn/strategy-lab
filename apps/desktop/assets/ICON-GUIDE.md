# Strategy Lab · Mac icon package

The **Chart in a Flask** identity combines a rounded laboratory flask, a market line that rises,
dips, recovers and pulls back, and an apricot discovery bubble. It represents learning about
markets by testing ideas. The app icon contains the symbol only; the wordmark and tagline
“Learn markets. Test ideas.” belong outside the icon.

## Package contents

| File or folder                 | Use                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------- |
| `StrategyLab.icns`             | Electron and macOS application bundle icon                                      |
| `StrategyLab-1024.png`         | Full-resolution application icon with transparent outer margins                 |
| `source/strategy-lab-icon.svg` | Editable, resolution-independent master                                         |
| `StrategyLab.iconset/`         | All ten standard and Retina macOS icon representations                          |
| `AppIcon.appiconset/`          | The same representations plus `Contents.json`, ready for an Xcode asset catalog |
| `png/`                         | Transparent PNG exports at 16, 32, 64, 128, 256, 512 and 1024 pixels            |
| `brand/`                       | Standalone color, monochrome and white reversed marks in SVG and 1024px PNG     |
| `Preview.png`                  | Light/dark presentation and actual-size readability sheet                       |
| `manifest.json`                | Palette, geometry, size mappings and master SVG checksum                        |

## Palette and geometry

| Color   | Hex       | Role                                         |
| ------- | --------- | -------------------------------------------- |
| Indigo  | `#343369` | Mac tile; flask outline on light backgrounds |
| Mint    | `#8BD5BA` | Flask outline on the tile; market chart      |
| Apricot | `#F2B18F` | Discovery bubble                             |

The master uses a 1024 × 1024 canvas. The tile occupies an 824 × 824 square starting at
100, 100, with 185px corner radii. The surrounding canvas is transparent. Preserve these
margins so the icon sits comfortably alongside other Mac icons. macOS supplies its own
Dock shadow; the artwork has no baked-in shadow, texture or gradient.

Use the full-color tile on either light or dark desktops. Use the color or monochrome
standalone mark on light surfaces, and the white reversed mark on dark surfaces. Keep
at least one bubble diameter of clear space around a standalone mark. Do not stretch,
rotate, recolor, add chart axes or put the tagline inside the app icon. Use the supplied
small PNGs for small placements rather than a screenshot of the presentation sheet.

## Rebuild from the repository

The authoritative source is `apps/desktop/assets/icon.svg`. All package artwork is rendered
from that SVG, not resized from an AI-generated image. Edit its vector paths and colors,
then run from the repository root on a Mac:

```sh
npm run app:icons
```

This uses the desktop workspace's Sharp dependency to render transparent sRGB PNGs, then
Apple's built-in `iconutil` and `ditto` to create the `.icns` and ZIP. Output is in
`apps/desktop/build/Strategy-Lab-Mac-Icons/`, with a sibling `Strategy-Lab-Mac-Icons.zip`.
The generated build folder is ignored by Git; the editable source and generator are tracked.

## Use in the Mac app

The Electron packaging script regenerates the package and passes `StrategyLab.icns` to
Electron Packager. From the repository root:

```sh
npm run app:build     # build a new Strategy Lab.app with this icon
npm run app:install   # rebuild and replace the copy in /Applications
```

Changing the SVG alone does not change an already installed app's icon. Reinstall the
bundle, quit any old running copy and reopen it to update the Dock icon. For a native
Xcode app, drag `AppIcon.appiconset` into `Assets.xcassets` and select `AppIcon` as the
application icon asset.
