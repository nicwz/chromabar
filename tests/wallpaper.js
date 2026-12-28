import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {panelStyle} from '../policy.js';

// Run in a disposable GNOME session; only its private wallpaper settings are changed.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
    const saved = ['picture-uri', 'picture-uri-dark', 'picture-options']
        .map(key => [key, settings.get_user_value(key)]);
    const windows = global.get_window_actors().map(actor => actor.meta_window).filter(window => !window.minimized);
    const delay = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    const files = [];
    const checks = [];
    try {
        Main.overview.hide();
        for (const window of windows) window.minimize();
        await delay(700);
        const focus = global.display.focus_window;
        for (const color of [{r: 20, g: 40, b: 60}, {r: 220, g: 230, b: 240}]) {
            const [file, stream] = Gio.File.new_tmp('chromabar-wallpaper-test-XXXXXX.png');
            stream.close(null);
            files.push(file);
            const pixbuf = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, 16, 16);
            pixbuf.fill(color.r * 0x1000000 + color.g * 0x10000 + color.b * 0x100 + 255);
            pixbuf.savev(file.get_path(), 'png', [], []);
            settings.set_string('picture-options', 'wallpaper');
            settings.set_string('picture-uri', file.get_uri());
            settings.set_string('picture-uri-dark', file.get_uri());
            const expected = panelStyle(color).background;
            const start = GLib.get_monotonic_time();
            while (extension._background !== expected && GLib.get_monotonic_time() - start < 3_000_000)
                await delay(50);
            if (extension._background !== expected)
                throw new Error(`Wallpaper change did not refresh automatically: ${JSON.stringify(extension._color)}`);
            if (global.display.focus_window !== focus || Main.overview.visible || extension._hasMaximizedWindow())
                throw new Error('Wallpaper refresh must not need a focus, Overview or maximization change');
            checks.push(`Automatic wallpaper refresh: rgb(${color.r}, ${color.g}, ${color.b})`);
        }
        return checks;
    } finally {
        for (const [key, value] of saved) {
            if (value === null) settings.reset(key);
            else settings.set_value(key, value);
        }
        await delay(700);
        for (const file of files) file.delete(null);
        for (const window of windows) window.unminimize();
    }
}
