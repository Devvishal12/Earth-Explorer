const $ = selector => document.querySelector(selector);
const status = $('#weather-status');
const result = $('#weather-result');
const matches = $('#weather-matches');
const form = $('#weather-search');
const input = $('#weather-city');
const quickButtons = [...document.querySelectorAll('[data-weather-city]')];
const unitButtons = [...document.querySelectorAll('[data-unit]')];
const unitKey = 'earth-weather-unit';
let unit = 'c';
try {
  const saved = localStorage.getItem(unitKey);
  if (saved === 'c' || saved === 'f') unit = saved;
} catch { /* Keep Celsius when storage is unavailable. */ }
let lastWeather;

const weatherCodes = {
  0: ['Clear sky', '☀'],
  1: ['Mainly clear', '🌤'],
  2: ['Partly cloudy', '⛅'],
  3: ['Overcast', '☁'],
  45: ['Fog', '🌫'],
  48: ['Rime fog', '🌫'],
  51: ['Light drizzle', '🌦'],
  53: ['Moderate drizzle', '🌦'],
  55: ['Dense drizzle', '🌧'],
  56: ['Freezing drizzle', '🌧'],
  57: ['Freezing drizzle', '🌧'],
  61: ['Light rain', '🌦'],
  63: ['Moderate rain', '🌧'],
  65: ['Heavy rain', '🌧'],
  66: ['Freezing rain', '🌧'],
  67: ['Freezing rain', '🌧'],
  71: ['Light snow', '❄'],
  73: ['Moderate snow', '❄'],
  75: ['Heavy snow', '❄'],
  77: ['Snow grains', '❄'],
  80: ['Rain showers', '🌦'],
  81: ['Rain showers', '🌧'],
  82: ['Heavy showers', '⛈'],
  85: ['Snow showers', '🌨'],
  86: ['Heavy snow showers', '🌨'],
  95: ['Thunderstorm', '⛈'],
  96: ['Thunderstorm and hail', '⛈'],
  99: ['Thunderstorm and hail', '⛈'],
};

const describe = code => weatherCodes[code] || ['Weather', '•'];
const round = value => Number.isFinite(value) ? Math.round(value) : '—';
const timeText = value => value?.slice(11, 16) || '—';
const dayText = value => new Intl.DateTimeFormat('en', {weekday: 'short'}).format(new Date(value + 'T12:00'));
const dateText = value => new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric'}).format(new Date(value + 'T12:00'));

function compass(degrees) {
  if (!Number.isFinite(degrees)) return '';
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(degrees / 45) % 8];
}

async function getJSON(url, signal) {
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error('Weather service unavailable');
  return response.json();
}

let request;

async function loadWeather(place) {
  request?.abort();
  request = new AbortController();
  status.textContent = 'Loading weather for ' + place.name + '…';
  result.hidden = true;
  try {
    const params = new URLSearchParams({
      latitude: place.latitude,
      longitude: place.longitude,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset',
      timezone: 'auto',
      forecast_days: '7',
    });
    const data = await getJSON('https://api.open-meteo.com/v1/forecast?' + params, request.signal);
    render(place, data);
    status.textContent = '';
  } catch (error) {
    if (error.name === 'AbortError') return;
    status.textContent = 'Weather data could not load. Check your connection and try again.';
  }
}

function render(place, data) {
  lastWeather = {place, data};
  const current = data.current;
  const [label, icon] = describe(current.weather_code);
  const shownIcon = current.is_day === 0 && [0, 1, 2].includes(current.weather_code) ? '🌙' : icon;
  const location = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
  $('#weather-place').textContent = location;
  $('#weather-temp').textContent = displayTemp(current.temperature_2m);
  $('.weather-unit').textContent = unitLabel();
  $('#weather-condition').textContent = shownIcon + ' ' + label;
  $('#weather-local').textContent = 'Local time ' + new Intl.DateTimeFormat('en', {
    timeZone: data.timezone, dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date());
  $('#weather-feels').textContent = displayTemp(current.apparent_temperature) + unitLabel();
  $('#weather-forecast-title').textContent = '7-day forecast (' + unitLabel() + ')';
  $('#weather-humidity').textContent = round(current.relative_humidity_2m) + '%';
  $('#weather-wind').textContent = round(current.wind_speed_10m) + ' km/h ' + compass(current.wind_direction_10m);
  $('#weather-rain').textContent = (current.precipitation ?? 0) + ' mm';
  $('#weather-sunrise').textContent = timeText(data.daily.sunrise[0]);
  $('#weather-sunset').textContent = timeText(data.daily.sunset[0]);

  const days = data.daily.time.map((day, index) => {
    const [dayLabel, dayIcon] = describe(data.daily.weather_code[index]);
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'weather-day';
    name.textContent = dayText(day);
    const date = document.createElement('span');
    date.className = 'weather-date';
    date.textContent = dateText(day);
    const symbol = document.createElement('span');
    symbol.className = 'weather-icon';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = dayIcon;
    const description = document.createElement('span');
    description.className = 'weather-desc';
    description.textContent = dayLabel;
    const temps = document.createElement('span');
    temps.className = 'weather-temps';
    temps.textContent = displayTemp(data.daily.temperature_2m_max[index]) + '° / ' + displayTemp(data.daily.temperature_2m_min[index]) + '°';
    const rain = document.createElement('span');
    rain.className = 'weather-rain';
    rain.textContent = (data.daily.precipitation_sum[index] ?? 0) + ' mm';
    item.append(name, date, symbol, description, temps, rain);
    return item;
  });
  $('#weather-days').replaceChildren(...days);
  result.hidden = false;
}

const unitLabel = () => unit === 'c' ? '°C' : '°F';
const displayTemp = celsius => Number.isFinite(celsius)
  ? Math.round(unit === 'c' ? celsius : celsius * 9 / 5 + 32)
  : '—';

function setUnit(next, save = true) {
  unit = next === 'f' ? 'f' : 'c';
  for (const button of unitButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.unit === unit));
  }
  if (save) {
    try { localStorage.setItem(unitKey, unit); } catch { /* Keep the choice for this page view. */ }
  }
  if (lastWeather) render(lastWeather.place, lastWeather.data);
}

for (const button of unitButtons) {
  button.addEventListener('click', () => setUnit(button.dataset.unit));
}
setUnit(unit, false);

function showMatches(results) {
  matches.replaceChildren(...results.map(place => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
    button.addEventListener('click', () => {
      input.value = place.name;
      matches.hidden = true;
      loadWeather(place);
    });
    return button;
  }));
  matches.hidden = results.length < 2;
}

async function searchCity(name) {
  status.textContent = 'Searching for ' + name + '…';
  matches.hidden = true;
  matches.replaceChildren();
  try {
    const params = new URLSearchParams({name, count: '6', language: 'en', format: 'json'});
    const data = await getJSON('https://geocoding-api.open-meteo.com/v1/search?' + params);
    const results = data.results || [];
    if (!results.length) {
      status.textContent = 'No city found for “' + name + '”. Try another name.';
      return;
    }
    showMatches(results);
    loadWeather(results[0]);
  } catch {
    status.textContent = 'City search could not load. Check your connection and try again.';
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const name = input.value.trim();
  if (name) searchCity(name);
});

for (const button of quickButtons) {
  button.addEventListener('click', () => {
    input.value = button.dataset.weatherCity;
    matches.hidden = true;
    loadWeather({
      name: button.dataset.weatherCity,
      country: button.dataset.country,
      latitude: Number(button.dataset.lat),
      longitude: Number(button.dataset.lon),
    });
  });
}

loadWeather({name: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090});
