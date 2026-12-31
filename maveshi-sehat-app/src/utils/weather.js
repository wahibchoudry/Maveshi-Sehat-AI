/** Weather and heat stress from Open-Meteo. Everything shown comes from its answer; without one there is an error. */

const CURRENT = 'temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
const HOURLY = 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,wind_speed_10m,visibility,surface_pressure';
const DAILY = 'temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max';

const WIND_NAMES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MOON_PHASES = [
  'New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Third Quarter', 'Waning Crescent',
];
const MOON_CYCLE_DAYS = 29.53058867;
const A_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 24 * 60 * 60 * 1000;

/** The Temperature-Humidity Index for cattle and buffaloes. */
const calculateTHI = (temp, humidity) => Math.round(0.8 * temp + (humidity / 100) * (temp - 14.4) + 46.4);

export const getStressLevel = (thi) => {
  if (thi < 72) return { level: 'none', tone: 'green', label: 'No Stress' };
  if (thi < 79) return { level: 'moderate', tone: 'amber', label: 'Moderate Stress' };
  if (thi < 89) return { level: 'severe', tone: 'red', label: 'Severe Stress' };
  return { level: 'deadly', tone: 'red', label: 'Emergency / Fatal' };
};

// Times are the clock time of the place, such as 2026-12-26T17:05
const hourOf = (time) => Number(time.slice(11, 13));
const hourLabel = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
const clockTime = (time) => `${hourOf(time) % 12 || 12}:${time.slice(14, 16)} ${hourOf(time) < 12 ? 'AM' : 'PM'}`;

export const getMoon = (now = Date.now()) => {
  const phase = (((now - A_NEW_MOON) / DAY_MS / MOON_CYCLE_DAYS) % 1 + 1) % 1; // 0 is new, 0.5 is full
  return {
    phaseName: MOON_PHASES[Math.round(phase * 8) % 8],
    illumination: Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100),
    daysToFullMoon: Math.round(((1.5 - phase) % 1) * MOON_CYCLE_DAYS),
  };
};

const pressureTrend = (now, later) => {
  if (Math.abs(later - now) < 1) return 'Steady';
  return later > now ? 'Rising' : 'Falling';
};

/** Turns Open-Meteo's answer into what the heat stress page shows. */
export const readWeather = ({ current, hourly, daily }) => {
  if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current?.relative_humidity_2m)) {
    throw new Error('The weather service sent no measurements');
  }
  const thisHour = Math.max(0, hourly.time.findIndex((time) => time.startsWith(current.time.slice(0, 13))));
  const thi = calculateTHI(current.temperature_2m, current.relative_humidity_2m);
  const thiAt = hourly.time.map((_, i) => calculateTHI(hourly.temperature_2m[i], hourly.relative_humidity_2m[i]));
  const pressure = hourly.surface_pressure;

  return {
    current: {
      temp: Math.round(current.temperature_2m),
      feelsLike: Math.round(current.apparent_temperature),
      humidity: Math.round(current.relative_humidity_2m),
      dewPoint: Math.round(hourly.dew_point_2m[thisHour]),
      wind: Math.round(current.wind_speed_10m),
      windGusts: Math.round(current.wind_gusts_10m),
      windDegrees: Math.round(current.wind_direction_10m),
      windName: WIND_NAMES[Math.round(current.wind_direction_10m / 22.5) % 16],
      thi,
      status: getStressLevel(thi),
      todayHigh: Math.round(daily.temperature_2m_max[0]),
      todayLow: Math.round(daily.temperature_2m_min[0]),
      rainToday: daily.precipitation_sum[0],
      rainChance: daily.precipitation_probability_max[0],
      uvIndex: Math.round(daily.uv_index_max[0]),
      visibilityKm: Math.round(hourly.visibility[thisHour] / 1000),
      pressure: Math.round(pressure[thisHour]),
      pressureTrend: pressureTrend(pressure[thisHour], pressure[thisHour + 3]),
      sunrise: clockTime(daily.sunrise[0]),
      sunset: clockTime(daily.sunset[0]),
      moon: getMoon(),
    },
    hourly: hourly.time.slice(thisHour, thisHour + 24).map((time, offset) => {
      const i = thisHour + offset;
      const hour = hourOf(time);
      const isNow = offset === 0;
      const hourThi = isNow ? thi : thiAt[i];
      return {
        label: isNow ? 'Now' : hourLabel(hour),
        temp: Math.round(isNow ? current.temperature_2m : hourly.temperature_2m[i]),
        thi: hourThi,
        tone: getStressLevel(hourThi).tone,
        pop: hourly.precipitation_probability[i],
        windSpeed: Math.round(isNow ? current.wind_speed_10m : hourly.wind_speed_10m[i]),
        isNight: hour < 6 || hour >= 19,
      };
    }),
    daily: daily.time.map((date, day) => {
      const peakTHI = Math.max(...thiAt.filter((_, i) => hourly.time[i].startsWith(date)));
      return {
        day: day === 0 ? 'Today' : DAY_NAMES[new Date(date).getUTCDay()],
        maxTemp: Math.round(daily.temperature_2m_max[day]),
        minTemp: Math.round(daily.temperature_2m_min[day]),
        isRainy: daily.precipitation_probability_max[day] >= 50,
        peakTHI,
        tone: getStressLevel(peakTHI).tone,
      };
    }),
  };
};

/** Fetches JSON, and gives up after 15 seconds so that a bad connection does not load for ever. */
const getJson = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`The service answered ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

export const fetchWeather = async ({ lat, lng }) => readWeather(await getJson(
  `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
  `&current=${CURRENT}&hourly=${HOURLY}&daily=${DAILY}&timezone=auto&forecast_days=10`
));

/** Where the phone's internet connection is, or null when that is unknown. */
export const detectPlace = async () => {
  const { success, city, region, latitude: lat, longitude: lng } = await getJson('https://ipwho.is/');
  return success && lat && lng ? { name: region ? `${city}, ${region}` : city, lat, lng, isDetected: true } : null;
};

/** Places in Pakistan with this name, the best match first. */
export const findPlaces = async (name, count) => {
  const { results = [] } = await getJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=${count}&language=en&format=json&countryCode=PK`
  );
  return results.map((place) => ({
    id: place.id, name: place.name, province: place.admin1 || '', lat: place.latitude, lng: place.longitude,
  }));
};
