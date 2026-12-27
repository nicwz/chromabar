# Workspace panel backgrounds during transitions

Research date: 2026-12-27. Scope: GNOME Shell 49+, Wayland. This is a proposal for a later experiment, not an implemented or runtime-verified feature.

## Agreed behavior

Each workspace brings its matching panel background into view as the workspace slides. The real clock, status icons, workspace controls, and buttons stay stationary. Cache each workspace's selected source and last valid color/style. Keep the existing transparent Overview behavior; changing Overview is outside this experiment.

## Verified source findings

Caching is feasible, but caching alone does not animate the panel. Shell's workspace animation constructs background/window groups and slides their container; it does not put the real panel into each workspace group. This follows directly from the actors created by `WorkspaceGroup` and `MonitorGroup`. [Shell 49 source](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L16-L286)

The useful integration points remain present in the three checked tags:

| Source checked | Available integration points | Relevant differences |
| --- | --- | --- |
| [49.0](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js) | `MonitorGroup.progress`, `_workspaceGroups`, `_prepareWorkspaceSwitch()`, `_finishWorkspaceSwitch()`, keyboard animation and swipe handlers | Backgrounds and window clones live directly in `WorkspaceGroup`. |
| [50.0](https://github.com/GNOME/gnome-shell/blob/50.0/js/ui/workspaceAnimation.js) | Same integration points | Introduces `BaseWorkspaceGroup` / `WorkspaceBackground`; transition preparation also takes a modal grab and completion releases it. |
| [51.2](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/workspaceAnimation.js) | Same integration points | Preparation/completion also call `blockWorkspaceUpdates()` / `unblockWorkspaceUpdates()`; clone visibility and stacking handling differ. |

Both timed keyboard switching and interactive swipes drive `MonitorGroup.progress`. Swipes can resume an existing animation, reverse direction, and settle at a snap point; the destination workspace is activated in the completion callback. Therefore `active-workspace-changed` alone cannot provide finger-following progress. [Shell 49 controller](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L303-L550), [Shell 51 controller](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/workspaceAnimation.js#L358-L607)

Geometry is more than `progress * monitor width`: Shell adds scaled workspace spacing, handles RTL and vertical layouts, and adjusts vertical workspace positions around the primary panel/fullscreen windows. Its preparation chooses monitors according to the workspaces-only-on-primary preference. A background experiment should follow the actual workspace-group positions rather than invent a second animation distance. [Shell 49 geometry](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L153-L300), [monitor selection](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L343-L383)

These are Shell implementation hooks, not a version-independent extension contract. The concrete changes between the tags above already demonstrate that risk. Wrap only the preparation/completion needed to attach and remove our visuals, call the original methods, and observe the existing progress. Do not copy or replace the controller: that would also inherit responsibility for grabs, compositor state, workspace updates, and completion ordering. This is a recommendation based on the verified implementations above.

## Cache and freshness proposal

Use workspace object identity as the cache key, with the selected source, color/style, and a revision/dirty marker as the value. Invalidate when the source changes, is minimized/unmaximized/unmanaged, moves workspace/monitor, or the background/theme/monitor layout changes. Remove entries when workspaces disappear; do not identify a workspace permanently by its numeric index. Mutter exposes workspace add/remove/reorder signals, and explicitly notes that reordering also changes other workspace indices. [Mutter 49 workspace manager](https://github.com/GNOME/mutter/blob/49.0/src/core/meta-workspace-manager.c#L107-L167)

Populate the cache through the extension's client-surface sampler. Mutter's `WindowActor.get_texture()` exposes the selected window's `Meta.ShapedTexture` and can return null before a surface exists. [Mutter 49 source](https://github.com/GNOME/mutter/blob/49.0/src/compositor/meta-window-actor.c#L748-L771)

Runtime finding from the first two changes: capturing the entire actor with `paint_to_content()` also captures compositor effects. The native regression in [tests/sampling.js](../tests/sampling.js) reproduced a 50% brightness change from a dimming effect; sampling the main client surface instead preserved its original colors. The current clipped offscreen renderer also converts the source to the stage's color space. Reuse that path for future cache population so modal-dialog dimming and floating windows stay excluded. Background-transition layering itself has not been runtime-tested.

Do not promise fresh content from every inactive workspace. Mutter tracks effective visibility and suspension inhibition, including mapped clones and obscured surfaces. A snapshot reads available compositor content; it does not ask an application to render a fresh frame. The freshness limit is an inference from those mechanisms, not a measured guarantee about each application. [Mutter 49 visibility handling](https://github.com/GNOME/mutter/blob/49.0/src/compositor/meta-window-actor.c#L130-L192), [capture implementation](https://github.com/GNOME/mutter/blob/49.0/src/compositor/meta-window-actor.c#L1831-L1908)

Proposed policy: refresh dirty visible sources with bounded sampling; prepare the relevant cache entries before a transition where possible; use the last valid value during the slide. A cold workspace should attempt direct capture, then use its wallpaper-derived fallback if unavailable. Reject late asynchronous results after the source/revision changes. Refresh after settling or the next source damage. Never block a gesture waiting for sampling, and never fall back to stage pixels that could include floating windows.

## Smallest useful visual experiment

Add only background strips; keep all real panel controls in place. First try attaching a strip at the panel band of each existing workspace animation group and temporarily make the real panel fill transparent. If Shell clipping/stacking prevents the correct result, use one clipped background layer underneath the stationary panel contents, positioning its strips from the actual groups. Both are proposed integrations; neither has been validated in this repository. Do not clone or reparent the real panel.

Use Shell's actual progress throughout the drag and its settling animation. Freeze the participating styles for one gesture to avoid a late color replacement under the finger. At completion, apply the settled workspace style before removing temporary strips. The gap between workspaces needs an explicit neutral/background fill, because Shell intentionally includes workspace spacing. [Shell 49 spacing/progress](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L153-L300)

Restoration must also cover reversal, cancellation, rapid repeated switches, Overview entry, disabling the extension, removed sources, and monitor changes. Shell itself has special Overview and cancellation paths, so completion of the originally requested destination is not the only exit. [Shell 49 lifecycle](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/workspaceAnimation.js#L303-L550)

Stationary foreground needs a separate design check: while light and dark backgrounds occupy different parts of the bar, one global black/white foreground choice can leave some controls unreadable. Proposed first prototype: choose foreground per stationary control region against the background currently beneath it, with a temporary local contrast backing only where a region spans incompatible colors. Do not ship a midpoint-wide color flip without testing mixed backgrounds. The visual treatment remains unresolved and should be reviewed before implementation is accepted.

## Later implementation and validation

1. Build the cache independently. Check cold/empty workspaces, source replacement, floating dialogs, workspace insertion/removal/reordering, moved windows, and stale asynchronous results. Keep the current no-maximized wallpaper fallback.
2. Prototype background strips on one primary monitor with keyboard switches and a slow reversible swipe. Check frame-by-frame alignment with window edges, workspace gaps, light/dark foreground readability, and a cancelled swipe returning to the origin.
3. Exercise rapid/reversed gestures, Overview during switching, extension disable mid-switch, fullscreen boundaries, fractional scaling, RTL, reduced/disabled animations, and primary-monitor changes. Verify original panel styles, input, and Shell state are restored on every exit.
4. Repeat runtime checks on GNOME 49, 50, and 51 before claiming support; source inspection alone is insufficient. Check compatibility with extensions modifying the panel or workspace animation, and compare sampling/animation overhead against the existing extension.

No transition behavior was added by this research. Remaining uncertainty is runtime layering/clipping, mixed-background foreground treatment, inactive-app freshness, and compatibility/performance across Shell versions and other extensions.
