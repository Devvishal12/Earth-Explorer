const card = document.querySelector('.dashboard-weather');
if (card) {
  const icon = card.querySelector('.dashboard-weather-icon');
  const text = card.querySelector('#dashboard-weather-text');
  const temp = card.querySelector('#dashboard-weather-temp');
  const unitKey = 'earth-weather-unit';
  const defaultText = 'Delhi · Live conditions and 7-day forecast';
  const weatherCodes = {
    0: ['Clear sky', '☀'], 1: ['Mainly clear', '🌤'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁'],
    45: ['Fog', '🌫'], 48: ['Rime fog', '🌫'],
    51: ['Light drizzle', '🌦'], 53: ['Moderate drizzle', '🌦'], 55: ['Dense drizzle', '🌧'],
    56: ['Freezing drizzle', '🌧'], 57: ['Freezing drizzle', '🌧'],
    61: ['Light rain', '🌦'], 63: ['Moderate rain', '🌧'], 65: ['Heavy rain', '🌧'],
    66: ['Freezing rain', '🌧'], 67: ['Freezing rain', '🌧'],
    71: ['Light snow', '❄'], 73: ['Moderate snow', '❄'], 75: ['Heavy snow', '❄'], 77: ['Snow grains', '❄'],
    80: ['Rain showers', '🌦'], 81: ['Rain showers', '🌧'], 82: ['Heavy showers', '⛈'],
    85: ['Snow showers', '🌨'], 86: ['Heavy snow showers', '🌨'],
    95: ['Thunderstorm', '⛈'], 96: ['Thunderstorm and hail', '⛈'], 99: ['Thunderstorm and hail', '⛈'],
  };
  let weather;

  function getUnit() {
    try {
      return localStorage.getItem(unitKey) === 'f' ? 'f' : 'c';
    } catch {
      return 'c';
    }
  }

  function displayTemp(celsius, unit) {
    if (!Number.isFinite(celsius)) return '—';
    const value = Math.round(unit === 'f' ? celsius * 9 / 5 + 32 : celsius);
    return value + (unit === 'f' ? '°F' : '°C');
  }

  function showWeather() {
    if (!weather) return;
    const current = weather.current;
    const [label, conditionIcon] = weatherCodes[current.weather_code] || ['Weather', '•'];
    const night = current.is_day === 0 && [0, 1, 2].includes(current.weather_code);
    icon.textContent = night ? '🌙' : conditionIcon;
    text.textContent = 'Delhi · ' + label;
    temp.textContent = displayTemp(current.temperature_2m, getUnit());
    temp.hidden = false;
  }

  async function load() {
    text.textContent = 'Delhi · Loading weather…';
    try {
      const params = new URLSearchParams({
        latitude: '28.6139',
        longitude: '77.2090',
        current: 'temperature_2m,is_day,weather_code',
        timezone: 'Asia/Kolkata',
      });
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params);
      if (!response.ok) throw new Error('Weather service unavailable');
      const data = await response.json();
      if (!data.current) throw new Error('Weather data missing');
      weather = data;
      showWeather();
    } catch {
      text.textContent = defaultText;
      temp.hidden = true;
    }
  }

  window.addEventListener('storage', event => {
    if (event.key === unitKey) showWeather();
  });
  load();
}
