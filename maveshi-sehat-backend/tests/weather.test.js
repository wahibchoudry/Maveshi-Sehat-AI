const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
let farmer;
before(async () => {
  app = await startServer();
  farmer = await app.addUser('farmer');
});
after(() => app?.stop());

const askWeather = (place = 'lat=31.5&lng=74.3&district=Lahore') => app.call(farmer, 'GET', `/api/weather/heat-stress?${place}`);

/** One day of weather: 30 degrees, and 40 at three in the afternoon. */
const weather = () => {
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const all = (value) => hours.map(() => value);
  return {
    current: { time: '2026-06-01T10:15', temperature_2m: 30, relative_humidity_2m: 50, wind_speed_10m: 5, wind_direction_10m: 90 },
    hourly: {
      time: hours.map((hour) => `2026-06-01T${String(hour).padStart(2, '0')}:00`),
      temperature_2m: hours.map((hour) => (hour === 15 ? 40 : 30)),
      relative_humidity_2m: all(50),
      precipitation_probability: all(0),
      wind_speed_10m: all(5),
      weather_code: all(0),
      visibility: all(9000)
    },
    daily: {
      time: ['2026-06-01'],
      temperature_2m_max: [40],
      temperature_2m_min: [30],
      weather_code: [0],
      precipitation_sum: [0],
      precipitation_probability_max: [0],
      sunrise: ['2026-06-01T04:58'],
      sunset: ['2026-06-01T19:02'],
      uv_index_max: [9]
    }
  };
};

test('without the weather service there is no weather, never an invented one', async () => {
  await app.set({ weather: null });
  const { status, body } = await askWeather();
  assert.equal(status, 503);
  assert.deepEqual(Object.keys(body).sort(), ['error', 'success']);

  await app.set({ weather: { ...weather(), current: { time: '2026-06-01T10:15' } } });
  assert.equal((await askWeather()).status, 503);
});

test('the heat stress comes from the measurements', async () => {
  await app.set({ weather: weather() });
  const { status, body } = await askWeather();
  assert.equal(status, 200);
  assert.equal(body.current.temp, 30);
  assert.equal(body.current.thi, 78);
  assert.equal(body.current.stress.level, 'moderate');
  assert.equal(body.current.sunrise, '04:58 AM');
  assert.equal(body.current.sunset, '07:02 PM');
  assert.equal(body.daily[0].peakTHI, 91, 'the hottest hour of the day');
});

test('a place that cannot be found does not get the weather of Lahore', async () => {
  await app.set({ weather: weather() });
  assert.equal((await askWeather('district=Nowhere')).status, 503);
  assert.equal((await askWeather('district=Multan')).status, 200);
});
