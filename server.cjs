const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const port = Number(process.env.PORT || 4174);
const key = process.env.OPENWEATHER_API_KEY;
const cache = new Map();
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};

async function requestJson(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error('Weather provider returned ' + response.status);
  return response.json();
}
function send(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function cached(id, fn) {
  const existing = cache.get(id);
  if (existing && Date.now() - existing.time < 300000) return existing.data;
  const data = await fn();
  if (cache.size > 300) cache.clear();
  cache.set(id, {time:Date.now(), data});
  return data;
}
async function search(query) {
  if (key) {
    const url = new URL('https://api.openweathermap.org/geo/1.0/direct');
    url.search = new URLSearchParams({q:query,limit:'6',appid:key});
    const data = await requestJson(url);
    return data.map(p=>({name:p.name, country:p.country, admin1:p.state || '', latitude:p.lat, longitude:p.lon}));
  }
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({name:query,count:'6',language:'en',format:'json'});
  const data = await requestJson(url);
  return (data.results || []).map(p=>({name:p.name,country:p.country || p.country_code || '',admin1:p.admin1 || '',latitude:p.latitude,longitude:p.longitude}));
}
function openWeatherCode(id) {
  if(id===800) return 0;
  if(id===801) return 2;
  if(id>=802 && id<=804) return 3;
  if(id>=700 && id<800) return 45;
  if(id>=600 && id<700) return 73;
  if(id>=500 && id<600) return 63;
  if(id>=300 && id<400) return 53;
  if(id>=200 && id<300) return 95;
  return 3;
}
async function weather(lat, lon) {
  if (key) {
    const url = new URL('https://api.openweathermap.org/data/3.0/onecall');
    url.search = new URLSearchParams({lat,lon,appid:key,units:'metric',exclude:'minutely,alerts'});
    const d = await requestJson(url);
    const local = seconds => new Date((seconds + d.timezone_offset)*1000).toISOString().slice(0,16);
    const c = d.current;
    const hourly = {time:[],temperature_2m:[],weather_code:[],precipitation_probability:[]};
    for (const h of d.hourly) {
      hourly.time.push(local(h.dt)); hourly.temperature_2m.push(h.temp);
      hourly.weather_code.push(openWeatherCode(h.weather[0].id));
      hourly.precipitation_probability.push(Math.round((h.pop || 0)*100));
    }
    const daily = {time:[],temperature_2m_max:[],temperature_2m_min:[],weather_code:[],sunrise:[],sunset:[],uv_index_max:[],precipitation_probability_max:[]};
    for (const day of d.daily) {
      daily.time.push(local(day.dt).slice(0,10)); daily.temperature_2m_max.push(day.temp.max);
      daily.temperature_2m_min.push(day.temp.min); daily.weather_code.push(openWeatherCode(day.weather[0].id));
      daily.sunrise.push(day.sunrise ? local(day.sunrise) : null); daily.sunset.push(day.sunset ? local(day.sunset) : null);
      daily.uv_index_max.push(day.uvi); daily.precipitation_probability_max.push(Math.round((day.pop || 0)*100));
    }
    return {provider:'OpenWeather',timezone:d.timezone,current:{time:local(c.dt),temperature_2m:c.temp,apparent_temperature:c.feels_like,relative_humidity_2m:c.humidity,wind_speed_10m:c.wind_speed*3.6,wind_direction_10m:c.wind_deg,pressure_msl:c.pressure,cloud_cover:c.clouds,is_day:c.weather[0].icon.endsWith('d')?1:0,weather_code:openWeatherCode(c.weather[0].id)},hourly,daily};
  }
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({latitude:lat,longitude:lon,timezone:'auto',forecast_days:'7',
    current:'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m',
    hourly:'temperature_2m,weather_code,precipitation_probability',
    daily:'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max'});
  const data = await requestJson(url);
  return {...data,provider:'Open-Meteo'};
}
http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'http://localhost');
    if (req.method !== 'GET') return send(res,405,{error:'Method not allowed'});
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      if(q.length < 2 || q.length > 80) return send(res,400,{error:'Enter a city name.'});
      return send(res,200,await cached('search:'+q.toLowerCase(),()=>search(q)));
    }
    if (url.pathname === '/api/weather') {
      const rawLat=url.searchParams.get('lat'), rawLon=url.searchParams.get('lon');
      const lat=Number(rawLat), lon=Number(rawLon);
      if(rawLat===null || rawLon===null || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) return send(res,400,{error:'Invalid coordinates.'});
      return send(res,200,await cached('weather:'+lat.toFixed(3)+','+lon.toFixed(3),()=>weather(lat,lon)));
    }
    const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
    const file = path.resolve(root,name);
    if(!file.startsWith(root+path.sep) || !types[path.extname(file)]) {res.writeHead(404);res.end();return;}
    fs.readFile(file,(error,data)=>{
      if(error){res.writeHead(404);res.end();return;}
      res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-cache'});res.end(data);
    });
  } catch(error) {
    console.error('Weather request failed:',error.message);
    send(res,502,{error:'Weather service is temporarily unavailable. Please try again.'});
  }
}).listen(port,'127.0.0.1',()=>console.log('Weather dashboard at http://127.0.0.1:'+port));
