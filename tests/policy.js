import {chooseColor, panelStyle, topmostMaximized, wallpaperTint} from '../policy.js';

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

const workspace = {};
function window(overrides = {}) {
    return {
        maximized_horizontally: true,
        maximized_vertically: true,
        minimized: false,
        fullscreen: false,
        located_on_workspace: candidate => candidate === workspace,
        get_monitor: () => 0,
        ...overrides,
    };
}

const maximized = window();
const floating = window({maximized_horizontally: false, maximized_vertically: false});
assert(topmostMaximized([maximized, floating], workspace, 0) === maximized,
    'A floating window must not override a maximized window');
for (const ignored of [
    window({maximized_horizontally: false}),
    window({maximized_vertically: false}),
    window({minimized: true}),
    window({fullscreen: true}),
    window({get_monitor: () => 1}),
    window({located_on_workspace: () => false}),
]) {
    assert(topmostMaximized([maximized, ignored], workspace, 0) === maximized,
        'Tiled, minimized, fullscreen, other-monitor and other-workspace windows must not count');
}
const top = window();
assert(topmostMaximized([maximized, top], workspace, 0) === top, 'Topmost maximized window wins');
assert(topmostMaximized([floating], workspace, 0) === null, 'Floating windows use desktop style');
assert(topmostMaximized([], workspace, 0) === null, 'Empty desktops use desktop style');

const dark = {r: 20, g: 40, b: 60};
const light = {r: 220, g: 230, b: 240};
assert(chooseColor(dark, {r: 155, g: 155, b: 155}) === dark, 'Keep upstream sample selection');
assert(chooseColor({r: 155, g: 155, b: 155}, light) === light, 'Either sample can win');
assert(panelStyle(dark, true).includes('background-color: rgb(20, 40, 60)'), 'Maximized window color stays unadjusted');
assert(panelStyle(dark).includes('rgba(255, 255, 255, 0.9)'), 'Dark windows get light text');
assert(panelStyle(light).includes('rgba(0, 0, 0, 0.9)'), 'Light windows get dark text');
const darkGradient = panelStyle(dark);
assert(darkGradient === panelStyle(dark, false), 'Desktop always uses the gradient');
assert(darkGradient.includes('background-gradient-direction: vertical'), 'Desktop gradient is mandatory');
assert(darkGradient.includes('background-gradient-start: rgb(19, 38, 57)'), 'Light text darkens wallpaper by 5%');
assert(panelStyle(light).includes('background-gradient-start: rgb(222, 231, 241)'),
    'Dark text lightens wallpaper by 5%');
assert(darkGradient.includes('background-gradient-end: rgba(19, 38, 57, 0)'), 'Gradient ends transparent');
assert(panelStyle(dark, true).includes('background-gradient-direction: none'), 'Maximized windows use a solid panel');
assert(panelStyle(dark, true).includes('background-gradient-start: rgb(20, 40, 60)'), 'Solid gradient start keeps GNOME rendering opaque');
assert(darkGradient.includes('#panel:overview'), 'Overview styling is preserved');
assert(darkGradient.includes('transition-duration: 260ms'), 'Gentle background fade lasts 260 ms');
assert(panelStyle(dark, true).includes('box-shadow: inset 0 -0.5px 0 0 rgb(32, 51, 70)'),
    'Dark solid panels get a thin 5% lighter inset separator');
assert(panelStyle(light, true).includes('box-shadow: inset 0 -0.5px 0 0 rgb(209, 219, 228)'),
    'Light solid panels get a thin 5% darker inset separator');
for (const maximized of [false, true])
    assert(panelStyle(dark, maximized).split('}')[0].includes('border: none'),
        'Separators must not add border width to panel layout');
assert(darkGradient.split('}')[0].includes('box-shadow: none'), 'Desktop gradient has no separator');
assert(panelStyle(dark, true).split('#panel:overview')[1].includes('box-shadow: none'),
    'Overview hides the separator');

const repeat = color => Array(48).fill(color);
assert(wallpaperTint([]) === null, 'Missing strip samples keep the existing full-color treatment');
for (const color of [dark, light, {r: 255, g: 0, b: 0}]) {
    assert(wallpaperTint(repeat(color)) === null, 'A uniform wallpaper is calm regardless of saturation');
    assert(panelStyle(color, false, repeat(color)) === panelStyle(color), 'Calm wallpaper styling stays unchanged');
}
const subtleGradient = Array.from({length: 48}, (_, i) => ({r: 40 + i, g: 70 + i, b: 110 + i}));
assert(wallpaperTint(subtleGradient) === null, 'Subtle gradients keep full color');
assert(wallpaperTint([...repeat(dark).slice(1), light]) === null, 'A tiny bright detail must not trigger the fallback');
const borderline = Array.from({length: 48}, (_, i) => i < 24
    ? {r: 40, g: 40, b: 40} : {r: 130, g: 130, b: 130});
assert(wallpaperTint(borderline) === null, 'Moderate variation conservatively keeps full color');

const busyDark = Array.from({length: 48}, (_, i) => i < 24
    ? {r: 180, g: 20, b: 20} : {r: 20, g: 20, b: 180});
assert(JSON.stringify(wallpaperTint(busyDark)) === JSON.stringify({r: 20, g: 4, b: 20}),
    'Busy dark strips use exactly 20% of the whole-strip average over black');
const busyLight = Array.from({length: 48}, (_, i) => [
    {r: 255, g: 255, b: 255}, {r: 0, g: 255, b: 255}, {r: 255, g: 255, b: 0},
][i % 3]);
assert(JSON.stringify(wallpaperTint(busyLight)) === JSON.stringify({r: 226, g: 243, b: 226}),
    'Busy light strips use exactly 20% of the whole-strip average over #f0f0f0');
const blackAndWhite = Array.from({length: 48}, (_, i) => ({r: i % 2 * 255, g: i % 2 * 255, b: i % 2 * 255}));
assert(wallpaperTint(blackAndWhite) !== null, 'Large brightness differences count without hue differences');
const neutral = panelStyle(light, false, busyDark);
assert(neutral.includes('background-gradient-start: rgb(20, 4, 20)'), 'Fallback replaces the old 5% adjustment');
assert(neutral.includes('background-gradient-end: rgba(20, 4, 20, 0)'), 'Fallback preserves the fade to transparency');
assert(neutral.includes('rgba(255, 255, 255, 0.9)'), 'Fallback text follows the base rather than the old selected point');
assert(panelStyle(dark, false, busyLight).includes('rgba(0, 0, 0, 0.9)'), 'Light fallback uses dark text');
assert(panelStyle(dark, true, busyLight) === panelStyle(dark, true), 'Wallpaper variation cannot change a maximized panel');
assert(neutral.includes('transition-duration: 260ms'), 'Fallback keeps existing transition timing');
print('Window selection, adaptive wallpaper fade and maximized solid panel passed');
