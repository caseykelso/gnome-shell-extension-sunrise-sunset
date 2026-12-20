/* sunrise-sunset@mutex.io - Sun position calculator
 *
 * Computes sunrise, sunset, and twilight times (civil, nautical, astronomical)
 * using the NOAA solar equations. All times are returned in local time.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

const SUN_EVENT_ANGLES = {
    sunrise_sunset: -0.833,  // sun 0.833° below horizon (upper limb)
    civil: -6.0,             // sun 6° below horizon
    nautical: -12.0,       // sun 12° below horizon
    astronomical: -18.0,   // sun 18° below horizon
};

const CITIES = {
    'new_york': { name: 'New York', tz: 'America/New_York', lat: 40.7128, lon: -74.006 },
    'chicago': { name: 'Chicago', tz: 'America/Chicago', lat: 41.8781, lon: -87.6298 },
    'denver': { name: 'Denver', tz: 'America/Denver', lat: 39.7392, lon: -104.9903 },
    'los_angeles': { name: 'Los Angeles', tz: 'America/Los_Angeles', lat: 34.0522, lon: -118.2437 },
    'phoenix': { name: 'Phoenix', tz: 'America/Phoenix', lat: 33.4484, lon: -112.074 },
    'anchorage': { name: 'Anchorage', tz: 'America/Anchorage', lat: 61.2181, lon: -149.9003 },
    'honolulu': { name: 'Honolulu', tz: 'Pacific/Honolulu', lat: 21.3069, lon: -157.8583 },
    'london': { name: 'London', tz: 'Europe/London', lat: 51.5074, lon: -0.1278 },
    'paris': { name: 'Paris', tz: 'Europe/Paris', lat: 48.8566, lon: 2.3522 },
    'berlin': { name: 'Berlin', tz: 'Europe/Berlin', lat: 52.52, lon: 13.405 },
    'madrid': { name: 'Madrid', tz: 'Europe/Madrid', lat: 40.4168, lon: -3.7038 },
    'rome': { name: 'Rome', tz: 'Europe/Rome', lat: 41.9028, lon: 12.4964 },
    'amsterdam': { name: 'Amsterdam', tz: 'Europe/Amsterdam', lat: 52.3676, lon: 4.9041 },
    'zurich': { name: 'Zurich', tz: 'Europe/Zurich', lat: 47.3769, lon: 8.5417 },
    'stockholm': { name: 'Stockholm', tz: 'Europe/Stockholm', lat: 59.3293, lon: 18.0686 },
    'helsinki': { name: 'Helsinki', tz: 'Europe/Helsinki', lat: 60.1699, lon: 24.9384 },
    'moscow': { name: 'Moscow', tz: 'Europe/Moscow', lat: 55.7558, lon: 37.6173 },
    'tokyo': { name: 'Tokyo', tz: 'Asia/Tokyo', lat: 35.6762, lon: 139.6503 },
    'shanghai': { name: 'Shanghai', tz: 'Asia/Shanghai', lat: 31.2304, lon: 121.4737 },
    'delhi': { name: 'Delhi', tz: 'Asia/Kolkata', lat: 28.6139, lon: 77.209 },
    'dubai': { name: 'Dubai', tz: 'Asia/Dubai', lat: 25.2048, lon: 55.2708 },
    'singapore': { name: 'Singapore', tz: 'Asia/Singapore', lat: 1.3521, lon: 103.8198 },
    'seoul': { name: 'Seoul', tz: 'Asia/Seoul', lat: 37.5665, lon: 126.978 },
    'sydney': { name: 'Sydney', tz: 'Australia/Sydney', lat: -33.8688, lon: 151.2093 },
    'melbourne': { name: 'Melbourne', tz: 'Australia/Melbourne', lat: -37.8136, lon: 144.9631 },
    'perth': { name: 'Perth', tz: 'Australia/Perth', lat: -31.9505, lon: 115.8605 },
    'auckland': { name: 'Auckland', tz: 'Pacific/Auckland', lat: -36.8485, lon: 174.7633 },
    'cairo': { name: 'Cairo', tz: 'Africa/Cairo', lat: 30.0444, lon: 31.2357 },
    'cape_town': { name: 'Cape Town', tz: 'Africa/Johannesburg', lat: -33.9249, lon: 18.4241 },
    'sao_paulo': { name: 'Sao Paulo', tz: 'America/Sao_Paulo', lat: -23.5505, lon: -46.6333 },
    'buenos_aires': { name: 'Buenos Aires', tz: 'America/Buenos_Aires', lat: -34.6037, lon: -58.3816 },
    'toronto': { name: 'Toronto', tz: 'America/Toronto', lat: 43.6532, lon: -79.3832 },
    'vancouver': { name: 'Vancouver', tz: 'America/Vancouver', lat: 49.2827, lon: -123.1207 },
    'seattle': { name: 'Seattle', tz: 'America/Los_Angeles', lat: 47.6062, lon: -122.3321 },
    'san_francisco': { name: 'San Francisco', tz: 'America/Los_Angeles', lat: 37.7749, lon: -122.4194 },
};

const PRESET_IDS = [
    'vancouver',
    'seattle',
    'los_angeles',
    'san_francisco',
    'new_york',
    'toronto',
    'london',
    'tokyo',
];

export const LOCATION_PRESETS = PRESET_IDS.map((id) => ({
    id,
    name: CITIES[id].name,
}));

export function isPresetId(id) {
    return LOCATION_PRESETS.some((preset) => preset.id === id);
}

function _julianDay(year, month, day) {
    if (month <= 2) {
        year -= 1;
        month += 12;
    }
    const A = Math.floor(year / 100);
    const B = 2 - A + Math.floor(A / 4);
    return (
        Math.floor(365.25 * (year + 4716)) +
        Math.floor(30.6001 * (month + 1)) +
        day +
        B -
        1524.5
    );
}

function _solarNoonJD(julianCentury) {
    return (
        0.0053 * Math.sin(julianCentury * 2 * Math.PI) -
        0.0069 * Math.sin(julianCentury * 4 * Math.PI)
    );
}

function _solarDeclination(julianCentury) {
    const epsilon = _obliquityCorrection(julianCentury);
    const lambda = _sunApparentLong(julianCentury);
    return Math.asin(Math.sin(epsilon) * Math.sin(lambda));
}

function _obliquityCorrection(julianCentury) {
    return (
        (23.439291 - 0.0130042 * julianCentury) * DEG2RAD +
        0.00256 * Math.cos((125.04 - 1934.136 * julianCentury) * DEG2RAD)
    );
}

function _sunApparentLong(julianCentury) {
    const trueLong = _sunTrueLong(julianCentury);
    const omega = (125.04 - 1934.136 * julianCentury) * DEG2RAD;
    return trueLong - 0.00569 * DEG2RAD - 0.00478 * Math.sin(omega) * DEG2RAD;
}

function _sunTrueLong(julianCentury) {
    const geometricMean = _sunGeometricMeanLong(julianCentury);
    const center = _equationOfCenter(julianCentury);
    return geometricMean + center;
}

function _sunGeometricMeanLong(julianCentury) {
    return (
        (280.46646 + julianCentury * (36000.76983 + julianCentury * 0.0003032)) %
        360
    ) * DEG2RAD;
}

function _equationOfCenter(julianCentury) {
    return (
        (1.9146 - 0.004817 * julianCentury - 0.000014 * julianCentury * julianCentury) *
            Math.sin(julianCentury * 35999.05029 * DEG2RAD) +
        (0.019993 - 0.000101 * julianCentury) *
            Math.sin(julianCentury * 71998.1 * DEG2RAD * 2) +
        0.00029 * Math.sin(julianCentury * 35999.05029 * DEG2RAD * 3)
    ) * DEG2RAD;
}

function _equationOfTime(julianCentury) {
    const epsilon = _obliquityCorrection(julianCentury);
    const geomMeanLong = _sunGeometricMeanLong(julianCentury);
    const ecc = _earthOrbitEccentricity(julianCentury);
    const geomMeanAnomaly =
        ((357.52911 + julianCentury * 35999.05029) % 360) * DEG2RAD;

    const y = Math.tan(epsilon / 2) * Math.tan(epsilon / 2);
    return (
        (y * Math.sin(2 * geomMeanLong) -
            2 * ecc * Math.sin(geomMeanAnomaly) +
            4 * ecc * y * Math.sin(geomMeanAnomaly) * Math.cos(2 * geomMeanLong) -
            0.5 * y * y * Math.sin(4 * geomMeanLong) -
            1.25 * ecc * ecc * Math.sin(2 * geomMeanAnomaly)) *
        RAD2DEG *
        4
    );
}

function _earthOrbitEccentricity(julianCentury) {
    return 0.016708634 - julianCentury * (0.000042037 + 0.0000001267 * julianCentury);
}

function _hourAngle(latitude, declinationRad, zenith) {
    const latRad = latitude * DEG2RAD;
    const cosHA =
        (Math.cos(zenith * DEG2RAD) - Math.sin(latRad) * Math.sin(declinationRad)) /
        (Math.cos(latRad) * Math.cos(declinationRad));

    if (cosHA > 1.0 || cosHA < -1.0) return null;

    return Math.acos(cosHA);
}

function _getTimezoneContext(date, timezoneId) {
    let tz = GLib.TimeZone.new_local();
    if (timezoneId) {
        try {
            tz = GLib.TimeZone.new(timezoneId);
        } catch (e) {
            tz = GLib.TimeZone.new_local();
        }
    }

    const unixSeconds = Math.floor(date.getTime() / 1000);
    const localDT = GLib.DateTime.new_from_unix_utc(unixSeconds).to_timezone(tz);

    return {
        year: localDT.get_year(),
        month: localDT.get_month(),
        day: localDT.get_day_of_month(),
        offsetMinutes: localDT.get_utc_offset() / 60000000,
    };
}

function _computeSunEventTime(latitude, longitude, zenith, isSunrise, tzContext) {
    const { year, month, day, offsetMinutes } = tzContext;

    const JD = _julianDay(year, month, day);
    const jc = (JD - 2451545.0) / 36525.0;

    const eqTime = _equationOfTime(jc);
    const declination = _solarDeclination(jc);

    const HA = _hourAngle(latitude, declination, zenith);
    if (HA === null) return null;

    const HAdeg = HA * RAD2DEG;
    // NOAA convention: sunrise is before noon (-), sunset is after noon (+)
    const sign = isSunrise ? -1 : 1;

    // Calculate UTC time of the event in minutes
    // NOAA formula: 720 - 4*longitude - eqTime ± HA*4
    let utcMinutes = 720 - 4 * longitude - eqTime + sign * HAdeg * 4;
    utcMinutes = utcMinutes % 1440;
    if (utcMinutes < 0) utcMinutes += 1440;

    // Convert UTC to the display timezone's local time
    let localMinutes = (utcMinutes + offsetMinutes) % 1440;
    if (localMinutes < 0) localMinutes += 1440;

    return localMinutes;
}

function _minutesToTimeStr(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function computeAllSunTimes(latitude, longitude, date = null, timezoneId = null) {
    if (!date) {
        date = new Date();
    }

    const tzContext = _getTimezoneContext(date, timezoneId);
    const results = {};

    for (const [key, angle] of Object.entries(SUN_EVENT_ANGLES)) {
        // angle is negative (sun below horizon), so zenith = 90 - angle = 90 + |angle|
        const zenith = 90 - angle;

        if (key === 'sunrise_sunset') {
            const sunriseMin = _computeSunEventTime(
                latitude,
                longitude,
                zenith,
                true,
                tzContext
            );
            const sunsetMin = _computeSunEventTime(
                latitude,
                longitude,
                zenith,
                false,
                tzContext
            );
            results.sunrise = sunriseMin !== null ? _minutesToTimeStr(sunriseMin) : null;
            results.sunset = sunsetMin !== null ? _minutesToTimeStr(sunsetMin) : null;
        } else {
            const riseMin = _computeSunEventTime(
                latitude,
                longitude,
                zenith,
                true,
                tzContext
            );
            const setMin = _computeSunEventTime(
                latitude,
                longitude,
                zenith,
                false,
                tzContext
            );
            results[`${key}_sunrise`] = riseMin !== null ? _minutesToTimeStr(riseMin) : null;
            results[`${key}_sunset`] = setMin !== null ? _minutesToTimeStr(setMin) : null;
        }
    }

    return results;
}

export function getLocationById(id) {
    if (!Object.prototype.hasOwnProperty.call(CITIES, id)) return null;
    const city = CITIES[id];
    return { lat: city.lat, lon: city.lon, name: city.name };
}

export function getGeolocationFromTimezone() {
    const tz = GLib.TimeZone.new_local().get_identifier();

    for (const city of Object.values(CITIES)) {
        if (tz.endsWith(city.tz) || tz === city.tz) {
            return { lat: city.lat, lon: city.lon, name: city.name };
        }
    }

    return { lat: 40.7128, lon: -74.006, name: 'New York (default)' };
}
