import GLib from 'gi://GLib';
import St from 'gi://St';
import {panelStyle} from '../policy.js';

// Run in a disposable GNOME session; repeat at the desired monitor scales.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const delay = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    Main.overview.hide();
    await delay(700);
    const queue = extension._queueUpdate;
    extension._queueUpdate = () => {};
    if (extension._updateTimeout) GLib.source_remove(extension._updateTimeout);
    extension._updateTimeout = 0;
    try {
        extension._applyStyle(panelStyle({r: 20, g: 40, b: 60}));
        await delay(400);
        const height = Main.panel.height;
        const workspace = global.workspace_manager.get_active_workspace();
        const workArea = () => workspace.get_work_area_for_monitor(Main.layoutManager.primaryIndex);
        const top = workArea().y;
        for (const solid of [true, false, true]) {
            extension._applyStyle(panelStyle({r: 20, g: 40, b: 60}, solid));
            for (const wait of [30, 300]) {
                await delay(wait);
                if (Main.panel.height !== height || workArea().y !== top)
                    throw new Error(`Separator changed panel height/work area: ${height} -> ${Main.panel.height}`);
            }
            if (Main.panel.get_theme_node().get_border_width(St.Side.BOTTOM) !== 0)
                throw new Error('Separator must not add a layout border');
        }
        Main.overview.show();
        await delay(700);
        if (Main.panel.height !== height) throw new Error('Overview must keep the same panel height');
        return [`Panel remains ${height}px through solid/gradient/Overview`, 'Work area stays fixed'];
    } finally {
        Main.overview.hide();
        extension._queueUpdate = queue;
        queue.call(extension);
    }
}
