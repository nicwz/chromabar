# Chromabar v2 release candidate

Local checkpoint: `v2.0.0-rc.1`. Its behavior was selected for stable 2.0.0; the workspace-slide prototype is excluded. Release preparation changes the version label and gives the stable capture effect its own type name so it can load after disabling an experimental copy.

- Floating windows and compositor dimming cannot affect panel colors.
- The topmost maximized window on the panel's workspace supplies its client-surface colors. Content changes refresh automatically, capped at ten samples per second.
- Workspaces without a qualifying maximized window use the wallpaper. Existing 260 ms fades remain.

Validation: lint, policy assertions, packaging checks, and 147 native checks on GNOME Shell 51.2 / Wayland at 100%, 125%, and 200% scaling. The separately installed experimental extension is active; stable Chromabar is preserved and disabled. GNOME 49/50 runtime compatibility and performance benchmarks remain unverified.

The workspace-transition experiment starts after this checkpoint. To return to this candidate with a clean working tree:

```sh
git switch codex/v2-release-candidate
```

Local packages and verification evidence are retained under `output/releases/v2.0.0-rc.1/`.
