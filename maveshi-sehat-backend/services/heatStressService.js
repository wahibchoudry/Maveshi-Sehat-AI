
const { sendNotification } = require('./notificationService');
const { IS_FARMER } = require('../utils/accountSides');

// Major dairy & livestock farming hubs in Pakistan with geographical coordinates
const DISTRICT_COORDINATES = {
  'lahore': { name: 'Lahore', lat: 31.5497, lng: 74.3436, province: 'Punjab' },
  'sahiwal': { name: 'Sahiwal', lat: 30.6682, lng: 73.1114, province: 'Punjab' },
  'okara': { name: 'Okara', lat: 30.8081, lng: 73.4458, province: 'Punjab' },
  'faisalabad': { name: 'Faisalabad', lat: 31.4504, lng: 73.1350, province: 'Punjab' },
  'multan': { name: 'Multan', lat: 30.1575, lng: 71.5249, province: 'Punjab' },
  'kasur': { name: 'Kasur', lat: 31.1179, lng: 74.4470, province: 'Punjab' },
  'gujranwala': { name: 'Gujranwala', lat: 32.1877, lng: 74.1945, province: 'Punjab' },
  'sargodha': { name: 'Sargodha', lat: 32.0836, lng: 72.6711, province: 'Punjab' },
  'jhang': { name: 'Jhang', lat: 31.2781, lng: 72.3317, province: 'Punjab' },
  'bahawalpur': { name: 'Bahawalpur', lat: 29.3544, lng: 71.6911, province: 'Punjab' },
  'rawalpindi': { name: 'Rawalpindi', lat: 33.5651, lng: 73.0169, province: 'Punjab' },
  'karachi': { name: 'Karachi', lat: 24.8607, lng: 67.0011, province: 'Sindh' },
  'peshawar': { name: 'Peshawar', lat: 34.0151, lng: 71.5249, province: 'KPK' }
};

function calculateTHI(tempC, humidityPct) {
  const t = Number.parseFloat(tempC);
  const rh = Number.parseFloat(humidityPct);
  const thi = 0.8 * t + (rh / 100.0) * (t - 14.4) + 46.4;
  return Math.round(thi);
}

/**
 * Determine severity level, UI colors, and advisory
 */
function getStressCategory(thi) {
  if (thi < 72) {
    return {
      level: 'none',
      labelEn: 'No Stress',
      labelUr: 'کوئی خطرہ نہیں',
      color: '#10B981', // Emerald green
      bg: '#ECFDF5',
      badgeClass: 'safe',
      advisoryEn: 'Cattle & buffaloes are comfortable. Maintain standard fresh water and routine feeding.',
      advisoryUr: 'جانور پرسکون اور محفوظ ہیں۔ عام معمول کے مطابق تازہ پانی اور معیاری چارہ فراہم رکھیں۔'
    };
  }
  if (thi >= 72 && thi < 79) {
    return {
      level: 'moderate',
      labelEn: 'Moderate Stress',
      labelUr: 'معتدل گرمی کا دباؤ',
      color: '#F59E0B', // Amber
      bg: '#FFFBEB',
      badgeClass: 'moderate',
      advisoryEn: 'Mild heat stress. Milk yield may drop by 10%. Ensure continuous shed ventilation and clean cold drinking water.',
      advisoryUr: 'معتدل گرمی کا دباؤ۔ دودھ کی پیداوار میں 10٪ تک کمی ہو سکتی ہے۔ شیڈ میں پنکھے چلائیں اور ٹھنڈا پانی مہیا کریں۔'
    };
  }
  if (thi >= 79 && thi < 89) {
    return {
      level: 'severe',
      labelEn: 'Severe Stress',
      labelUr: 'شدید گرمی کا خطرہ',
      color: '#EF4444', // Red
      bg: '#FEF2F2',
      badgeClass: 'severe',
      advisoryEn: 'Severe heat stress! Panting observed. Turn on misting fans/sprinklers every 15 mins and add electrolytes to water.',
      advisoryUr: 'شدید گرمی کا دباؤ! جانور ہانپنے لگیں گے۔ ہر 15 منٹ بعد پانی کا چھڑکاؤ کریں، پنکھے چلائیں اور پانی میں او آر ایس یا نمکیات ملائیں۔'
    };
  }
  return {
    level: 'emergency',
    labelEn: 'Emergency / Fatal',
    labelUr: 'انتہائی سنگین ایمرجنسی',
    color: '#7F1D1D', // Dark Red/Maroon
    bg: '#FEE2E2',
    badgeClass: 'emergency',
    advisoryEn: 'CRITICAL DANGER: High risk of heatstroke, recumbency, or mortality! Douse cattle with cold water immediately and contact a vet.',
    advisoryUr: 'انتہائی خطرناک صورتحال: ہیٹ سٹروک یا ہلاکت کا شدید خدشہ! جانوروں کے سر اور جسم پر فوری ٹھنڈا پانی ڈالیں اور قریبی ڈاکٹر سے رابطہ کریں۔'
  };
}

/**
 * Calculate Dew Point Temperature
 */
function calculateDewPoint(tempC, humidityPct) {
  const t = Number.parseFloat(tempC) || 0;
  const rh = Number.parseFloat(humidityPct) || 50;
  const dewPoint = t - ((100 - rh) / 5);
  return Math.round(dewPoint);
}

/**
 * Calculate Cardinal Wind Direction from Degrees
 */
function getWindDirection(deg) {
  if (deg === undefined || Number.isNaN(Number(deg))) return { cardinal: 'N', degrees: 0 };
  const d = Math.round(deg);
  const directions = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
  ];
  const index = Math.round((d % 360) / 22.5) % 16;
  return {
    cardinal: directions[index],
    degrees: d
  };
}


function getMoonPhaseDetails(date = new Date()) {
  const refDate = new Date(2000, 0, 6, 18, 14, 0);
  const diffDays = (date.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24);
  const cycleDays = 29.53058867;
  const phaseValue = (diffDays % cycleDays) / cycleDays;
  const normalizedPhase = phaseValue < 0 ? phaseValue + 1 : phaseValue;

  let phaseName = 'New Moon';
  let illumination = 0;

  if (normalizedPhase < 0.03 || normalizedPhase > 0.97) {
    phaseName = 'New Moon';
    illumination = 0;
  } else if (normalizedPhase < 0.22) {
    phaseName = 'Waxing Crescent';
    illumination = Math.round(normalizedPhase * 200);
  } else if (normalizedPhase < 0.28) {
    phaseName = 'First Quarter';
    illumination = 50;
  } else if (normalizedPhase < 0.47) {
    phaseName = 'Waxing Gibbous';
    illumination = Math.round(50 + (normalizedPhase - 0.25) * 200);
  } else if (normalizedPhase < 0.53) {
    phaseName = 'Full Moon';
    illumination = 100;
  } else if (normalizedPhase < 0.72) {
    phaseName = 'Waning Gibbous';
    illumination = Math.round(100 - (normalizedPhase - 0.5) * 200);
  } else if (normalizedPhase < 0.78) {
    phaseName = 'Third Quarter';
    illumination = 50;
  } else {
    phaseName = 'Waning Crescent';
    illumination = Math.round((1 - normalizedPhase) * 200);
  }

  // Days to next full moon
  let daysToFull = Math.round((0.5 - normalizedPhase) * cycleDays);
  if (daysToFull < 0) daysToFull += Math.round(cycleDays);

  return {
    phaseName,
    illumination: Math.min(100, Math.max(0, illumination)),
    daysToFullMoon: daysToFull,
    phaseValue: normalizedPhase
  };
}

/** The weather service gave no usable answer. There is no substitute for it: a made-up temperature could harm animals. */
class WeatherUnavailableError extends Error {}

const isMeasured = (current) => Number.isFinite(current?.temperature_2m) && Number.isFinite(current?.relative_humidity_2m);

/**
 * Fetch Comprehensive Meteorological & Bioclimatic Payload from Open-Meteo
 */
async function fetchFullWeatherData(lat, lng) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
      `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,wind_speed_10m,wind_direction_10m,uv_index` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant` +
      `&timezone=auto&forecast_days=10`;

    const response = await fetch(url);
    if (!response.ok) throw new Error(`the service answered ${response.status}`);
    const data = await response.json();
    if (!isMeasured(data?.current)) throw new Error('the answer has no measurements');

    const current = data.current;
    const currentTemp = Math.round(current.temperature_2m);
    const currentRH = Math.round(current.relative_humidity_2m);
    const currentTHI = calculateTHI(current.temperature_2m, current.relative_humidity_2m);
    const stress = getStressCategory(currentTHI);
    const windDir = getWindDirection(current.wind_direction_10m);
    const dewPoint = calculateDewPoint(current.temperature_2m, current.relative_humidity_2m);
    const moon = getMoonPhaseDetails(new Date());

    // Process 24-Hour Hourly Forecast
    const hourly = data.hourly || {};
    const hourlyTimes = hourly.time || [];

    // Align start hour with Open-Meteo local time
    const currentLocalHour = (current.time || '').slice(0, 13);
    let startIdx = -1;
    if (currentLocalHour) {
      startIdx = hourlyTimes.findIndex(t => t.startsWith(currentLocalHour));
    }
    if (startIdx === -1) {
      // Fallback: match by local hour
      const targetHour = new Date().getHours();
      startIdx = hourlyTimes.findIndex(t => {
        const h = Number.parseInt(t.slice(11, 13), 10);
        return h === targetHour;
      });
    }
    if (startIdx === -1) startIdx = 0;

    const next24Hours = [];
    for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
      const timeStr = hourlyTimes[i];
      const hourNumber = Number.parseInt(timeStr.slice(11, 13), 10);
      const isAm = hourNumber < 12;
      const hour12 = hourNumber % 12 === 0 ? 12 : hourNumber % 12;
      const isNow = i === startIdx;
      const timeLabel = isNow ? 'Now' : `${hour12} ${isAm ? 'AM' : 'PM'}`;

      // Guarantee "Now" column strictly matches current real-time observations
      const tempH = isNow ? currentTemp : Math.round(hourly.temperature_2m[i] ?? currentTemp);
      const rhH = isNow ? currentRH : Math.round(hourly.relative_humidity_2m[i] ?? currentRH);
      const thiH = isNow ? currentTHI : calculateTHI(tempH, rhH);
      const stressH = isNow ? stress : getStressCategory(thiH);
      const popH = Math.round(hourly.precipitation_probability[i] ?? 0);
      const windH = isNow ? Math.round(current.wind_speed_10m ?? 0) : Math.round(hourly.wind_speed_10m[i] ?? 10);
      const codeH = isNow ? (current.weather_code ?? 0) : (hourly.weather_code[i] ?? 0);

      next24Hours.push({
        time: timeStr,
        label: timeLabel,
        hour: hourNumber,
        temp: tempH,
        thi: thiH,
        stressLevel: stressH.level,
        stressColor: stressH.color,
        pop: popH,
        windSpeed: windH,
        weatherCode: codeH,
        isNight: hourNumber < 6 || hourNumber >= 19
      });
    }

    // Process Daily Forecast
    const daily = data.daily || {};
    const dailyTimes = daily.time || [];
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const processedDaily = [];

    for (let i = 0; i < dailyTimes.length; i++) {
      const dStr = dailyTimes[i];
      const dObj = new Date(dStr);
      const dayName = i === 0 ? 'Today' : daysOfWeek[dObj.getDay()];
      const maxT = Math.round(daily.temperature_2m_max[i]);
      const minT = Math.round(daily.temperature_2m_min[i]);

      const estPeakTHI = Math.max(...hourlyTimes
        .map((time, hour) => (time.startsWith(dStr) ? calculateTHI(hourly.temperature_2m[hour], hourly.relative_humidity_2m[hour]) : 0)));
      const dailyStress = getStressCategory(estPeakTHI);

      processedDaily.push({
        date: dStr,
        day: dayName,
        maxTemp: maxT,
        minTemp: minT,
        weatherCode: daily.weather_code[i] ?? 0,
        precipSum: daily.precipitation_sum[i] ?? 0,
        precipProb: daily.precipitation_probability_max[i] ?? 0,
        peakTHI: estPeakTHI,
        stressLevel: dailyStress.level,
        stressColor: dailyStress.color,
        sunrise: daily.sunrise ? daily.sunrise[i] : null,
        sunset: daily.sunset ? daily.sunset[i] : null,
        uvMax: daily.uv_index_max ? Math.round(daily.uv_index_max[i]) : 0
      });
    }

    // Clock time of the place, such as 2026-12-26T17:05
    const clockTime = (time) => {
      const hour = Number(time.slice(11, 13));
      return `${String(hour % 12 || 12).padStart(2, '0')}:${time.slice(14, 16)} ${hour < 12 ? 'AM' : 'PM'}`;
    };
    const [today] = processedDaily;

    return {
      current: {
        temp: currentTemp,
        feelsLike: Math.round(current.apparent_temperature ?? currentTemp),
        humidity: currentRH,
        dewPoint: dewPoint,
        windSpeed: Math.round(current.wind_speed_10m ?? 0),
        windGusts: Math.round(current.wind_gusts_10m ?? (current.wind_speed_10m || 0) * 1.3),
        windDirection: windDir,
        pressure: Math.round(current.surface_pressure ?? 1013),
        precipitation: current.precipitation ?? 0,
        weatherCode: current.weather_code ?? 0,
        thi: currentTHI,
        stress: stress,
        todayHigh: today.maxTemp,
        todayLow: today.minTemp,
        sunrise: clockTime(today.sunrise),
        sunset: clockTime(today.sunset),
        uvIndex: today.uvMax,
        visibilityKm: Math.round((hourly.visibility ? (hourly.visibility[startIdx] || 10000) : 10000) / 1000),
        moon: moon
      },
      hourly: next24Hours,
      daily: processedDaily
    };
  } catch (err) {
    throw new WeatherUnavailableError(err.message);
  }
}

async function checkAndDispatchDistrictAlerts(pool, io) {
  console.log('🌡️ Checking regional Livestock Heat Stress (THI) across Pakistan districts...');
  const results = [];

  for (const [key, dist] of Object.entries(DISTRICT_COORDINATES)) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${dist.lat}&longitude=${dist.lng}&current=temperature_2m,relative_humidity_2m`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      if (!isMeasured(data.current)) continue;

      const t = data.current.temperature_2m;
      const rh = data.current.relative_humidity_2m;
      const thi = calculateTHI(t, rh);
      const stress = getStressCategory(thi);

      results.push({ district: dist.name, temp: t, rh: rh, thi, level: stress.level });

      if (thi >= 72) {
        const cooldownRes = await pool.query(
          `SELECT id FROM heat_stress_alerts 
           WHERE district = $1 AND created_at > NOW() - INTERVAL '12 hours' 
           LIMIT 1`,
          [dist.name]
        );

        if (cooldownRes.rows.length === 0) {
          console.log(`⚠️ TRIGGERING HEAT ALERT for ${dist.name}: THI ${thi} (${stress.level.toUpperCase()})`);

          // 1. Record in heat_stress_alerts table
          const alertInsert = await pool.query(
            `INSERT INTO heat_stress_alerts (district, thi, temp, humidity, severity, advisory_en, advisory_ur)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
            [dist.name, thi, t, rh, stress.level, stress.advisoryEn, stress.advisoryUr]
          );

          // 2. Find farmers registered in or near this district
          const usersRes = await pool.query(
            `SELECT id FROM users u
             WHERE ${IS_FARMER('u')}
             AND (district ILIKE $1 OR $2 ILIKE '%' || COALESCE(district, '') || '%')`,
            [`%${dist.name}%`, dist.name]
          );

          // Fallback: If no users have district set or during severe/emergency alerts, notify active farmers
          let targetUsers = usersRes.rows;
          if (targetUsers.length === 0 && (thi >= 79 || dist.name === 'Lahore' || dist.name === 'Sahiwal' || dist.name === 'Okara' || dist.name === 'Faisalabad' || dist.name === 'Multan')) {
            const allFarmers = await pool.query(`SELECT id FROM users u WHERE ${IS_FARMER('u')} LIMIT 100`);
            targetUsers = allFarmers.rows;
          }

          // 3. Dispatch bilingual push notification to each farmer
          for (const u of targetUsers) {
            await sendNotification({
              pool,
              io,
              userId: u.id,
              type: 'heat_alert',
              title_en: `🚨 Livestock Heat Stress Warning: ${dist.name}`,
              title_ur: `🚨 مویشی ہیٹ سٹریس وارننگ: ${dist.name}`,
              message_en: `Current THI is ${thi} (${stress.labelEn}). ${stress.advisoryEn}`,
              message_ur: `موجودہ THI انڈیکس ${thi} (${stress.labelUr}) ہے۔ ${stress.advisoryUr}`,
              data: {
                district: dist.name,
                thi,
                severity: stress.level,
                alertId: alertInsert.rows[0]?.id,
                targetScreen: 'HeatAlert'
              }
            });
          }
        }
      }
    } catch (err) {
      console.warn(`Error checking heat stress for ${dist.name}:`, err.message);
    }
  }

  return results;
}

function initHeatStressCron(pool, io) {
  // Ensure table exists
  pool.query(`
    CREATE TABLE IF NOT EXISTS heat_stress_alerts (
      id SERIAL PRIMARY KEY,
      district VARCHAR(100) NOT NULL,
      thi NUMERIC NOT NULL,
      temp NUMERIC NOT NULL,
      humidity NUMERIC NOT NULL,
      severity VARCHAR(50) NOT NULL,
      advisory_en TEXT,
      advisory_ur TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `).catch(err => console.error('heat_stress_alerts table creation error:', err.message));

  // Run on startup after 15 seconds
  setTimeout(() => {
    checkAndDispatchDistrictAlerts(pool, io).catch(e => console.error('Initial heat check error:', e.message));
  }, 15000);

  // Sweep every 2 hours
  setInterval(() => {
    checkAndDispatchDistrictAlerts(pool, io).catch(e => console.error('Periodic heat check error:', e.message));
  }, 2 * 60 * 60 * 1000);
}

module.exports = {
  WeatherUnavailableError,
  calculateTHI,
  getStressCategory,
  calculateDewPoint,
  getWindDirection,
  getMoonPhaseDetails,
  fetchFullWeatherData,
  checkAndDispatchDistrictAlerts,
  initHeatStressCron,
  DISTRICT_COORDINATES
};
