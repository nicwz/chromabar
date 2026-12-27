import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import {panelStyle} from '../policy.js';

// Run in a disposable GNOME session with animations enabled.
export async function run(Main) {
    const extension = Main.extensionManager.lookup('chromabar@pakovm-git').stateObj;
    const delay = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    const descendants = actor => [actor, ...actor.get_children().flatMap(descendants)];
    const label = descendants(Main.panel.statusArea.dateMenu).find(actor => actor instanceof St.Label);
    const text = label.clutter_text;
    const color = () => {
        const foreground = text.get_attributes().get_iterator().get(Pango.AttrType.FOREGROUND);
        if (!foreground) return text.get_color().to_string();
        const {red, green, blue} = foreground.as_color().color;
        const expected = label.get_theme_node().get_foreground_color();
        if (red !== expected.red * 255 || green !== expected.green * 255 || blue !== expected.blue * 255)
            throw new Error('Text foreground attributes must match the current theme');
        return expected.to_string();
    };
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const animations = settings.get_boolean('enable-animations');
    const dark = panelStyle({r: 20, g: 40, b: 60});
    const light = panelStyle({r: 220, g: 230, b: 240});
    const checks = [];
    Main.overview.hide();
    await delay(700);
    const queue = extension._queueUpdate;
    extension._queueUpdate = () => {};
    if (extension._updateTimeout) GLib.source_remove(extension._updateTimeout);
    extension._updateTimeout = 0;
    try {
        extension._applyStyle(dark);
        await delay(400);
        for (const [name, style] of [['Light to dark text', light], ['Dark to light text', dark]]) {
            const before = color();
            extension._applyStyle(style);
            const immediate = color();
            await delay(100);
            const middle = color();
            if (text.get_attributes().get_iterator().get(Pango.AttrType.FOREGROUND))
                throw new Error('Pango must not override the interpolated color');
            await delay(300);
            const after = color();
            if (immediate !== before || middle === before || middle === after || before === after)
                throw new Error(`${name}: expected interpolation, got ${before}, ${immediate}, ${middle}, ${after}`);
            checks.push(name);
        }
        extension._applyStyle(light);
        await delay(100);
        const interrupted = color();
        extension._applyStyle(dark);
        if (color() !== interrupted) throw new Error('Retargeting must continue from the visible color');
        await delay(400);
        checks.push('Interrupted fade stays continuous');

        const dot = descendants(Main.panel.statusArea.activities)
            .find(actor => actor.has_style_class_name?.('workspace-dot') && actor.mapped);
        if (!dot) throw new Error('Expected a visible workspace indicator dot');
        const sampleDot = async () => {
            const [x, y] = dot.get_transformed_position();
            const [width, height] = dot.get_transformed_size();
            return JSON.stringify(await extension._sampleColor(Math.floor(x + width / 2), Math.floor(y + height / 2)));
        };
        const beforeDot = await sampleDot();
        extension._applyStyle(dark.replaceAll('rgba(255, 255, 255, 0.9)', 'rgba(0, 0, 0, 0.9)'));
        await delay(100);
        const middleDot = await sampleDot();
        await delay(300);
        const afterDot = await sampleDot();
        if (beforeDot === afterDot || middleDot === beforeDot || middleDot === afterDot)
            throw new Error(`Workspace dots must render an intermediate color: ${beforeDot}, ${middleDot}, ${afterDot}`);
        checks.push('Workspace indicator renders an intermediate color');

        extension._applyStyle(light);
        await delay(70);
        Main.overview.show();
        await delay(400);
        if (text.get_transition('color') || color() !== label.get_theme_node().get_foreground_color().to_string())
            throw new Error('Overview must use its theme foreground without an old text animation');
        Main.overview.hide();
        await delay(700);
        checks.push('Overview cancels text fade and restores theme color');

        settings.set_boolean('enable-animations', false);
        await delay(100);
        extension._applyStyle(dark);
        extension._applyStyle(light);
        if (text.get_transition('color') || color() !== label.get_theme_node().get_foreground_color().to_string())
            throw new Error('Reduced motion must apply the final foreground immediately');
        checks.push('Reduced motion skips interpolation');
        settings.set_boolean('enable-animations', true);
        await delay(100);
        extension._applyStyle(dark);
        await delay(70);
        extension.disable();
        label.ensure_style();
        if (text.get_transition('color') || color() !== label.get_theme_node().get_foreground_color().to_string())
            throw new Error('Disabling must cancel text fades and restore the theme foreground');
        checks.push('Disable cancels text fade and restores theme color');
        return checks;
    } finally {
        settings.set_boolean('enable-animations', animations);
        if (!extension._enabled) extension.enable();
        extension._queueUpdate = queue;
        queue.call(extension);
    }
}
