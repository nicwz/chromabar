import GLib from 'gi://GLib';

// Run in a disposable GNOME session with tests/windows.js open.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const windows = global.get_window_actors().map(actor => actor.meta_window);
    const dark = windows.find(window => window.get_title() === 'Chromabar dark');
    const light = windows.find(window => window.get_title() === 'Chromabar light');
    if (!dark || !light) throw new Error('Open tests/windows.js in the disposable shell first');
    const delay = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    Main.overview.hide();
    light.minimize();
    dark.unmaximize();
    dark.move_to_monitor(Main.layoutManager.primaryIndex);
    dark.activate(global.get_current_time());
    const monitor = Main.layoutManager.primaryMonitor;
    const x = monitor.x + 50;
    const top = monitor.y + Main.panel.height;
    dark.move_resize_frame(true, x, top + 200, monitor.width - 100, 300);
    await delay(700);
    const wallpaper = JSON.stringify(extension._color);
    const focus = global.display.focus_window;
    const style = extension._currentStyle();
    const expected = JSON.stringify({r: 20, g: 40, b: 60});
    if (wallpaper === expected) throw new Error('Wallpaper must differ from the test window');
    const check = (color, message) => {
        if (JSON.stringify(extension._color) !== color || global.display.focus_window !== focus ||
            extension._currentStyle() !== style)
            throw new Error(`${message}: sampled ${JSON.stringify(extension._color)}`);
    };
    dark.move_frame(true, x, top);
    await delay(400);
    check(expected, 'Moving a floating window to the panel must refresh without a state or focus change');
    dark.move_frame(true, x, top + 200);
    await delay(400);
    check(wallpaper, 'Moving away must restore wallpaper sampling');
    dark.move_resize_frame(true, x, top, 100, 300);
    await delay(400);
    check(wallpaper, 'A narrow window must leave both sample points uncovered');
    dark.move_resize_frame(true, x, top, monitor.width - 100, 300);
    await delay(400);
    check(expected, 'Resizing over the sample points must refresh automatically');
    dark.move_resize_frame(true, x, top, 100, 300);
    await delay(400);
    check(wallpaper, 'Resizing away must restore wallpaper sampling');
    const sample = extension._sampleColor;
    let captures = 0;
    extension._sampleColor = function (...args) {
        captures++;
        return sample.apply(this, args);
    };
    try {
        await delay(500);
        if (captures) throw new Error('An idle panel must not continuously sample the screen');
    } finally {
        extension._sampleColor = sample;
        light.unminimize();
    }
    return ['Move to panel', 'Move away', 'Resize over sample points', 'Resize away', 'No idle sampling'];
}
