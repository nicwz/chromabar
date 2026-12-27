import GLib from 'gi://GLib';
import {chooseColor, panelStyle} from '../policy.js';

// Run in a disposable two-monitor GNOME session with animations enabled.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const windows = global.get_window_actors().map(actor => actor.meta_window);
    const dark = windows.find(window => window.get_title() === 'Chromabar dark');
    const light = windows.find(window => window.get_title() === 'Chromabar light');
    if (!dark || !light) throw new Error('Open tests/windows.js first');
    const delay = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    const checkColor = async (label, style) => {
        const monitor = Main.layoutManager.primaryMonitor;
        const colors = await Promise.all([0.25, 0.75].map(fraction =>
            extension._sampleColor(monitor.x + Math.floor(monitor.width * fraction),
                monitor.y + Main.panel.height + 3)));
        const expected = panelStyle(chooseColor(...colors), style);
        if (extension._stylesheetText !== expected)
            throw new Error(`${label}: panel color stayed stale without a focus change`);
        const node = Main.panel.get_theme_node();
        if (style === 'solid' && node.get_background_color().alpha !== 255)
            throw new Error(`${label}: GNOME renders the solid panel transparent`);
        const [, start, end] = node.get_background_gradient();
        if (style === 'gradient' && (start.alpha !== 255 || end.alpha !== 0))
            throw new Error(`${label}: GNOME must render an opaque-to-transparent gradient`);
        return label;
    };
    const style = extension._settings.get_string('desktop-style');
    const workspace = dark.get_workspace();
    const wasMinimized = light.minimized;
    const checks = [];
    try {
        extension._settings.set_string('desktop-style', 'gradient');
        Main.overview.hide();
        light.minimize();
        dark.unmaximize();
        dark.activate(global.get_current_time());
        await delay(700);
        extension._queueUpdate();
        await delay(150);
        dark.maximize();
        await delay(30);
        if (!extension._stylesheetText?.includes('background-gradient-direction: none'))
            throw new Error('Maximize must make the panel solid immediately');
        await delay(670);
        checks.push(await checkColor('Maximize with animations', 'solid'));
        dark.unmaximize();
        await delay(30);
        if (!extension._stylesheetText?.includes('background-gradient-direction: vertical'))
            throw new Error('Unmaximize must restore the gradient immediately');
        await delay(670);
        checks.push(await checkColor('Unmaximize with animations', 'gradient'));
        dark.maximize();
        await delay(700);
        const empty = global.workspace_manager.append_new_workspace(false, global.get_current_time());
        empty.activate(global.get_current_time());
        await delay(700);
        checks.push(await checkColor('Animated workspace switch', 'gradient'));
        workspace.activate(global.get_current_time());
        await delay(700);
        checks.push(await checkColor('Return to maximized workspace', 'solid'));
        Main.overview.show();
        await delay(700);
        Main.overview.hide();
        await delay(700);
        checks.push(await checkColor('Return from Overview', 'solid'));
        return checks;
    } finally {
        Main.overview.hide();
        workspace.activate(global.get_current_time());
        extension._settings.set_string('desktop-style', style);
        if (!wasMinimized) light.unminimize();
    }
}
