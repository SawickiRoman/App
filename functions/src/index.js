const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

const owmApiKey = defineSecret('OWM_API_KEY');

exports.getWeather = onRequest(
  { region: 'europe-west3', secrets: [owmApiKey] },
  async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: 'lat and lon query params are required' });
      return;
    }

    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${owmApiKey.value()}&units=metric`,
    );

    if (!response.ok) {
      res.status(response.status).json({ error: 'openweathermap request failed' });
      return;
    }

    const payload = await response.json();
    const tempC = Number(payload?.main?.temp ?? 0);

    res.json({
      tempC,
      isHot: tempC >= 30,
    });
  },
);
