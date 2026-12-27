# Chromabar

**Opinionated style for GNOME’s top bar.**

Draws its colors from its surroundings and fades into transparency, giving your
desktop a sense of more vertical space. When a window is maximized, the panel
turns solid to blend with it, while a subtle separator keeps the top bar distinct.

<img width="498" height="354" alt="Grabación de pantalla desde 2026-12-27 18-32-39" src="https://github.com/user-attachments/assets/d880672d-5b94-434a-b29e-46ef34d97187" />


For **GNOME 49–51 on Wayland**. No appearance settings—just enable it.

## How it behaves

- On the desktop, the panel fades from a wallpaper-matched color to transparency,
  with a 5% lightening or darkening to improve text contrast.
- Fully maximized windows make the primary monitor's panel solid. Only windows
  on the current workspace and panel monitor count; minimized, fullscreen and
  half-tiled windows do not.
- Colors, text and workspace indicators fade gently between states. The thin
  inset separator keeps the panel height and window work area unchanged.
- Overview stays transparent and uses the active theme's foreground colors.
- Static wallpaper changes refresh automatically. Dark/light theme changes
  request a refresh after the theme transition finishes.

## Install

Download `chromabar@pakovm-git.shell-extension.zip` from the
[latest release](https://github.com/pakovm-git/chromabar/releases/latest), then run:

```sh
gnome-extensions install --force chromabar@pakovm-git.shell-extension.zip
```

Log out and back in, then enable **Chromabar** in Extensions. Disable the
original **Panel Color Matcher** if it is installed.

Chromabar has its own UUID and does not overwrite the original.
Other extensions that style or blur the panel may affect the result.

## Color sampling

Chromabar keeps upstream's two screen-pixel samples and its original color-selection
and light/dark text logic, with a 100 ms settling delay. An overlapping floating
window can affect the sampled color when another event refreshes it. There are
no added per-window movement/resize refresh hooks and no polling.

Live/video wallpaper tracking is outside this extension's scope. Native runtime
checks have been run on GNOME 51; GNOME 49/50 have not been runtime-tested.

## Build and check

Requires GJS, GNOME extension tools and `oxlint`.
No runtime dependencies were added.

```sh
make check
make pack
```

The ZIP is `chromabar@pakovm-git.shell-extension.zip`. `make install` installs
from the checkout. The modules in `tests/` provide native regression checks for
a disposable GNOME session; `tests/windows.js` opens the colored window fixtures.

## Credits and license

A fork of [Panel Color Matcher](https://github.com/otsaloma/panel-color-matcher)
by Osmo Salomaa, maintained by [pakovm-git](https://github.com/pakovm-git).
Licensed under GPL-3.0; see [COPYING](COPYING) and [AUTHORS.md](AUTHORS.md).
