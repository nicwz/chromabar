import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

export async function sampleScreenColor(x, y) {
    const [content, scale] = await new Shell.Screenshot().screenshot_stage_to_content();
    const stream = Gio.MemoryOutputStream.new_resizable();
    try {
        const pixbuf = await Shell.Screenshot.composite_to_stream(content.get_texture(),
            Math.floor(x * scale), Math.floor(y * scale), 1, 1, 1, null, 0, 0, 1, stream);
        const pixels = pixbuf.get_pixels();
        return {r: pixels[0], g: pixels[1], b: pixels[2]};
    } finally {
        stream.close(null);
    }
}
