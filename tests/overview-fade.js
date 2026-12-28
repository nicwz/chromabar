import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {panelStyle} from '../policy.js';

// Run in a disposable GNOME session; measure the real Overview signal path.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const animations = settings.get_boolean('enable-animations');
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
    const opacity = () => extension._backgroundActor.visible ? extension._backgroundActor.opacity : 0;
    const checks = [];
    const failures = [];
    try {
        settings.set_boolean('enable-animations', true);
        for (const [kind, maximized] of [['Solid', true], ['Wallpaper gradient', false]]) {
            extension._applyStyle(panelStyle({r: 160, g: 35, b: 35}, maximized));
            await delay(400);
            for (const [name, action, expected] of [
                ['Entering Overview', () => Main.overview.show(), 0],
                ['Leaving Overview', () => Main.overview.hide(), 255],
            ]) {
                const before = opacity();
                action();
                await delay(100);
                const middle = opacity();
                await delay(600);
                const after = opacity();
                if (!extension._backgroundActor.mapped || middle <= 0 || middle >= 255 ||
                    before === after || after !== expected)
                    failures.push(`${kind} ${name}: expected intermediate opacity, got ${before}, ${middle}, ${after}`);
                checks.push(`${kind} ${name} fades`);
            }
        }
        if (failures.length) throw new Error(failures.join('; '));

        Main.overview.show();
        await delay(70);
        Main.overview.hide();
        await delay(800);
        if (opacity() !== 255 || extension._foreground !== extension._savedForeground)
            throw new Error('Quickly closing Overview must restore the background and contrast');
        Main.overview.show();
        await delay(700);
        Main.overview.hide();
        await delay(70);
        Main.overview.show();
        await delay(800);
        if (opacity() !== 0 || extension._foreground !== null)
            throw new Error('Quickly reopening Overview must leave the background transparent');
        Main.overview.hide();
        await delay(700);
        checks.push('Quick Overview reversals settle correctly');

        settings.set_boolean('enable-animations', false);
        await delay(100);
        for (const [action, expected] of [[() => Main.overview.show(), 0], [() => Main.overview.hide(), 255]]) {
            action();
            await delay(100);
            if (opacity() !== expected || extension._backgroundActor.get_transition('opacity'))
                throw new Error('Reduced motion must apply the final Overview opacity immediately');
        }
        checks.push('Reduced motion skips Overview fades');
        return checks;
    } finally {
        Main.overview.hide();
        settings.set_boolean('enable-animations', animations);
        extension._queueUpdate = queue;
        queue.call(extension);
    }
}
