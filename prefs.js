import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class ChromabarPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const styles = ['gradient', 'transparent', 'solid'];
        const page = new Adw.PreferencesPage({title: 'Appearance', icon_name: 'preferences-desktop-wallpaper-symbolic'});
        const group = new Adw.PreferencesGroup({
            title: 'Desktop appearance',
            description: 'Fully maximized windows on this workspace and monitor always set the panel color instantly.',
        });
        const row = new Adw.ComboRow({
            title: 'Desktop style',
            subtitle: 'When no window is fully maximized',
            model: Gtk.StringList.new(['Wallpaper gradient · 5% contrast boost', 'Fully transparent', 'Solid wallpaper color']),
            selected: styles.indexOf(settings.get_string('desktop-style')),
        });
        row.connect('notify::selected', () => settings.set_string('desktop-style', styles[row.selected]));
        const signal = settings.connect('changed::desktop-style', () => {
            row.selected = styles.indexOf(settings.get_string('desktop-style'));
        });
        window.connect('close-request', () => {
            settings.disconnect(signal);
            return false;
        });
        group.add(row);
        page.add(group);
        window.add(page);
    }
}
