import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';
const app = new Gtk.Application({application_id: 'org.chromabar.RuntimeTest'});
app.connect('activate', () => {
    const provider = new Gtk.CssProvider();
    provider.load_from_string('window.dark { background: rgb(20,40,60); } window.light { background: rgb(220,230,240); }');
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    for (const [title, color] of [['Chromabar dark', 'dark'], ['Chromabar light', 'light']]) {
        const window = new Gtk.ApplicationWindow({application: app, title, default_width: 500, default_height: 400, decorated: false});
        window.add_css_class(color);
        window.present();
    }
});
app.run([]);
