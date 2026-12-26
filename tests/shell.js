// Run in a disposable GNOME Shell with tests/windows.js open and animations off.
import GLib from 'gi://GLib';

export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const windows = global.get_window_actors().map(actor => actor.meta_window);
    const dark = windows.find(window => window.get_title() === 'Chromabar dark');
    const light = windows.find(window => window.get_title() === 'Chromabar light');
    if (!dark || !light) throw new Error('Open tests/windows.js in the disposable shell first');
    const checks = [];
    const wait = (predicate, label) => new Promise((resolve, reject) => {
        const start = GLib.get_monotonic_time();
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 10, () => {
            const elapsed = (GLib.get_monotonic_time() - start) / 1000;
            if (predicate()) {
                checks.push({check: label, milliseconds: Math.round(elapsed)});
                resolve();
                return GLib.SOURCE_REMOVE;
            }
            if (elapsed > 2000) {
                reject(new Error(`${label}: ${extension._stylesheetText}`));
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        });
    });
    const css = text => extension._stylesheetText?.includes(text);
    const originalWorkspace = dark.get_workspace();
    const style = extension._settings.get_string('desktop-style');
    Main.overview.hide();
    await wait(() => !Main.overview.visible, 'Leave Overview');
    try {
        light.unmaximize();
        dark.unmaximize();
        await wait(() => css('background-gradient-direction: vertical'), 'Initial desktop style');
        dark.maximize();
        await wait(() => css('background-color: rgb(20, 40, 60)'), 'Maximize dark window');
        if (checks.at(-1).milliseconds >= 250) throw new Error('Maximization update took too long');
        light.activate(global.get_current_time());
        await wait(() => !extension._later && css('background-color: rgb(20, 40, 60)'),
            'Floating window does not change maximized detection');
        light.maximize();
        await wait(() => css('background-color: rgb(220, 230, 240)'), 'Topmost maximized window wins');
        light.minimize();
        await wait(() => css('background-color: rgb(20, 40, 60)'), 'Minimized window is ignored');
        dark.move_to_monitor(1);
        await wait(() => css('background-gradient-direction: vertical'), 'Other monitor does not affect panel');
        dark.move_to_monitor(0);
        await wait(() => css('background-color: rgb(20, 40, 60)'), 'Return maximized window to panel monitor');
        const workspace = global.workspace_manager.append_new_workspace(false, global.get_current_time());
        workspace.activate(global.get_current_time());
        await wait(() => css('background-gradient-direction: vertical'), 'Empty workspace uses wallpaper');
        originalWorkspace.activate(global.get_current_time());
        await wait(() => css('background-color: rgb(20, 40, 60)'), 'Return to maximized workspace');
        dark.unmaximize();
        await wait(() => css('background-gradient-direction: vertical'), 'Unmaximize restores gradient');
        extension._settings.set_string('desktop-style', 'transparent');
        await wait(() => css('background-color: transparent') && css('background-gradient-direction: none'),
            'Transparent desktop style');
        extension._settings.set_string('desktop-style', 'solid');
        await wait(() => css('background-color: rgb(') && css('background-gradient-direction: none'),
            'Solid wallpaper style');
        return checks;
    } finally {
        extension._settings.set_string('desktop-style', style);
        originalWorkspace.activate(global.get_current_time());
        light.unminimize();
    }
}
