const $ = selector => document.querySelector(selector);
const cityInput = $('#city-search');
const resultsBox = $('#search-results');
const notice = $('#notice');
let unit = 'C';
let locationInfo = {name:'London',country:'United Kingdom',latitude:51.5072,longitude:-0.1276};
let weatherData = null;
let requestId = 0;
let searchId = 0;
let searchTimer;
try { unit = localStorage.getItem('cirrus-unit') === 'F' ? 'F' : 'C'; } catch {}

function kindFor(code) {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloud';
  if (code <= 48) return 'fog';
  if (code <= 57) return 'rain';
  if (code <= 67) return 'rain';
  if (code <= 77) return 'snow';
  if (code <= 82) return 'rain';
  if (code <= 86) return 'snow';
  return 'storm';
}
function conditionName(code) {
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorm';
}
function weatherIcon(code) {
  const kind = kindFor(code);
  const sun = '<g stroke="#efaa38" stroke-width="2" stroke-linecap="round"><path d="M16 2v3m0 22v3M2 16h3m22 0h3M6 6l2 2m16 16 2 2M6 26l2-2M24 8l2-2"/><circle cx="16" cy="16" r="7" fill="#ffd06a" stroke="#efaa38"/></g>';
  const cloud = '<path d="M8 24a5 5 0 0 1-.7-10 7.5 7.5 0 0 1 14-2 6 6 0 0 1 1.2 12Z" fill="#c6dff1" stroke="#7daacb" stroke-width="1.4" stroke-linejoin="round"/>';
  let content = kind === 'clear' ? sun : kind === 'partly' ? '<g transform="translate(7 -2) scale(.8)">' + sun + '</g>' + cloud : cloud;
  if (kind === 'rain' || kind === 'storm') content += '<path d="m10 26-2 4m9-4-2 4m9-4-2 4" stroke="#438cda" stroke-width="2" stroke-linecap="round"/>';
  if (kind === 'snow') content += '<g fill="#75b0e0"><circle cx="10" cy="28" r="1.7"/><circle cx="17" cy="30" r="1.7"/><circle cx="24" cy="27" r="1.7"/></g>';
  if (kind === 'fog') content += '<path d="M6 27h20m-17 4h14" stroke="#8eacc4" stroke-width="1.7" stroke-linecap="round"/>';
  if (kind === 'storm') content += '<path d="m18 20-5 7h4l-2 5 8-9h-5l2-3Z" fill="#ffc451"/>';
  return '<svg class="weather-icon" viewBox="0 0 32 34" aria-hidden="true">' + content + '</svg>';
}
const convert = c => unit === 'F' ? c*9/5+32 : c;
const temp = c => Number.isFinite(c) ? Math.round(convert(c)) + '°' : '—';
function dateLabel(date, options) {
  if (!date) return '—';
  const parsed = new Date(date.slice(0,10) + 'T12:00:00Z');
  return new Intl.DateTimeFormat('en', {...options,timeZone:'UTC'}).format(parsed);
}
function hourLabel(time) {
  if (!time) return '—';
  const h = Number(time.slice(11,13));
  const m = time.slice(14,16);
  return (h%12 || 12) + (m && m !== '00' ? ':' + m : '') + (h<12 ? ' AM' : ' PM');
}
function compactHour(time) {
  return hourLabel(time).replace(' ', '');
}
function locationLabel(place) {
  return [...new Set([place.name, place.country].filter(Boolean))].join(', ');
}
async function getJSON(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
function showNotice(message, retry=false) {
  notice.replaceChildren(document.createTextNode(message));
  notice.hidden = false;
  if (retry) {
    const button = document.createElement('button');
    button.textContent = ' Retry';
    button.addEventListener('click', () => loadWeather(locationInfo));
    notice.append(button);
  }
}
async function loadWeather(place) {
  const id = ++requestId;
  closeResults();
  locationInfo = place;
  $('#location-name').textContent = locationLabel(place);
  notice.hidden = true;
  $('#updated').textContent = 'Updating…';
  if (!weatherData) $('#condition').textContent = 'Loading weather';
  try {
    const data = await getJSON('/api/weather?lat=' + encodeURIComponent(place.latitude) + '&lon=' + encodeURIComponent(place.longitude));
    if (id !== requestId) return;
    weatherData = data;
    renderWeather();
  } catch(error) {
    if (id !== requestId) return;
    weatherData = null;
    $('#current-temp').textContent = '—°';
    $('#condition').textContent = 'Weather unavailable';
    $('#feels-like').textContent = 'Try again to update conditions.';
    $('#chart').innerHTML = '<div class="chart-placeholder">Forecast unavailable</div>';
    $('#hourly-list').replaceChildren(); $('#forecast-grid').replaceChildren(); $('#details-grid').replaceChildren();
    $('#updated').textContent = 'Unavailable';
    showNotice(error.message || 'Could not connect to the weather service.', true);
  }
}
function drawChart(times, values) {
  const w=360, h=130, left=28, right=10, top=17, bottom=23;
  const min=Math.min(...values)-2, max=Math.max(...values)+2;
  const points=values.map((value,i)=>[left+i/(values.length-1)*(w-left-right),top+(max-value)/(max-min)*(h-top-bottom)]);
  let line='M'+points[0][0].toFixed(1)+' '+points[0][1].toFixed(1);
  for(let i=1;i<points.length;i++) {
    const a=points[i-1], b=points[i], mid=(a[0]+b[0])/2;
    line+=' C'+mid.toFixed(1)+' '+a[1].toFixed(1)+' '+mid.toFixed(1)+' '+b[1].toFixed(1)+' '+b[0].toFixed(1)+' '+b[1].toFixed(1);
  }
  const base=h-bottom;
  let svg='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Temperature trend for the next 24 hours"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4d9ce9" stop-opacity=".28"/><stop offset="1" stop-color="#4d9ce9" stop-opacity=".02"/></linearGradient></defs>';
  for(let i=0;i<3;i++){
    const y=top+i*(base-top)/2, value=max-i*(max-min)/2;
    svg+='<path d="M'+left+' '+y+' H'+(w-right)+'" stroke="#e4ebf3" stroke-dasharray="3 4"/><text x="0" y="'+(y+4)+'" fill="#74869b" font-size="10">'+temp(value)+'</text>';
  }
  svg+='<path d="'+line+' L'+points[points.length-1][0]+' '+base+' L'+left+' '+base+' Z" fill="url(#chart-fill)"/><path d="'+line+'" fill="none" stroke="#3286d9" stroke-width="2.6" stroke-linecap="round"/>';
  [0,6,12,18,values.length-1].forEach((index,n)=>{
    if(!points[index]) return;
    const p=points[index];
    svg+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.3" fill="#fff" stroke="#3286d9" stroke-width="2"/>';
    svg+='<text x="'+p[0]+'" y="'+(h-3)+'" text-anchor="'+(n===0?'start':n===4?'end':'middle')+'" fill="#6a7d94" font-size="10">'+(n===0?'Now':compactHour(times[index]))+'</text>';
  });
  $('#chart').innerHTML=svg+'</svg>';
}
const detailPaths = {
  drop:'<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/>',
  wind:'<path d="M3 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 16h7a3 3 0 1 1-3 3"/>',
  pressure:'<path d="M4 19a9 9 0 1 1 16 0Z"/><path d="m12 14 5-6"/><circle cx="12" cy="14" r="1.5"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  rise:'<path d="M2 18h20M5 15a7 7 0 0 1 14 0M12 2v5m-2-3 2-2 2 2M3 11l2 2m14 0 2-2"/>',
  set:'<path d="M2 18h20M5 15a7 7 0 0 1 14 0M12 2v5m-2-2 2 2 2-2M3 11l2 2m14 0 2-2"/>',
  cloud:'<path d="M6 18a5 5 0 0 1-.5-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8Z"/>',
  rain:'<path d="M6 14a5 5 0 0 1-.5-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8ZM8 17l-2 4m7-4-2 4m7-4-2 4"/>'
};
function addDetail(label,value,icon) {
  const card=document.createElement('article'); card.className='detail-card';
  card.innerHTML='<span class="detail-icon" aria-hidden="true"><svg viewBox="0 0 24 24">'+detailPaths[icon]+'</svg></span><div><small></small><strong></strong></div>';
  card.querySelector('small').textContent=label;
  card.querySelector('strong').textContent=value;
  $('#details-grid').append(card);
}
function renderWeather() {
  if (!weatherData) return;
  const {current:c,hourly:h,daily:d} = weatherData;
  $('#current-temp').textContent=temp(c.temperature_2m);
  $('#condition').textContent=conditionName(c.weather_code);
  $('#feels-like').textContent='Feels like '+temp(c.apparent_temperature);
  $('#current-card').dataset.kind=kindFor(c.weather_code);
  $('#current-card').dataset.night=String(!c.is_day);
  $('#heading-date').textContent=dateLabel(c.time,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+locationInfo.name;
  $('#updated').textContent='Updated '+hourLabel(c.time)+' local';
  $('#attribution').textContent=weatherData.provider;
  $('#attribution').href=weatherData.provider==='OpenWeather'?'https://openweathermap.org/':'https://open-meteo.com/';
  let start=h.time.findIndex(t=>t.slice(0,13)===c.time.slice(0,13));
  if(start<0) start=0;
  const times=h.time.slice(start,start+24), values=h.temperature_2m.slice(start,start+24);
  if(values.length>1) drawChart(times,values);
  const hourlyList=$('#hourly-list'); hourlyList.replaceChildren();
  [0,6,12,18].forEach(offset=>{
    const i=start+offset;
    if(!h.time[i]) return;
    const item=document.createElement('div');item.className='hourly-item';
    item.innerHTML='<span>'+(offset===0?'Now':compactHour(h.time[i]))+'</span>'+weatherIcon(h.weather_code[i])+'<strong>'+temp(h.temperature_2m[i])+'</strong>';
    hourlyList.append(item);
  });
  const forecast=$('#forecast-grid'); forecast.replaceChildren();
  d.time.slice(0,7).forEach((day,i)=>{
    const card=document.createElement('article');card.className='forecast-card';
    card.innerHTML='<span class="forecast-day">'+(i===0?'Today':dateLabel(day,{weekday:'short'}))+'</span><span class="forecast-date">'+dateLabel(day,{month:'short',day:'numeric'})+'</span>'+weatherIcon(d.weather_code[i])+'<div class="forecast-temps">'+temp(d.temperature_2m_max[i])+' <span>'+temp(d.temperature_2m_min[i])+'</span></div><span class="rain-chance">☂ '+(d.precipitation_probability_max[i] ?? 0)+'%</span>';
    forecast.append(card);
  });
  $('#details-grid').replaceChildren();
  addDetail('Humidity',Math.round(c.relative_humidity_2m)+'%','drop');
  const wind=unit==='F'?c.wind_speed_10m/1.609344:c.wind_speed_10m;
  const direction=['N','NE','E','SE','S','SW','W','NW'][Math.round(c.wind_direction_10m/45)%8];
  addDetail('Wind',Math.round(wind)+(unit==='F'?' mph':' km/h')+' '+direction,'wind');
  addDetail('Pressure',Math.round(c.pressure_msl)+' hPa','pressure');
  addDetail('UV index · peak',Number(d.uv_index_max[0]).toFixed(1),'sun');
  addDetail('Sunrise',hourLabel(d.sunrise[0]),'rise');
  addDetail('Sunset',hourLabel(d.sunset[0]),'set');
  addDetail('Cloud cover',Math.round(c.cloud_cover)+'%','cloud');
  addDetail('Rain chance',Math.round(h.precipitation_probability[start] || 0)+'%','rain');
}
function setUnit(next) {
  unit=next;
  try {localStorage.setItem('cirrus-unit',unit);} catch {}
  ['C','F'].forEach(u=>{
    const button=$('#unit-'+u.toLowerCase());
    button.classList.toggle('selected',u===unit);
    button.setAttribute('aria-pressed',String(u===unit));
  });
  renderWeather();
}
$('#unit-c').addEventListener('click',()=>setUnit('C'));
$('#unit-f').addEventListener('click',()=>setUnit('F'));
function closeResults() {
  resultsBox.hidden=true;
  cityInput.setAttribute('aria-expanded','false');
}
function searchMessage(message) {
  resultsBox.replaceChildren();
  const p=document.createElement('div');p.className='search-message';p.textContent=message;
  resultsBox.append(p);resultsBox.hidden=false;cityInput.setAttribute('aria-expanded','true');
}
async function searchCities(query, selectFirst=false) {
  const id=++searchId;
  if(query.length<2) {closeResults();return;}
  searchMessage('Searching…');
  try {
    const places=await getJSON('/api/search?q='+encodeURIComponent(query));
    if(id!==searchId) return;
    if(!places.length) {searchMessage('No cities found. Try another name.');return;}
    if(selectFirst) {cityInput.value='';loadWeather(places[0]);return;}
    resultsBox.replaceChildren();
    places.forEach(place=>{
      const button=document.createElement('button');button.type='button';
      button.textContent=place.name;
      const sub=document.createElement('small');sub.textContent=[place.admin1,place.country].filter(Boolean).join(', ');
      button.append(sub);
      button.addEventListener('click',()=>{++searchId;cityInput.value='';loadWeather(place);});
      resultsBox.append(button);
    });
    resultsBox.hidden=false;cityInput.setAttribute('aria-expanded','true');
  } catch(error) {if(id===searchId) searchMessage('Search unavailable. Please try again.');}
}
cityInput.addEventListener('input',()=>{
  clearTimeout(searchTimer);++searchId;
  const q=cityInput.value.trim();
  if(q.length<2) {closeResults();return;}
  searchTimer=setTimeout(()=>searchCities(q),300);
});
$('#search-form').addEventListener('submit',event=>{
  event.preventDefault();clearTimeout(searchTimer);
  searchCities(cityInput.value.trim(),true);
});
document.addEventListener('click',event=>{
  if(!event.target.closest('.search-wrap')) {++searchId;closeResults();}
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape') {++searchId;closeResults();cityInput.focus();}
  if(event.key==='ArrowDown' && document.activeElement===cityInput && !resultsBox.hidden) {
    const first=resultsBox.querySelector('button');if(first){event.preventDefault();first.focus();}
  }
});
$('#locate').addEventListener('click',()=>{
  if(!navigator.geolocation) {showNotice('Location is unavailable in this browser. Search for a city instead.');return;}
  showNotice('Requesting your location…');
  navigator.geolocation.getCurrentPosition(position=>{
    loadWeather({name:'Current location',country:'',latitude:position.coords.latitude,longitude:position.coords.longitude});
  },()=>showNotice('Location access was unavailable. Search for a city instead.'),{timeout:10000});
});
setUnit(unit);
loadWeather(locationInfo);
