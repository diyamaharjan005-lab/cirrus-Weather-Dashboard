# Cirrus Weather

A responsive weather dashboard with city search, location lookup, hourly temperature trends, seven-day forecasts, and Celsius/Fahrenheit controls.

## Run locally

Install Node.js 20 or newer, then run `node server.cjs` from this folder. Open http://127.0.0.1:4174.

The default provider is Open-Meteo, which requires no API key for its public forecast endpoint. The server caches results for five minutes.

## Optional OpenWeather integration

Set the `OPENWEATHER_API_KEY` environment variable in the server process before starting it. The server then uses OpenWeather geocoding and One Call 3.0. One Call requires its own subscription and may incur usage charges. Check your provider's plan and usage limits first.

Keep the key on the server. Never add it to `app.js` or commit it to source control.

## Configuration

Set `PORT` to change the local port. The server binds to the loopback interface for local preview. A public deployment needs an appropriate hosting configuration, access controls, and rate limiting.
