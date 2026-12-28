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
    const dark = {r: 20, g: 40, b: 60};
    const light = {r: 220, g: 230, b: 240};
    const busyDark = [{r: 180, g: 20, b: 20}, {r: 20, g: 20, b: 180}];
    const busyLight = [{r: 255, g: 255, b: 255}, {r: 0, g: 255, b: 255}, {r: 255, g: 255, b: 0}];
    const fixtures = [
        {name: 'Calm dark wallpaper', colors: [dark], start: '19, 38, 57'},
        {name: 'Calm light wallpaper', colors: [light], start: '222, 231, 241'},
        {name: 'Vivid single color stays full color', colors: [{r: 255, g: 0, b: 0}], start: '242, 0, 0'},
        {name: 'Busy dark strip uses black plus 20% average tint', colors: busyDark, start: '20, 4, 20'},
        {name: 'Busy light strip uses light base plus 20% average tint', colors: busyLight, start: '226, 243, 226'},
        {name: 'Brightness variation triggers fallback without hue variation',
            colors: [{r: 0, g: 0, b: 0}, {r: 240, g: 240, b: 240}], start: '24, 24, 24'},
        {name: 'Busy content below the top strip is ignored', colors: [dark], lower: busyLight, start: '19, 38, 57'},
    ];
    try {
        Main.overview.hide();
        for (const window of windows) window.minimize();
        await delay(700);
        const focus = global.display.focus_window;
        for (const fixture of fixtures) {
            const [file, stream] = Gio.File.new_tmp('chromabar-wallpaper-test-XXXXXX.png');
            stream.close(null);
            files.push(file);
            const pixbuf = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, 192, 108);
            for (const [colors, y] of [[fixture.colors, 0], [fixture.lower ?? fixture.colors, 16]]) {
                colors.forEach((color, i) => pixbuf.new_subpixbuf(i * 192 / colors.length, y,
                    192 / colors.length, y ? 92 : 16).fill(
                    color.r * 0x1000000 + color.g * 0x10000 + color.b * 0x100 + 255));
            }
            pixbuf.savev(file.get_path(), 'png', [], []);
            settings.set_string('picture-options', 'stretched');
            settings.set_string('picture-uri', file.get_uri());
            settings.set_string('picture-uri-dark', file.get_uri());
            const expected = `background-gradient-start: rgb(${fixture.start})`;
            const start = GLib.get_monotonic_time();
            while (!extension._background?.includes(expected) && GLib.get_monotonic_time() - start < 3_000_000)
                await delay(50);
            if (!extension._background?.includes(expected))
                throw new Error(`${fixture.name}: expected ${expected}, got ${extension._background}`);
            await delay(300);
            const [, gradientStart, gradientEnd] = extension._backgroundActor.get_theme_node().get_background_gradient();
            if (gradientStart.alpha !== 255 || gradientEnd.alpha !== 0 ||
                !extension._background.includes('background-gradient-direction: vertical'))
                throw new Error(`${fixture.name}: the fade to transparency must remain intact`);
            if (extension._wallpaperSamples.length !== 192)
                throw new Error('Wallpaper analysis must cover the full 48 by 4 grid');
            if (fixture.colors.length === 1 && extension._background !== panelStyle(fixture.colors[0]).background)
                throw new Error('Calm wallpapers must retain their existing full-color styling');
            if (global.display.focus_window !== focus || Main.overview.visible || extension._hasMaximizedWindow())
                throw new Error('Wallpaper refresh must not need a focus, Overview or maximization change');
            checks.push(fixture.name);
        }
        const client = global.get_window_actors().map(actor => actor.meta_window)
            .find(window => window.title === 'Chromabar dark');
        if (!client) throw new Error('Open tests/windows.js before testing the wallpaper cache');
        for (const key of ['picture-uri', 'picture-uri-dark']) settings.set_string(key, files[3].get_uri());
        const ready = GLib.get_monotonic_time();
        while (!extension._background?.includes('background-gradient-start: rgb(20, 4, 20)') &&
            GLib.get_monotonic_time() - ready < 3_000_000) await delay(50);
        if (!extension._background?.includes('background-gradient-start: rgb(20, 4, 20)'))
            throw new Error('Busy wallpaper must finish loading before testing its cache');
        const background = extension._background;
        const foreground = extension._foreground;
        const samples = JSON.stringify(extension._wallpaperSamples);
        client.unminimize();
        client.maximize();
        client.activate(global.get_current_time());
        await delay(700);
        if (JSON.stringify(extension._wallpaperSamples) !== samples)
            throw new Error('Sampling a maximized window must retain the wallpaper analysis cache');
        client.unmaximize();
        await delay(30);
        if (extension._background !== background || extension._foreground !== foreground)
            throw new Error('Restore must reuse the tinted wallpaper immediately, before recapture');
        checks.push('Tint analysis survives maximized-window sampling', 'Restore reuses the tinted wallpaper without a full-color flash');
        await delay(700);
        client.minimize();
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
