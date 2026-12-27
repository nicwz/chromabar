# Changelog

## 2.0.0 — 2026-12-27

- Floating windows and compositor dimming no longer affect panel colors.
- Panel colors refresh automatically when the topmost maximized window redraws, including changes inside an application without a focus change.
- Workspaces without a qualifying maximized window match the wallpaper independently of overlapping windows.
- Preserve the desktop gradient, solid maximized style, 260 ms fades, thin inset separator, and transparent Overview.

This release keeps the stable `chromabar@pakovm-git` identity. Disable experimental Chromabar copies before enabling it. The workspace-slide prototype is excluded.

Native checks run on GNOME Shell 51.2 / Wayland. GNOME 49/50 runtime compatibility and sustained performance have not been verified.

## 1.0.0 — 2026-12-27

Initial Chromabar release, with an opinionated desktop gradient, maximized-window matching, gentle color and text fades, wallpaper/theme refresh, and transparent Overview.
