// Rain guard for a mobile detailing business.
//
// A day is blocked when the forecast's chance of rain reaches RAIN_THRESHOLD_PCT, or when the
// forecast expects a real soaking (RAIN_AMOUNT_MM) — a week out the probability is
// low-confidence, and a day can carry 10mm at a stated 6%, which a consumer weather app reads
// as a high chance of rain. Only the next RAIN_BLOCK_DAYS block: past that the forecast is
// noise and blocking would cost good days.
//
// Three keyless sources are read and merged, so one source's dry reading can never hide rain
// another expects:
//   - Open-Meteo: probability of precipitation for the full window (rate-limits often — the
//     function runtime's egress IP is shared, so 429s are routine).
//   - MET Norway (data from MET Norway): rainfall amounts and symbols for the same window,
//     which is what carries the far end of the forecast when Open-Meteo is throttled.
//   - National Weather Service: the near week, when both of the above are unreachable.
// Every read fails open — a weather outage never blocks a booking.

export const RAIN_THRESHOLD_PCT = 50;
// A real soaking, not a drizzle. The amount rule exists to catch the day a consumer weather
// app shows as "6% chance" while the model still expects a soaking. At 2mm a light on-and-off
// drizzle (3-4mm across a whole day, 0% probability) closed the entire day, which is what left
// weekends with no bookable slots at all.
export const RAIN_AMOUNT_MM = 10;
// The window matches Open-Meteo's full 16-day daily forecast. At 10 days a soaking a week
// later (well past the old cut-off) never reached the calendar, so a rainy day showed as
// bookable. The 50% / 10mm rules still decide which days actually block.
export const RAIN_BLOCK_DAYS = 16;

// Service-area center (Metro Atlanta). One forecast covers the whole service area.
const LATITUDE = 34.0754;
const LONGITUDE = -84.2941;
const CACHE_MS = 60 * 60 * 1000;
const USER_AGENT = 'VDS-Mobile-WeatherGuard';
const CONTACT = 'valetdetailingservice@gmail.com';

// Open-Meteo models read together, so a day takes the wettest reading of them.
const MODELS = ['best_match', 'ecmwf_ifs025', 'gfs_seamless'];

export type RainDay = { prob: number; sum: number };
export type RainOutlook = Record<string, RainDay>;

let cached: { at: number; days: RainOutlook | null } = { at: 0, days: null };

const dayFormatter = (timezone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });

// { 'YYYY-MM-DD': { prob, sum } } for the next RAIN_BLOCK_DAYS days.
async function openMeteo(timezone: string): Promise<RainOutlook> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}`
    + `&daily=precipitation_probability_max,precipitation_sum&forecast_days=${RAIN_BLOCK_DAYS}`
    + `&models=${MODELS.join(',')}`
    + `&timezone=${encodeURIComponent(timezone)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const json = await res.json();
  const daily = json?.daily || {};
  const dates: string[] = daily.time || [];
  if (!dates.length) throw new Error('Open-Meteo returned no forecast days');
  // Each model reports under its own suffixed key — take the wettest of them per day.
  const probKeys = Object.keys(daily).filter((k) => k.startsWith('precipitation_probability_max'));
  const sumKeys = Object.keys(daily).filter((k) => k.startsWith('precipitation_sum'));
  const wettest = (keys: string[], i: number) =>
    Math.max(0, ...keys.map((k) => Number(daily[k]?.[i]) || 0));
  const days: RainOutlook = {};
  dates.forEach((d, i) => {
    days[d] = { prob: wettest(probKeys, i), sum: wettest(sumKeys, i) };
  });
  return days;
}

async function metNorway(timezone: string): Promise<RainOutlook> {
  const res = await fetch(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${LATITUDE}&lon=${LONGITUDE}`,
    { headers: { 'User-Agent': `${USER_AGENT} (${CONTACT})` }, signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) throw new Error(`met.no ${res.status}`);
  const json = await res.json();
  const series: any[] = json?.properties?.timeseries || [];
  if (!series.length) throw new Error('met.no returned no forecast');
  const fmt = dayFormatter(timezone);
  const days: RainOutlook = {};
  for (const t of series) {
    const date = fmt.format(new Date(t.time));
    // Hourly for the first days, 6-hourly after — each entry covers the block it names.
    const details = t.data?.next_1_hours?.details || t.data?.next_6_hours?.details || {};
    const mm = Number(details.precipitation_amount) || 0;
    const prob = Number(details.probability_of_precipitation) || 0;
    const prev = days[date];
    days[date] = { prob: Math.max(prev?.prob || 0, prob), sum: (prev?.sum || 0) + mm };
  }
  return days;
}

async function nationalWeatherService(): Promise<RainOutlook> {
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
  // Day and night are separate periods — the day's chance is the higher of the two. NWS
  // publishes no amount, so only its probability can be read.
  const days: RainOutlook = {};
  for (const p of json?.properties?.periods || []) {
    const date = (p.startTime || '').slice(0, 10);
    const chance = p.probabilityOfPrecipitation?.value;
    if (!date || chance == null) continue;
    const prev = days[date];
    days[date] = { prob: Math.max(prev?.prob || 0, chance), sum: prev?.sum || 0 };
  }
  if (!Object.keys(days).length) throw new Error('NWS returned no precipitation data');
  return days;
}

// Sources describe the same day, so a merge takes the wettest reading of each — never a sum.
function mergeInto(target: RainOutlook, add: RainOutlook) {
  for (const [date, day] of Object.entries(add)) {
    const prev = target[date];
    target[date] = {
      prob: Math.max(prev?.prob || 0, day.prob || 0),
      sum: Math.max(prev?.sum || 0, day.sum || 0),
    };
  }
}

export async function rainOutlook(timezone = 'America/New_York'): Promise<RainOutlook> {
  if (cached.days && Date.now() - cached.at < CACHE_MS) return cached.days;
  const results = await Promise.allSettled([
    openMeteo(timezone),
    metNorway(timezone),
    nationalWeatherService(),
  ]);
  const days: RainOutlook = {};
  let anySucceeded = false;
  for (const r of results) {
    if (r.status === 'fulfilled') {
      anySucceeded = true;
      mergeInto(days, r.value);
    } else {
      console.error('rainOutlook source failed:', r.reason?.message || r.reason);
    }
  }
  if (!anySucceeded) return cached.days || {};
  cached = { at: Date.now(), days };
  return days;
}

// A day counts as rain at or above the probability threshold, or when the forecast expects a
// real soaking. A date outside the window (or an unavailable forecast) is never rainy.
export function isRainyDay(day: RainDay | undefined): boolean {
  if (!day) return false;
  return day.prob >= RAIN_THRESHOLD_PCT || day.sum >= RAIN_AMOUNT_MM;
}

export async function isRainBlocked(dateStr: string, timezone = 'America/New_York'): Promise<boolean> {
  if (!dateStr) return false;
  const days = await rainOutlook(timezone);
  return isRainyDay(days[String(dateStr).slice(0, 10)]);
}