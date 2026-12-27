import {chooseColor, panelStyle, topmostMaximized} from '../policy.js';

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
print('Window selection, fixed desktop gradient and maximized solid panel passed');
