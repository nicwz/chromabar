// -*- coding: utf-8-unix -*-

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {chooseColor, panelStyle, topmostMaximized} from './policy.js';

export default class Chromabar extends Extension {
    enable() {
        this._revision = (this._revision ?? 0) + 1;
        this._updateTimeout = 0;
        this._themeTimeout = 0;
        this._color = null;
        this._windows = new Set();
        this._textFades = new Set();
        this._stylesheetText = null;
        const [file, stream] = Gio.File.new_tmp('chromabar-XXXXXX.css');
        stream.close(null);
        this._stylesheet = file;
        global.display.connectObject(
            'notify::focus-window', () => this._queueUpdate(),
            'restacked', () => this._queueUpdate(),
            'window-entered-monitor', () => this._queueUpdate(),
            'window-left-monitor', () => this._queueUpdate(),
            'window-created', (_display, window) => this._watchWindow(window), this);
        global.window_manager.connectObject(
            'map', (_manager, actor) => this._watchActor(actor),
            'destroy', () => this._queueUpdate(),
            'minimize', () => this._queueUpdate(),
            'size-changed', () => this._queueUpdate(),
            'switch-workspace', () => this._queueUpdate(),
            'unminimize', () => this._queueUpdate(), this);
        global.workspace_manager.connectObject('active-workspace-changed', () => this._queueUpdate(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._queueUpdate(), this);
        St.Settings.get().connectObject('notify::color-scheme', () => {
            if (this._themeTimeout) GLib.source_remove(this._themeTimeout);
            // GNOME's screen transition has a 250 ms delay and a 500 ms fade.
            this._themeTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 750, () => {
                this._themeTimeout = 0;
                this._queueUpdate();
                return GLib.SOURCE_REMOVE;
            });
        }, this);
        Main.layoutManager._backgroundGroup.connectObject('child-removed', () => this._queueUpdate(), this);
        Main.overview.connectObject(
            'showing', () => {
                this._stopTextFades();
                Main.panel.remove_style_class_name('chromabar-colors');
            },
            'hidden', () => {
                Main.panel.add_style_class_name('chromabar-colors');
                this._queueUpdate();
            }, this);
        if (!Main.overview.visible) Main.panel.add_style_class_name('chromabar-colors');
        for (const actor of global.get_window_actors()) {
            this._watchWindow(actor.meta_window);
            this._watchActor(actor);
        }
        this._queueUpdate();
    }

    disable() {
        this._revision++;
        this._stopTextFades();
        if (this._updateTimeout) GLib.source_remove(this._updateTimeout);
        if (this._themeTimeout) GLib.source_remove(this._themeTimeout);
        this._updateTimeout = this._themeTimeout = 0;
        for (const actor of global.get_window_actors()) actor.disconnectObject(this);
        for (const window of this._windows) window.disconnectObject(this);
        this._windows.clear();
        for (const object of [global.display, global.window_manager, global.workspace_manager,
            Main.layoutManager, Main.layoutManager._backgroundGroup, Main.overview, St.Settings.get()])
            object.disconnectObject(this);
        if (this._stylesheetText)
            St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this._stylesheet);
        Main.panel.remove_style_class_name('chromabar-fade');
        Main.panel.remove_style_class_name('chromabar-colors');
        this._stylesheet.delete(null);
        this._stylesheet = this._stylesheetText = this._color = null;
    }

    _watchWindow(window) {
        if (this._windows.has(window)) return;
        this._windows.add(window);
        window.connectObject(
            'notify::maximized-horizontally', () => this._queueUpdate(),
            'notify::maximized-vertically', () => this._queueUpdate(),
            'notify::minimized', () => this._queueUpdate(),
            'workspace-changed', () => this._queueUpdate(),
            'unmanaged', () => {
                window.disconnectObject(this);
                this._windows.delete(window);
                this._queueUpdate();
            }, this);
        this._queueUpdate();
    }

    _watchActor(actor) {
        actor.disconnectObject(this);
        actor.connectObject('transitions-completed', () => this._queueUpdate(), this);
        this._queueUpdate();
    }

    _hasMaximizedWindow() {
        const workspace = global.workspace_manager.get_active_workspace();
        const windows = global.display.sort_windows_by_stacking(workspace.list_windows())
            .filter(window => window.get_window_type() === Meta.WindowType.NORMAL);
        return Boolean(topmostMaximized(windows, workspace, Main.layoutManager.primaryIndex));
    }

    _queueUpdate() {
        const revision = ++this._revision;
        if (this._color) this._applyStyle(panelStyle(this._color, this._hasMaximizedWindow()));
        if (this._updateTimeout) GLib.source_remove(this._updateTimeout);
        this._updateTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            this._updateTimeout = 0;
            this._update().catch(error => {
                if (revision === this._revision) console.error('Chromabar color sampling failed:', error);
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    async _sampleColor(x, y) {
        // shortcut: overlaps affect screen samples; capture surfaces if that guarantee is needed.
        const screenshot = new Shell.Screenshot();
        const [content, scale] = await screenshot.screenshot_stage_to_content();
        const texture = content.get_texture();
        const stream = Gio.MemoryOutputStream.new_resizable();
        const pixbuf = await Shell.Screenshot.composite_to_stream(
            texture, x * scale, y * scale, 1, 1, scale, null, 0, 0, 1, stream);
        const pixels = pixbuf.get_pixels();
        stream.close(null);
        return {r: pixels[0], g: pixels[1], b: pixels[2]};
    }

    async _update() {
        if (Main.layoutManager.primaryIndex < 0 || Main.overview.visible) return;
        // Workspace animation clones still cover the destination's screen pixels.
        if (Main.wm._switchInProgress) {
            this._queueUpdate();
            return;
        }
        const revision = this._revision;
        const monitor = Main.layoutManager.primaryMonitor;
        const y = monitor.y + Main.panel.height + 3;
        const colors = await Promise.all([0.25, 0.75].map(fraction =>
            this._sampleColor(monitor.x + Math.floor(monitor.width * fraction), y)));
        const color = chooseColor(...colors);
        if (revision !== this._revision) return;
        this._color = color;
        this._applyStyle(panelStyle(color, this._hasMaximizedWindow()));
    }

    *_panelLabels(actor = Main.panel) {
        if (actor instanceof St.Label) yield actor;
        for (const child of actor.get_children()) yield* this._panelLabels(child);
    }

    _stopTextFades() {
        for (const text of this._textFades) text.remove_transition('color');
    }

    _applyStyle(css) {
        if (css === this._stylesheetText) return;
        const labels = [...this._panelLabels()].map(label => [label,
            this._textFades.has(label.clutter_text) ? label.clutter_text.get_color()
                : label.get_theme_node().get_foreground_color()]);
        this._stopTextFades();
        const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
        const active = Main.panel.has_style_class_name('chromabar-fade');
        // Theme reloads skip animations; retain the old rule until the class changes.
        const next = active ? '#panel' : '#panel.chromabar-fade';
        const previous = active ? '#panel.chromabar-fade' : '#panel';
        const stylesheet = css.replaceAll('#panel', next) + '\n' +
            (this._stylesheetText ?? '').replaceAll('#panel', previous);
        this._stylesheet.replace_contents(new TextEncoder().encode(stylesheet), null, false,
            Gio.FileCreateFlags.NONE, null);
        if (this._stylesheetText) theme.unload_stylesheet(this._stylesheet);
        theme.load_stylesheet(this._stylesheet);
        if (active) Main.panel.remove_style_class_name('chromabar-fade');
        else Main.panel.add_style_class_name('chromabar-fade');
        this._stylesheetText = css;
        if (Main.overview.visible) return;
        for (const [label, from] of labels) {
            label.ensure_style();
            const to = label.get_theme_node().get_foreground_color();
            if (from.equal(to)) continue;
            const text = label.clutter_text;
            const attributes = text.get_attributes();
            const animated = attributes.copy();
            const iterator = attributes.get_iterator();
            const colors = [Pango.AttrType.FOREGROUND, Pango.AttrType.FOREGROUND_ALPHA]
                .map(type => iterator.get(type)).filter(Boolean);
            // Pango foreground attributes otherwise override the animated Clutter color.
            animated.filter(attribute => colors.some(color => attribute.equal(color)));
            text.set_attributes(animated);
            const originalColor = text.get_color();
            text.set_color(from);
            this._textFades.add(text);
            text.ease_property('color', to, {
                duration: 260,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onStopped: () => {
                    if (text.get_attributes().equal(animated)) text.set_attributes(attributes);
                    text.set_color(originalColor);
                    this._textFades.delete(text);
                },
            });
        }
    }
}
