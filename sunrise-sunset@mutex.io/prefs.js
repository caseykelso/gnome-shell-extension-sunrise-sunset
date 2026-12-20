/* sunrise-sunset@mutex.io - Extension Preferences
 *
 * Provides a settings UI for choosing a named location for sun calculations
 * independently of the system clock timezone, or entering coordinates manually.
 */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import * as SunCalculator from './utils/sun_calculator.js';

export default class SunriseSunsetPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings(
            'org.gnome.shell.extensions.sunrise-sunset'
        );

        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup({
            title: 'Location Settings',
            description: 'Choose the location used for sunrise and sunset. Times are shown in your system clock timezone.',
        });

        const model = new Gtk.StringList();
        model.append('Automatic (system timezone)');
        for (const preset of SunCalculator.LOCATION_PRESETS) {
            model.append(preset.name);
        }
        model.append('Custom coordinates');
        const customIndex = model.get_n_items() - 1;

        const locationRow = new Adw.ComboRow({
            title: 'Location',
            subtitle: 'Named locations are independent of the system clock timezone',
            model,
        });
        group.add(locationRow);

        const latRow = new Adw.ActionRow({
            title: 'Latitude',
            subtitle: 'Decimal degrees, e.g. 40.7128 for New York',
        });
        const latEntry = new Gtk.Entry({
            text: settings.get_double('latitude').toFixed(4),
            valign: Gtk.Align.CENTER,
            width_chars: 12,
            input_purpose: Gtk.InputPurpose.NUMBER,
        });
        latEntry.connect('changed', () => {
            const val = parseFloat(latEntry.text);
            if (!isNaN(val) && val >= -90 && val <= 90) {
                settings.set_double('latitude', val);
            }
        });
        latRow.add_suffix(latEntry);
        group.add(latRow);

        const lonRow = new Adw.ActionRow({
            title: 'Longitude',
            subtitle: 'Decimal degrees, e.g. -74.0060 for New York',
        });
        const lonEntry = new Gtk.Entry({
            text: settings.get_double('longitude').toFixed(4),
            valign: Gtk.Align.CENTER,
            width_chars: 12,
            input_purpose: Gtk.InputPurpose.NUMBER,
        });
        lonEntry.connect('changed', () => {
            const val = parseFloat(lonEntry.text);
            if (!isNaN(val) && val >= -180 && val <= 180) {
                settings.set_double('longitude', val);
            }
        });
        lonRow.add_suffix(lonEntry);
        group.add(lonRow);

        function indexFromSettings() {
            if (settings.get_boolean('use-manual-location')) return customIndex;
            const id = settings.get_string('location-preset');
            const idx = SunCalculator.LOCATION_PRESETS.findIndex(
                (preset) => preset.id === id
            );
            return idx >= 0 ? idx + 1 : 0;
        }

        function applySelection(index) {
            if (index === customIndex) {
                settings.set_boolean('use-manual-location', true);
                settings.set_string('location-preset', '');
            } else if (index === 0) {
                settings.set_boolean('use-manual-location', false);
                settings.set_string('location-preset', '');
            } else {
                settings.set_boolean('use-manual-location', false);
                settings.set_string(
                    'location-preset',
                    SunCalculator.LOCATION_PRESETS[index - 1].id
                );
            }
        }

        let updating = false;
        function sync() {
            const custom = settings.get_boolean('use-manual-location');
            latRow.sensitive = custom;
            lonRow.sensitive = custom;

            const target = indexFromSettings();
            if (locationRow.selected !== target) {
                updating = true;
                locationRow.selected = target;
                updating = false;
            }
        }

        locationRow.connect('notify::selected', () => {
            if (updating) return;
            applySelection(locationRow.selected);
        });

        settings.connect('changed::use-manual-location', sync);
        settings.connect('changed::location-preset', sync);
        sync();

        page.add(group);
        window.add(page);
    }
}
