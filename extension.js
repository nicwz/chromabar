// -*- coding: utf-8-unix -*-

import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {chooseColor, panelStyle, topmostMaximized} from './policy.js';

export default class Chromabar extends Extension {
    enable() {
        this._enabled = true;
        this._revision = (this._revision ?? 0) + 1;
        this._later = 0;
        this._windows = new Set();
        this._stylesheetText = null;
        const [file, stream] = Gio.File.new_tmp('chromabar-XXXXXX.css');
        stream.close(null);
        this._stylesheet = file;
        this._settings = this.getSettings();
        this._settings.connectObject('changed', () => this._queueUpdate(), this);
        global.display.connectObject(
            'notify::focus-window', () => this._queueUpdate(),
            'restacked', () => this._queueUpdate(),
            'window-entered-monitor', () => this._queueUpdate(),
            'window-left-monitor', () => this._queueUpdate(),
            'window-created', (_display, window) => this._watchWindow(window), this);
        global.window_manager.connectObject(
            'destroy', () => this._queueUpdate(),
            'minimize', () => this._queueUpdate(),
            'size-changed', () => this._queueUpdate(),
            'switch-workspace', () => this._queueUpdate(),
            'unminimize', () => this._queueUpdate(), this);
        global.workspace_manager.connectObject('active-workspace-changed', () => this._queueUpdate(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._queueUpdate(), this);
        for (const actor of global.get_window_actors()) this._watchWindow(actor.meta_window);
        this._queueUpdate();
    }

    disable() {
        this._enabled = false;
        this._revision++;
        if (this._later) global.compositor.get_laters().remove(this._later);
        this._later = 0;
        for (const window of this._windows) window.disconnectObject(this);
        this._windows.clear();
        for (const object of [global.display, global.window_manager, global.workspace_manager,
            Main.layoutManager, this._settings])
            object.disconnectObject(this);
        if (this._stylesheetText)
            St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this._stylesheet);
        this._stylesheet.delete(null);
        this._stylesheet = this._stylesheetText = this._settings = null;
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

    _queueUpdate() {
        this._revision++;
        if (this._later) return;
        this._later = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._later = 0;
            this._update().catch(error => {
                if (this._enabled) console.error('Chromabar color sampling failed:', error);
            });
            return false;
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
        if (Main.layoutManager.primaryIndex < 0) return;
        const revision = this._revision;
        const workspace = global.workspace_manager.get_active_workspace();
        const windows = global.display.sort_windows_by_stacking(workspace.list_windows())
            .filter(window => window.get_window_type() === Meta.WindowType.NORMAL);
        const window = topmostMaximized(windows, workspace, Main.layoutManager.primaryIndex);
        const monitor = Main.layoutManager.primaryMonitor;
        const y = monitor.y + Main.panel.height + 3;
        const colors = await Promise.all([0.25, 0.75].map(fraction =>
            this._sampleColor(monitor.x + Math.floor(monitor.width * fraction), y)));
        const color = chooseColor(...colors);
        if (!this._enabled || revision !== this._revision) return;
        this._applyStyle(panelStyle(color, window ? 'solid' : this._settings.get_string('desktop-style')));
    }

    _applyStyle(css) {
        if (css === this._stylesheetText) return;
        const theme = St.ThemeContext.get_for_stage(global.stage).get_theme();
        this._stylesheet.replace_contents(new TextEncoder().encode(css), null, false,
            Gio.FileCreateFlags.NONE, null);
        if (this._stylesheetText) theme.unload_stylesheet(this._stylesheet);
        theme.load_stylesheet(this._stylesheet);
        this._stylesheetText = css;
    }
}
