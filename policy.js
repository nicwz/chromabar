export function topmostMaximized(windows, workspace, monitor) {
    return [...windows].reverse().find(window =>
        window.maximized_horizontally && window.maximized_vertically &&
        !window.minimized && !window.fullscreen &&
        window.located_on_workspace(workspace) && window.get_monitor() === monitor) ?? null;
}

export function chooseColor(first, second) {
    const distance = c => Math.abs(c.r - 155) + Math.abs(c.g - 155) + Math.abs(c.b - 155);
    return distance(first) > distance(second) ? first : second;
}

function isLight(color) {
    return 0.299 * color.r + 0.587 * color.g + 0.114 * color.b > 128;
}

export function wallpaperTint(samples) {
    if (!samples.length) return null;
    const average = Object.fromEntries(['r', 'g', 'b'].map(key =>
        [key, samples.reduce((sum, color) => sum + color[key], 0) / samples.length]));
    // shortcut: conservative RGB spread, recalibrate with more wallpaper examples before release.
    const varied = samples.filter(color => ['r', 'g', 'b'].reduce((sum, key) =>
        sum + (color[key] - average[key]) ** 2, 0) > 90 ** 2).length;
    if (varied < samples.length / 3) return null;
    const base = isLight(average) ? 240 : 0;
    return Object.fromEntries(Object.entries(average).map(([key, value]) =>
        [key, Math.round(base * 0.8 + value * 0.2)]));
}

export function panelStyle(color, maximized = false, wallpaperSamples = []) {
    const tinted = maximized ? null : wallpaperTint(wallpaperSamples);
    const source = tinted ?? color;
    const darkText = isLight(source);
    const fg = darkText ? 'rgba(0, 0, 0, 0.9)' : 'rgba(255, 255, 255, 0.9)';
    const separator = `rgb(${[color.r, color.g, color.b].map(value =>
        Math.round(value * 0.95 + (darkText ? 0 : 255) * 0.05)).join(', ')})`;
    const adjusted = maximized || tinted ? source : Object.fromEntries(Object.entries(color).map(([key, value]) =>
        [key, Math.round(value * 0.95 + (darkText ? 255 : 0) * 0.05)]));
    const {r, g, b} = adjusted;
    const bg = `rgb(${r}, ${g}, ${b})`;
    return `
#panel {
    background-color: ${maximized ? bg : 'transparent'};
    background-gradient-direction: ${maximized ? 'none' : 'vertical'};
    background-gradient-start: ${bg};
    background-gradient-end: rgba(${r}, ${g}, ${b}, 0);
    transition-duration: 260ms;
    box-shadow: ${maximized ? `inset 0 -0.5px 0 0 ${separator}` : 'none'};
    border: none;
}
#panel.chromabar-colors * { color: ${fg}; transition-duration: 0ms; }
#panel.chromabar-colors .workspace-dot { background-color: ${fg}; transition-duration: 260ms; }
#panel:overview {
    box-shadow: none;
    background-color: transparent;
    background-gradient-direction: none;
    background-gradient-start: transparent;
    background-gradient-end: transparent;
}
`.trim();
}
