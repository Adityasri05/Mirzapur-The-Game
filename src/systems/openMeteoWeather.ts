/**
 * Open-Meteo Live Weather Integration (Milestone R9)
 * Keyless non-commercial weather forecast for Mirzapur region (lat 25.15, lon 82.57, Asia/Kolkata).
 * CC BY 4.0 data attribution: Open-Meteo.com
 */

export interface OpenMeteoWeatherData {
  temperature2m: number;
  relativeHumidity2m: number;
  precipitation: number;
  weatherCode: number;
  cloudCover: number;
  windSpeed10m: number;
  windDirection10m: number;
  fetchedAt: number;
  sourceStatus: 'live' | 'cache' | 'local';
}

const CACHE_KEY = 'mirzapur_open_meteo_cache_v1';
const SETTING_KEY = 'mirzapur_live_weather_enabled_v1';
const CACHE_MAX_AGE_MS = 50 * 60 * 1000; // 50 minutes

let liveWeatherCache: OpenMeteoWeatherData | null = null;
let inFlightPromise: Promise<OpenMeteoWeatherData | null> | null = null;
let liveWeatherEnabledState = false;

try {
  const savedSetting = localStorage.getItem(SETTING_KEY);
  if (savedSetting === 'true') {
    liveWeatherEnabledState = true;
  }
} catch {
  // ignore localStorage errors in headless environments
}

export function isLiveWeatherEnabled(): boolean {
  return liveWeatherEnabledState;
}

export function setLiveWeatherEnabled(enabled: boolean): void {
  liveWeatherEnabledState = enabled;
  try {
    localStorage.setItem(SETTING_KEY, String(enabled));
  } catch {
    // ignore
  }
}

function getFallbackWeatherData(sourceStatus: 'cache' | 'local' = 'local'): OpenMeteoWeatherData {
  return {
    temperature2m: 29.5,
    relativeHumidity2m: 54,
    precipitation: 0.0,
    weatherCode: 0, // Clear sky
    cloudCover: 12,
    windSpeed10m: 8.4,
    windDirection10m: 140,
    fetchedAt: Date.now(),
    sourceStatus,
  };
}

export async function fetchLiveMirzapurWeather(forceRefresh = false): Promise<OpenMeteoWeatherData> {
  if (!liveWeatherEnabledState) {
    return getFallbackWeatherData('local');
  }

  const now = Date.now();
  if (!forceRefresh && liveWeatherCache && now - liveWeatherCache.fetchedAt < CACHE_MAX_AGE_MS) {
    return { ...liveWeatherCache, sourceStatus: 'cache' };
  }

  // Check localStorage cache
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw && !forceRefresh) {
      const parsed = JSON.parse(raw) as OpenMeteoWeatherData;
      if (parsed && parsed.fetchedAt && now - parsed.fetchedAt < CACHE_MAX_AGE_MS) {
        liveWeatherCache = parsed;
        return { ...parsed, sourceStatus: 'cache' };
      }
    }
  } catch {
    // ignore
  }

  if (inFlightPromise) {
    const res = await inFlightPromise;
    if (res) return res;
  }

  inFlightPromise = (async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);

      const url = 'https://api.open-meteo.com/v1/forecast?latitude=25.15&longitude=82.57&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=Asia/Kolkata';
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MirzapurInteractiveSeason/1.0 (student game; CC BY 4.0 Open-Meteo)',
        },
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Open-Meteo HTTP status ${response.status}`);
      }

      const data = await response.json();
      const cur = data?.current;
      if (!cur) {
        throw new Error('Invalid Open-Meteo response structure');
      }

      const weather: OpenMeteoWeatherData = {
        temperature2m: Number(cur.temperature_2m ?? 28.0),
        relativeHumidity2m: Number(cur.relative_humidity_2m ?? 50),
        precipitation: Number(cur.precipitation ?? 0.0),
        weatherCode: Number(cur.weather_code ?? 0),
        cloudCover: Number(cur.cloud_cover ?? 15),
        windSpeed10m: Number(cur.wind_speed_10m ?? 7.5),
        windDirection10m: Number(cur.wind_direction_10m ?? 120),
        fetchedAt: Date.now(),
        sourceStatus: 'live',
      };

      liveWeatherCache = weather;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(weather));
      } catch {
        // ignore storage quota errors
      }
      return weather;
    } catch (err) {
      console.warn('Open-Meteo fetch failed, falling back to cached/local weather:', err);
      if (liveWeatherCache) {
        return { ...liveWeatherCache, sourceStatus: 'cache' };
      }
      return getFallbackWeatherData('local');
    } finally {
      inFlightPromise = null;
    }
  })();

  const result = await inFlightPromise;
  return result ?? getFallbackWeatherData('local');
}
