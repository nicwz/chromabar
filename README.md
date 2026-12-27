# Chromabar

A small fork of [Panel Color Matcher](https://github.com/otsaloma/panel-color-matcher)
for GNOME 49–51 on Wayland.

The panel matches a fully maximized window on the current workspace and the
panel's monitor. Minimized windows and half-screen tiling do not trigger this
style. Solid/gradient changes start immediately using the last sampled color,
like [Vibe Panel's window-state updates](https://github.com/pakovm-git/vibe-panel/blob/main/extension.js).
The original color sampler uses a 100 ms settling delay instead of 500 ms and
refreshes after window animations and Overview close. Workspace animations are
allowed to finish before sampling, so their temporary pixels cannot leave a
stale color behind. Panel backgrounds use GNOME's native 260 ms fade for state
and color changes; text and icons update immediately.

When no window is fully maximized, choose a desktop style in the extension's
preferences:

- **Wallpaper gradient** (default): the sampled color mixed with 5% white or
  black, whichever improves contrast with the automatically selected text
  color, fading from opaque at the panel's top to transparent at its bottom.
- **Fully transparent**: no panel background.
- **Solid wallpaper color**: the original, unadjusted sampled color.

Overview keeps its transparent panel and uses the active theme's text, icon,
and workspace-dot colors.

## Install

```sh
make install
```

For a newly installed extension, log out and back in once so GNOME discovers it.
Then enable **Chromabar** and disable the original **Panel Color Matcher** in
Extensions. Preferences are available there or with:

```sh
gnome-extensions prefs chromabar@pakovm-git
```

Chromabar has its own UUID and settings and does not overwrite the original.
Other extensions that style or blur the panel may affect the result.

## Build and check

Requires GJS, GNOME extension tools, GLib schema tools, and upstream's `oxlint`.
No runtime dependencies were added.

```sh
make check
make pack
```

The ZIP is `chromabar@pakovm-git.shell-extension.zip`.
`tests/windows.js` provides two colored windows for a disposable GNOME session.
With those windows open and animations disabled, the exported `run(Main)` in
`tests/shell.js` checks maximization, focus, minimization, workspaces, monitors,
and the three desktop styles. It requires two monitors in the test session.
With animations enabled, `run(Main)` in `tests/animations.js` checks immediate
solid/gradient changes and verifies that the final screen color is matched
after maximize, unmaximize, workspace switches, and Overview without changing focus.
`tests/transitions.js` checks rendered intermediate pixels during color and
solid/gradient fades in the same disposable session.
`tests/overview.js` compares Overview text, icons, and workspace dots against
light/dark theme fixtures with Chromabar disabled, while checking panel transparency.

## Sampling limitation

Chromabar deliberately keeps upstream's two screen-pixel samples, at 25% and
75% of the monitor width just below the panel, and its original color-selection
and light/dark text logic. An overlapping floating window can affect the sampled
color. Wallpaper matching also samples the visible screen, not the image file.
Wallpaper changes are picked up on the next window/workspace update, as upstream.

Original work by Osmo Salomaa. Fork maintained by
[pakovm-git](https://github.com/pakovm-git). Licensed under GPL-3.0; see `COPYING`.
