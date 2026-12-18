// Rain guard for a mobile detailing business.
//
// A day is blocked when the forecast's chance of rain reaches RAIN_THRESHOLD_PCT. Only the
// next RAIN_BLOCK_DAYS block: past that the forecast is noise and blocking would cost good
// days. Both sources are keyless. Open-Meteo is primary; the National Weather Service is the
// fallback when it rate-limits or is down (the function runtime's egress IP is shared, so a
// 429 happens). Every read fails open — a weather outage never blocks a booking.

export const RAIN_THRESHOLD_PCT = 50;
export const RAIN_BLOCK_DAYS = 10;

// Service-area center (Metro Atlanta). One forecast covers the whole service area.
const LATITUDE = 34.0754;
const LONGITUDE = -84.2941;
const CACHE_MS = 60 * 60 * 1000;
const USER_AGENT = 'VDS-Mobile-WeatherGuard';

let cached = { at: 0, days: null };

// { 'YYYY-MM-DD': chanceOfRainPercent } for the next RAIN_BLOCK_DAYS days.
async function openMeteo(timezone) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}`
    + `&daily=precipitation_probability_max&forecast_days=${RAIN_BLOCK_DAYS}`
    + `&timezone=${encodeURIComponent(timezone)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const json = await res.json();
  const dates = json?.daily?.time || [];
  const chances = json?.daily?.precipitation_probability_max || [];
  if (!dates.length) throw new Error('Open-Meteo returned no forecast days');
  const days = {};
  dates.forEach((d, i) => { days[d] = chances[i] == null ? 0 : chances[i]; });
  return days;
}

async function nationalWeatherService() {
  const headers = { 'User-Agent': USER_AGENT };
  const pointRes = await fetch(`https://api.weather.gov/points/${LATITUDE},${LONGITUDE}`, {
    headers, signal: AbortSignal.timeout(8000),
  });
  if (!pointRes.ok) throw new Error(`NWS points ${pointRes.status}`);
  const point = await pointRes.json();
  const forecastUrl = point?.properties?.forecast;
  if (!forecastUrl) throw new Error('NWS returned no forecast url');

  const res = await fetch(forecastUrl, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`NWS forecast ${res.status}`);
  const json = await res.json();
  // Day and night are separate periods — the day's chance is the higher of the two.
  const days = {};
  for (const p of json?.properties?.periods || []) {
    const date = (p.startTime || '').slice(0, 10);
    const chance = p.probabilityOfPrecipitation?.value;
    if (!date || chance == null) continue;
    days[date] = Math.max(days[date] || 0, chance);
  }
  if (!Object.keys(days).length) throw new Error('NWS returned no precipitation data');
  return days;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function rainOutlook(timezone = 'America/New_York') {
  if (cached.days && Date.now() - cached.at < CACHE_MS) return cached.days;
  // Open-Meteo carries the full 10-day window, so a throttled read gets one retry before the
  // (shorter) NWS fallback takes over.
  const sources = [
    () => openMeteo(timezone),
    async () => { await pause(1500); return openMeteo(timezone); },
    nationalWeatherService,
  ];
  for (const source of sources) {
    try {
      const days = await source();
      cached = { at: Date.now(), days };
      return days;
    } catch (e) {
      console.error('rainOutlook source failed:', e.message);
    }
  }
  return cached.days || {};
}

// True only for a date inside the forecast window whose chance of rain is at or above the
// threshold. A date outside the window (or an unavailable forecast) is never blocked.
export async function isRainBlocked(dateStr, timezone = 'America/New_York') {
  if (!dateStr) return false;
  const days = await rainOutlook(timezone);
  const chance = days[String(dateStr).slice(0, 10)];
  return typeof chance === 'number' && chance >= RAIN_THRESHOLD_PCT;
}