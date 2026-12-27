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

export function panelStyle(color, maximized = false) {
    const darkText = 0.299 * color.r + 0.587 * color.g + 0.114 * color.b > 128;
    const fg = darkText ? 'rgba(0, 0, 0, 0.9)' : 'rgba(255, 255, 255, 0.9)';
    const separator = `rgb(${[color.r, color.g, color.b].map(value =>
        Math.round(value * 0.95 + (darkText ? 0 : 255) * 0.05)).join(', ')})`;
    const adjusted = maximized ? color : Object.fromEntries(Object.entries(color).map(([key, value]) =>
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
