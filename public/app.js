'use strict';

(() => {
  // ---------------------------------------------------------------------------
  // Storage & preferences
  // ---------------------------------------------------------------------------
  const PREFS_KEY = 'weather_prefs_v3';
  const CITY_KEY = 'weather_city_v1';
  const CACHE_KEY = 'weather_cache_v1';
  const SESSION_KEY = 'weather_session_v3';
  const DEVICE_KEY = 'weather_device_v3';
  const SERVER_KEY = 'weather_server_v3';
  const FRIEND_CODE_KEY = 'weather_friend_code_v1';
  const NAME_KEY = 'weather_name_v1';
  let friendCode = localStorage.getItem(FRIEND_CODE_KEY) || '';
  let apiBase = localStorage.getItem(SERVER_KEY) || 'https://weather-relay.kurtdanielrobinion.workers.dev';
  const NATIVE_APP = !!(window.weatherDesktop ||
    (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()));

  let deviceId = localStorage.getItem(DEVICE_KEY);
  if (!deviceId) {
    deviceId = Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, deviceId);
  }

  const DEFAULT_PATTERN = ['settings', 'settings', 'settings', 'profile'];
  const DEFAULT_PREFS = {
    unit: 'C',
    wind: 'kmh',
    alerts: true,
    dark: false,
    pattern: DEFAULT_PATTERN.slice(),
    autoCover: true,
    idleSec: 90,
    keepDays: 90,
    weatherNotify: true
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ }
  }

  let prefs = Object.assign({}, DEFAULT_PREFS, readJson(PREFS_KEY, {}));
  if (!Array.isArray(prefs.pattern) || !prefs.pattern.length) prefs.pattern = DEFAULT_PATTERN.slice();
  let session = readJson(SESSION_KEY, null);
  let city = readJson(CITY_KEY, {
    name: 'Marilao', admin1: 'Central Luzon', country: 'Philippines',
    latitude: 14.7697, longitude: 120.9519
  });
  let weatherCache = readJson(CACHE_KEY, null);

  const $ = (id) => document.getElementById(id);
  const el = {
    weather: $('weather'), chat: $('chat'), gate: $('gate'), room: $('room'),
    cityName: $('cityName'), cityBtn: $('cityBtn'), refreshBtn: $('refreshBtn'),
    settingsBtn: $('settingsBtn'), profileBtn: $('profileBtn'),
    searchPop: $('searchPop'), settingsPop: $('settingsPop'), profilePop: $('profilePop'),
    citySearchInput: $('citySearchInput'), searchResults: $('searchResults'),
    wUnit: $('wUnit'), wWind: $('wWind'), wAlerts: $('wAlerts'), wDark: $('wDark'), wSyncBtn: $('wSyncBtn'),
    wIcon: $('wIcon'), wTemp: $('wTemp'), wCond: $('wCond'), wMeta: $('wMeta'), wUpdated: $('wUpdated'),
    hourly: $('hourly'), daily: $('daily'),
    tRain: $('tRain'), tRainSub: $('tRainSub'), tHum: $('tHum'), tHumSub: $('tHumSub'),
    tWind: $('tWind'), tWindSub: $('tWindSub'), tUv: $('tUv'), tUvSub: $('tUvSub'),
    tSunrise: $('tSunrise'), tSunset: $('tSunset'), tPressure: $('tPressure'),
    roomInput: $('roomInput'), passInput: $('passInput'), nameInput: $('nameInput'),
    gateError: $('gateError'), joinBtn: $('joinBtn'), createBtn: $('createBtn'),
    friendCodeText: $('friendCodeText'), createFriendBtn: $('createFriendBtn'), copyFriendBtn: $('copyFriendBtn'),
    friendInput: $('friendInput'), addFriendBtn: $('addFriendBtn'),
    chatStatus: $('chatStatus'), messages: $('messages'), composer: $('composer'), msgInput: $('msgInput'), scrollDownBtn: $('scrollDownBtn'), scrollDownCount: $('scrollDownCount'),
    coverBtn: $('coverBtn'), chatMenuBtn: $('chatMenuBtn'), optionsSheet: $('optionsSheet'),
    voiceCallBtn: $('voiceCallBtn'), videoCallBtn: $('videoCallBtn'), callOverlay: $('callOverlay'),
    remoteVideo: $('remoteVideo'), localVideo: $('localVideo'), callPeer: $('callPeer'), callStatus: $('callStatus'), callAvatar: $('callAvatar'), callModeLabel: $('callModeLabel'),
    callAcceptBtn: $('callAcceptBtn'), callDeclineBtn: $('callDeclineBtn'), callHangupBtn: $('callHangupBtn'),
    callMuteBtn: $('callMuteBtn'), callCamBtn: $('callCamBtn'),
    closeOptions: $('closeOptions'), sheetRoom: $('sheetRoom'), appVersion: $('appVersion'), optFriendCode: $('optFriendCode'), optCopyFriendBtn: $('optCopyFriendBtn'), renameInput: $('renameInput'),
    saveName: $('saveName'), patternSteps: $('patternSteps'), resetPattern: $('resetPattern'),
    setAutoCover: $('setAutoCover'), setIdle: $('setIdle'), copyInvite: $('copyInvite'), wipeBtn: $('wipeBtn'),
    attachBtn: $('attachBtn'), imageInput: $('imageInput'), micBtn: $('micBtn'), recBar: $('recBar'), recTime: $('recTime'), recCancelBtn: $('recCancelBtn'), recSendBtn: $('recSendBtn'), sendBtn: $('sendBtn'), replyBar: $('replyBar'), replyWho: $('replyWho'), replyPreview: $('replyPreview'), replyCancelBtn: $('replyCancelBtn'), reactTray: $('reactTray'), typingBar: $('typingBar'), typingWho: $('typingWho'), lightbox: $('lightbox'), lightboxImg: $('lightboxImg'),
    closeLightbox: $('closeLightbox'), storageInfo: $('storageInfo'), setKeepDays: $('setKeepDays'),
    pruneBtn: $('pruneBtn'), serverUrlInput: $('serverUrlInput'), saveServerUrl: $('saveServerUrl'),
    desktopServerWrap: $('desktopServerWrap'), desktopServerInput: $('desktopServerInput'),
    enableAlerts: $('enableAlerts'), setWeatherNotify: $('setWeatherNotify'), testAlert: $('testAlert'),
    toast: $('toast')
  };

  function savePrefs() { writeJson(PREFS_KEY, prefs); }
  const APP_VERSION = '2027.01.01-push';
  if (el.appVersion) el.appVersion.textContent = 'Version ' + APP_VERSION;
  function saveSession() { writeJson(SESSION_KEY, session); }
  let toastTimer = null;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2600);
  }

  // ---------------------------------------------------------------------------
  // Live weather (Open-Meteo, no API key)
  // ---------------------------------------------------------------------------
  const WMO = {
    0: ['Clear sky', 'sun'], 1: ['Mainly clear', 'sun'], 2: ['Partly cloudy', 'partly'],
    3: ['Overcast', 'cloud'], 45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
    51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'],
    56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'],
    61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
    80: ['Rain showers', 'rain'], 81: ['Rain showers', 'rain'], 82: ['Violent showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
    95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm', 'storm'], 99: ['Thunderstorm', 'storm']
  };
  function codeInfo(code) { return WMO[code] || ['Partly cloudy', 'partly']; }

  function iconSvg(kind) {
    const sun = '<circle cx="16" cy="16" r="6" fill="#ffd15c"/>';
    const rays = '<g stroke="#ffd15c" stroke-width="2" stroke-linecap="round"><path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M24.5 7.5l-2 2M9.5 22.5l-2 2"/></g>';
    const cloud = '<path d="M9 25h14a5 5 0 0 0 .4-9.98A7 7 0 0 0 10 13.2 5.9 5.9 0 0 0 9 25z" fill="#fff"/>';
    const rain = '<g stroke="#7cc4ff" stroke-width="2" stroke-linecap="round"><path d="M11 27l-1 3M16 27l-1 3M21 27l-1 3"/></g>';
    const snow = '<g fill="#fff"><circle cx="11" cy="29" r="1.5"/><circle cx="16" cy="29" r="1.5"/><circle cx="21" cy="29" r="1.5"/></g>';
    const bolt = '<path d="M17 24l-4 5h3l-1 4 5-6h-3l1-3z" fill="#ffd15c"/>';
    if (kind === 'sun') return '<svg viewBox="0 0 32 32">' + rays + sun + '</svg>';
    if (kind === 'partly') return '<svg viewBox="0 0 32 32">' + rays + '<circle cx="12" cy="12" r="5" fill="#ffd15c"/>' + cloud + '</svg>';
    if (kind === 'rain') return '<svg viewBox="0 0 32 32">' + cloud + rain + '</svg>';
    if (kind === 'storm') return '<svg viewBox="0 0 32 32">' + cloud + bolt + rain + '</svg>';
    if (kind === 'snow') return '<svg viewBox="0 0 32 32">' + cloud + snow + '</svg>';
    if (kind === 'fog') return '<svg viewBox="0 0 32 32">' + cloud + '<g stroke="#cfe0f0" stroke-width="2" stroke-linecap="round"><path d="M8 28h16M10 31h12"/></g></svg>';
    return '<svg viewBox="0 0 32 32">' + cloud + '</svg>';
  }
  function toTemp(c) {
    if (c === null || c === undefined || isNaN(c)) return '--°';
    return Math.round(prefs.unit === 'F' ? c * 9 / 5 + 32 : c) + '°';
  }
  function toWind(kmh) {
    if (kmh === null || kmh === undefined || isNaN(kmh)) return '--';
    const v = prefs.wind === 'mph' ? Math.round(kmh * 0.621371) : Math.round(kmh);
    return v + ' ' + (prefs.wind === 'mph' ? 'mph' : 'km/h');
  }
  function timeStr(iso) {
    if (!iso) return '--:--';
    const d = new Date(iso.length === 16 ? iso + ':00' : iso);
    if (isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  function dayStr(iso, i) {
    if (i === 0) return 'Today';
    const d = new Date(iso + 'T12:00:00');
    return isNaN(d.getTime()) ? 'Day ' + i : d.toLocaleDateString([], { weekday: 'short' });
  }

  function renderWeather() {
    const c = weatherCache && weatherCache.data;
    el.cityName.textContent = city.name || 'My location';
    el.wUnit.value = prefs.unit; el.wWind.value = prefs.wind;
    el.wAlerts.checked = !!prefs.alerts; el.wDark.checked = !!prefs.dark;
    document.documentElement.setAttribute('data-theme', prefs.dark ? 'dark' : 'light');
    if (!c || !c.current) return;
    const cur = c.current;
    const info = codeInfo(cur.weather_code);
    el.wIcon.innerHTML = iconSvg(info[1]);
    el.wTemp.textContent = toTemp(cur.temperature_2m);
    el.wCond.textContent = info[0];
    const d0 = c.daily || {};
    el.wMeta.textContent = 'Feels like ' + toTemp(cur.apparent_temperature) +
      ' · H: ' + toTemp((d0.temperature_2m_max || [])[0]) +
      ' L: ' + toTemp((d0.temperature_2m_min || [])[0]);
    const age = weatherCache ? Math.round((Date.now() - weatherCache.ts) / 60000) : -1;
    el.wUpdated.textContent = !navigator.onLine
      ? 'Offline · last updated ' + (age >= 0 ? age + ' min ago' : 'earlier')
      : (age >= 0 && age < 2 ? 'Updated just now' : 'Updated ' + (age >= 0 ? age + ' min ago' : 'recently'));

    el.hourly.innerHTML = '';
    const h = c.hourly || {};
    const start = Math.max(0, (h.time || []).findIndex((t) => t >= (cur.time || '')));
    for (let i = start; i < Math.min(start + 12, (h.time || []).length); i++) {
      const item = document.createElement('div');
      item.className = 'hour-item';
      const prob = (h.precipitation_probability || [])[i] || 0;
      item.innerHTML = '<div class="h-time">' + (i === start ? 'Now' : timeStr(h.time[i])) + '</div>' +
        iconSvg(codeInfo((h.weather_code || [])[i])[1]) +
        '<div>' + toTemp((h.temperature_2m || [])[i]) + '</div>' +
        (prob >= 10 ? '<div class="h-rain">' + prob + '%</div>' : '<div class="h-rain">&nbsp;</div>');
      el.hourly.appendChild(item);
    }
    el.daily.innerHTML = '';
    for (let i = 0; i < Math.min(7, (d0.time || []).length); i++) {
      const row = document.createElement('div');
      row.className = 'daily-item';
      const rain = (d0.precipitation_probability_max || [])[i] || 0;
      row.innerHTML = '<div>' + dayStr(d0.time[i], i) + '</div>' +
        iconSvg(codeInfo((d0.weather_code || [])[i])[1]) +
        '<div class="d-rain">' + (rain >= 10 ? rain + '%' : '') + '</div>' +
        '<div class="d-lo">' + toTemp((d0.temperature_2m_min || [])[i]) + '</div>' +
        '<div class="d-hi">' + toTemp((d0.temperature_2m_max || [])[i]) + '</div>';
      el.daily.appendChild(row);
    }
    el.tRain.textContent = ((d0.precipitation_probability_max || [])[0] || 0) + '%';
    el.tRainSub.textContent = 'Today';
    el.tHum.textContent = (cur.relative_humidity_2m != null ? cur.relative_humidity_2m : '--') + '%';
    el.tHumSub.textContent = 'Now';
    el.tWind.textContent = toWind(cur.wind_speed_10m);
    el.tWindSub.textContent = 'Current wind';
    const uv = (d0.uv_index_max || [])[0];
    el.tUv.textContent = uv != null ? String(Math.round(uv)) : '--';
    el.tUvSub.textContent = uv == null ? 'Today' : (uv >= 8 ? 'Very high' : uv >= 6 ? 'High' : uv >= 3 ? 'Moderate' : 'Low');
    el.tSunrise.textContent = timeStr((d0.sunrise || [])[0]);
    el.tSunset.textContent = timeStr((d0.sunset || [])[0]);
    el.tPressure.textContent = cur.surface_pressure != null ? String(Math.round(cur.surface_pressure)) : '1010';
  }

  function fallbackWeather() {
    weatherCache = { ts: Date.now(), city, data: {
      current: { time: new Date().toISOString().slice(0,16), temperature_2m: 29, apparent_temperature: 33,
        relative_humidity_2m: 74, weather_code: 2, wind_speed_10m: 11, surface_pressure: 1009 },
      hourly: { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [] },
      daily: { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], weather_code: [], uv_index_max: [], sunrise: [], sunset: [] }
    }};
  }
  async function fetchWeather() {
    if (!navigator.onLine) { renderWeather(); return; }
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(city.latitude) +
      '&longitude=' + encodeURIComponent(city.longitude) +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,surface_pressure,time' +
      '&hourly=temperature_2m,precipitation_probability,weather_code,time' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset,time' +
      '&timezone=auto&forecast_days=7';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('weather status ' + res.status);
      const data = await res.json();
      if (!data || !data.current) throw new Error('bad weather data');
      weatherCache = { data, city, ts: Date.now() };
      writeJson(CACHE_KEY, weatherCache);
      renderWeather();
    } catch {
      if (!weatherCache) fallbackWeather();
      renderWeather();
    }
  }

  let searchTimer = null;
  async function searchCities(q) {
    if (!q || q.length < 2) { el.searchResults.innerHTML = '<p class="empty-hint">Type at least 2 letters</p>'; return; }
    try {
      const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=en&format=json';
      const res = await fetch(url);
      const data = await res.json();
      const list = data.results || [];
      el.searchResults.innerHTML = '';
      if (!list.length) { el.searchResults.innerHTML = '<p class="empty-hint">No cities found</p>'; return; }
      list.forEach((r) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'search-item';
        b.innerHTML = '<div>' + r.name + '</div><small>' + [r.admin1, r.country].filter(Boolean).join(', ') + '</small>';
        b.addEventListener('click', () => {
          city = { name: r.name, admin1: r.admin1, country: r.country, latitude: r.latitude, longitude: r.longitude };
          writeJson(CITY_KEY, city);
          closePopovers();
          fetchWeather();
        });
        el.searchResults.appendChild(b);
      });
    } catch {
      el.searchResults.innerHTML = '<p class="empty-hint">Search unavailable offline</p>';
    }
  }

  // ---------------------------------------------------------------------------
  // Weather-disguised notifications
  // ---------------------------------------------------------------------------
  function weatherAlertText(seed) {
    const c = (weatherCache && weatherCache.data) || { current: {}, daily: {} };
    const cur = c.current || {};
    const d0 = c.daily || {};
    const name = (city && city.name) || 'your area';
    const cond = codeInfo(cur.weather_code)[0].toLowerCase();
    const t = toTemp(cur.temperature_2m);
    const feels = toTemp(cur.apparent_temperature);
    const rain = (d0.precipitation_probability_max || [])[0] || 20;
    const hum = cur.relative_humidity_2m != null ? cur.relative_humidity_2m : 74;
    const wind = toWind(cur.wind_speed_10m != null ? cur.wind_speed_10m : 11);
    const uv = Math.round((d0.uv_index_max || [])[0] || 5);
    const hi = toTemp((d0.temperature_2m_max || [])[0] || 31);
    const lo = toTemp((d0.temperature_2m_min || [])[0] || 25);
    const lines = [
      'It is currently ' + t + ' and ' + cond + ' in ' + name + '.',
      'There is a ' + rain + '% chance of rain in ' + name + ' today.',
      'Feels like ' + feels + ' with ' + hum + '% humidity right now.',
      'Winds at ' + wind + '. ' + (rain >= 50 ? 'Showers likely later.' : 'Clear conditions ahead.'),
      'UV index is ' + uv + '. ' + (uv >= 6 ? 'Stay hydrated out there.' : 'A pleasant day outside.'),
      'Today in ' + name + ': high ' + hi + ', low ' + lo + '. ' + cond + '.',
      'Weather update for ' + name + ': ' + hum + '% humidity, ' + wind + ' wind.'
    ];
    return { title: 'Weather · ' + name, body: lines[Math.abs(seed || 1) % lines.length] };
  }
  function localNotificationPlugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
  }
  let notifyChannelPromise = null;
  function ensureNotifyChannel(plugin) {
    if (!plugin || typeof plugin.createChannel !== 'function') return Promise.resolve();
    if (!notifyChannelPromise) {
      notifyChannelPromise = plugin.createChannel({
        id: 'weather-alerts', name: 'Weather alerts', description: 'Weather notifications',
        importance: 4, visibility: 1, vibration: true, lights: false
      }).catch(() => null);
    }
    return notifyChannelPromise;
  }
  async function showWeatherAlert(seed) {
    if (!prefs.weatherNotify || !prefs.alerts) return;
    const msg = weatherAlertText(seed);
    try {
      const plugin = localNotificationPlugin();
      if (plugin && typeof plugin.schedule === 'function') {
        if (typeof plugin.checkPermissions === 'function') {
          const st = await plugin.checkPermissions();
          if (st && st.display && st.display !== 'granted') return; // needs the Enable button (user gesture)
        }
        await ensureNotifyChannel(plugin);
        await plugin.schedule({ notifications: [{
          id: 1000 + (Math.abs(seed || 1) % 90000),
          title: msg.title, body: msg.body, channelId: 'weather-alerts',
          schedule: { at: new Date(Date.now() + 500), allowWhileIdle: true }
        }] });
        return;
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(msg.title, { body: msg.body, icon: 'icon-192.png', tag: 'weather-' + (seed || 0) });
      }
    } catch (e) { try { console.warn('Weather alert failed', e); } catch { /* ignore */ } }
  }
  async function requestAlertPermission(silent) {
    try {
      const plugin = localNotificationPlugin();
      if (plugin) {
        if (typeof plugin.checkPermissions === 'function') {
          const st = await plugin.checkPermissions();
          if (st && st.display === 'granted') {
            await ensureNotifyChannel(plugin);
            if (!silent) toast('Weather alerts enabled');
            return true;
          }
        }
        if (typeof plugin.requestPermissions === 'function') {
          const st2 = await plugin.requestPermissions();
          const granted = !st2 || !st2.display || st2.display === 'granted';
          if (granted) await ensureNotifyChannel(plugin);
          if (!silent) toast(granted ? 'Weather alerts enabled' : 'Notifications blocked — enable them in Android Settings > Apps > Weather > Notifications');
          return granted;
        }
        await ensureNotifyChannel(plugin);
        if (!silent) toast('Weather alerts enabled');
        return true;
      }
      if ('Notification' in window) {
        const p = await Notification.requestPermission();
        if (!silent) toast(p === 'granted' ? 'Weather alerts enabled' : 'Notifications not allowed');
        return p === 'granted';
      }
      if (!silent) toast('Notifications not supported here');
      return false;
    } catch { if (!silent) toast('Could not enable alerts'); return false; }
  }

  // ---------------------------------------------------------------------------
  // Popovers
  // ---------------------------------------------------------------------------
  const popovers = [el.searchPop, el.settingsPop, el.profilePop];
  function setAria(btn, open) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  function closePopovers(except) {
    for (const p of popovers) if (p !== except) p.classList.add('hidden');
    setAria(el.cityBtn, except === el.searchPop);
    setAria(el.settingsBtn, except === el.settingsPop);
    setAria(el.profileBtn, except === el.profilePop);
  }
  function togglePopover(pop, btn) {
    const isOpen = !pop.classList.contains('hidden');
    closePopovers();
    if (!isOpen) { pop.classList.remove('hidden'); setAria(btn, true); }
  }
  el.cityBtn.addEventListener('click', () => togglePopover(el.searchPop, el.cityBtn));
  // Settings/Profile menus open on LONG-PRESS only: quick taps on these
  // buttons are the secret unlock sequence and must never flash menus.
  function longPressToggle(btn, pop) {
    let timer = null;
    const clear = () => { clearTimeout(timer); timer = null; };
    btn.addEventListener('pointerdown', () => {
      clear();
      timer = setTimeout(() => {
        togglePopover(pop, btn);
        // Swallow the click that follows finger-release, otherwise it bubbles
        // to the weather screen and instantly closes the menu we just opened.
        const suppress = (e) => { e.stopPropagation(); btn.removeEventListener('click', suppress, true); };
        btn.addEventListener('click', suppress, true);
        setTimeout(() => btn.removeEventListener('click', suppress, true), 1500);
      }, 550);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, clear));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  longPressToggle(el.settingsBtn, el.settingsPop);
  longPressToggle(el.profileBtn, el.profilePop);
  el.refreshBtn.addEventListener('click', () => { closePopovers(); toast('Updating weather…'); fetchWeather(); });
  el.wSyncBtn.addEventListener('click', () => toast('Sign-in is currently unavailable.'));
  el.citySearchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => searchCities(el.citySearchInput.value.trim()), 350);
  });

  function applyPrefs() {
    el.setAutoCover.checked = !!prefs.autoCover;
    el.setIdle.value = String(prefs.idleSec);
    el.setKeepDays.value = String(prefs.keepDays);
    el.setWeatherNotify.checked = !!prefs.weatherNotify;
    renderWeather();
  }
  for (const [input, key] of [[el.wUnit, 'unit'], [el.wWind, 'wind'], [el.wAlerts, 'alerts'], [el.wDark, 'dark']]) {
    input.addEventListener('change', () => {
      prefs[key] = input.value !== undefined ? input.value : input.checked;
      savePrefs();
      renderWeather();
    });
  }
  applyPrefs();
  if (!weatherCache) fallbackWeather();
  renderWeather();
  fetchWeather();
  setInterval(fetchWeather, 20 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fetchWeather(); });
  document.addEventListener('keydown', (e) => {
    if (chatOpen) {
      if (e.key === 'Escape') { if (vpOpen()) closeVideoPlayer(); else if (cameraOpen) closeCamera(); else if (galleryOpen) closeMediaSheet(); else if (!el.optionsSheet.classList.contains('hidden')) closeOptions(); else if (chatSearchOpen) closeChatSearch(); else lockChat(); }
      return;
    }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Escape') closePopovers();
  });

  // ---------------------------------------------------------------------------
  // Tap sequence
  // ---------------------------------------------------------------------------
  const TAP_WINDOW = 5000;
  let taps = [];
  const patternButtons = [
    [el.settingsBtn, 'settings'],
    [el.profileBtn, 'profile'],
    [el.cityBtn, 'search'],
    [el.refreshBtn, 'refresh']
  ];
  el.wUnit.addEventListener('pointerdown', () => recordTap('units'));
  for (const [btn, token] of patternButtons) {
    btn.addEventListener('pointerdown', () => recordTap(token));
  }
  function isPrefix(seq, pattern) {
    if (seq.length > pattern.length) return false;
    return seq.every((v, i) => v === pattern[i]);
  }
  function recordTap(token) {
    if (chatOpen) return;
    const now = Date.now();
    taps = taps.filter((t) => now - t.ts <= TAP_WINDOW);
    taps.push({ token, ts: now });
    const seq = taps.map((t) => t.token);
    const pattern = prefs.pattern;
    if (seq.length === pattern.length && seq.every((v, i) => v === pattern[i])) {
      taps = [];
      unlockChat();
      return;
    }
    if (!isPrefix(seq, pattern)) {
      // Keep only the longest suffix that could still start the sequence
      let kept = [];
      for (let len = seq.length; len >= 1; len--) {
        const suffix = seq.slice(-len);
        if (isPrefix(suffix, pattern)) { kept = suffix; break; }
      }
      taps = kept.map((tokenName) => ({ token: tokenName, ts: now }));
    }
  }

  // ---------------------------------------------------------------------------
  // End-to-end encryption (AES-GCM key derived from room code + passphrase)
  // ---------------------------------------------------------------------------
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  function b64(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    let s = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < arr.length; i += CHUNK) {
      s += String.fromCharCode.apply(null, arr.subarray(i, i + CHUNK));
    }
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  // ---------------------------------------------------------------------------
  // Friend codes: one permanent code per pair. The code itself is the secret —
  // the room + passphrase are derived from it deterministically, so both phones
  // derive the same room/key and no separate passphrase needs sharing.
  // ---------------------------------------------------------------------------
  function base32Encode(bytes) {
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0, value = 0, out = '';
    for (const b of bytes) {
      value = (value << 8) | b;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        out += alpha[(value >>> bits) & 31];
      }
      value &= (1 << bits) - 1;
    }
    if (bits > 0) out += alpha[(value << (5 - bits)) & 31];
    return out;
  }
  function formatFriendCode(code) {
    return code ? code.replace(/(.{4})/g, '$1-').replace(/-$/, '') : '';
  }
  function showFriendCode() {
    const label = friendCode ? formatFriendCode(friendCode) : 'Not created yet';
    if (el.friendCodeText) el.friendCodeText.textContent = label;
    if (el.optFriendCode) el.optFriendCode.textContent = label;
    if (el.copyFriendBtn) el.copyFriendBtn.disabled = !friendCode;
    if (el.optCopyFriendBtn) el.optCopyFriendBtn.disabled = !friendCode;
    if (el.createFriendBtn) el.createFriendBtn.textContent = friendCode ? 'Enter my room' : 'Create friend code';
  }
  async function friendCodeToRoomPass(code) {
    if (!window.isSecureContext || !crypto.subtle) {
      throw new Error('Encryption needs HTTPS. Open the app over an https:// link.');
    }
    const digest = await crypto.subtle.digest('SHA-256', enc.encode('weather-friend-v1:' + code));
    const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return { room: hex.slice(0, 10).toUpperCase(), pass: hex.slice(10, 58) };
  }
  async function copyFriendCode() {
    if (!friendCode) return;
    const text = formatFriendCode(friendCode);
    try {
      await navigator.clipboard.writeText(text);
      toast('Friend code copied');
    } catch {
      window.prompt('Copy your friend code:', text);
    }
  }
  async function deriveKey(room, passphrase) {
    if (!window.isSecureContext || !crypto.subtle) {
      throw new Error('Encryption needs HTTPS. Open the app over an https:// link.');
    }
    const material = await crypto.subtle.importKey(
      'raw', enc.encode(passphrase + '::' + room.toUpperCase()), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: enc.encode('weather-room-v3'), iterations: 150000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function encryptText(text, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
    return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
  }
  async function decryptMessage(msg, key) {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(msg.iv) }, key, unb64(msg.ct)
    );
    return dec.decode(plain);
  }

  // ---------------------------------------------------------------------------
  // Local encrypted archive (IndexedDB) + image compression
  // ---------------------------------------------------------------------------
  let vaultDb = null;
  function openVault() {
    if (vaultDb) return Promise.resolve(vaultDb);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('weather_vault_v1', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('items')) {
          const store = db.createObjectStore('items', { keyPath: 'key' });
          store.createIndex('room', 'room', { unique: false });
        }
      };
      req.onsuccess = () => { vaultDb = req.result; resolve(vaultDb); };
      req.onerror = () => reject(req.error);
    });
  }
  function vaultTx(mode, fn) {
    return openVault().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction('items', mode);
      const store = tx.objectStore('items');
      let result;
      try { result = fn(store); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : undefined);
      tx.onerror = () => reject(tx.error);
    }));
  }
  function vaultPut(room, msg) {
    const bytes = Math.ceil((msg.iv.length + msg.ct.length) * 3 / 4);
    return vaultTx('readwrite', (store) => store.put({
      key: room + ':' + msg.id, room, id: msg.id, ts: msg.ts,
      sender: msg.sender, deviceId: msg.deviceId, kind: msg.kind || 'text',
      iv: msg.iv, ct: msg.ct, bytes
    }));
  }
  function vaultGetAll(room) {
    return vaultTx('readonly', (store) => store.index('room').getAll(room));
  }
  function vaultDelete(keys) {
    if (!keys.length) return Promise.resolve();
    return vaultTx('readwrite', (store) => { for (const k of keys) store.delete(k); });
  }
  async function pruneVault(room, days, mediaOnly) {
    if (!days || !room) return 0;
    const cutoff = Date.now() - days * 86400000;
    const items = await vaultGetAll(room);
    const doomed = items.filter((it) => it.ts < cutoff && (!mediaOnly || it.kind === 'image')).map((it) => it.key);
    await vaultDelete(doomed);
    return doomed.length;
  }
  async function updateStorageInfo() {
    if (!session) return;
    try {
      const items = await vaultGetAll(session.room);
      const total = items.reduce((n, it) => n + (it.bytes || 0), 0);
      let quotaText = '';
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        quotaText = ' · Device: ' + (est.usage / 1048576).toFixed(1) + ' MB / ' + (est.quota / 1048576).toFixed(0) + ' MB';
      }
      el.storageInfo.textContent = items.length + ' saved messages (' + (total / 1048576).toFixed(2) + ' MB encrypted)' + quotaText;
    } catch {
      el.storageInfo.textContent = 'Storage unavailable in this browser.';
    }
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) return reject(new Error('Pick an image file.'));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const maxChars = 300 * 1024 * 1.36; // ~300 KB binary after base64
        let best = null;
        for (const type of ['image/webp', 'image/jpeg']) {
          for (const q of [0.72, 0.6, 0.48, 0.36]) {
            const data = canvas.toDataURL(type, q);
            if (!best || data.length < best.length) best = data;
            if (data.length <= maxChars) return resolve(data);
          }
        }
        resolve(best);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image.')); };
      img.src = url;
    });
  }
  const outbox = [];
  let outboxFlushing = false;
  let outboxLastTry = 0;
  const OUTBOX_MAX_CHARS = 8000000;
  function enqueueOutbox(text, kind) {
    if (kind === 'image') return false; // media payloads are far too large to queue; callers toast instead
    const len = (text || '').length;
    const queued = outbox.reduce((n, e) => n + e.text.length, 0);
    if (outbox.length >= 20 || queued + len > OUTBOX_MAX_CHARS) {
      toast('Too much queued offline — send it when you are back online.');
      return false;
    }
    outbox.push({ text, kind: kind || 'text' });
    return true;
  }
  async function flushOutbox() {
    if (outboxFlushing || !outbox.length) return;
    if (Date.now() - outboxLastTry < 4000) return;
    outboxLastTry = Date.now();
    outboxFlushing = true;
    try {
      while (outbox.length) {
        const ok = await sendMessage(outbox[0].text, outbox[0].kind, false, { fromQueue: true });
        if (!ok) break;
        outbox.shift();
      }
      if (outbox.length) toast('Still offline — ' + outbox.length + ' message(s) waiting to send.');
    } finally {
      outboxFlushing = false;
    }
  }
  window.addEventListener('online', () => { outboxLastTry = 0; flushOutbox(); });

  async function sendMessage(text, kind, quiet, opts) {
    const fromQueue = !!(opts && opts.fromQueue);
    if (!text || !cryptoKey || !session) return false;
    if (!quiet && replyTo) {
      text = REPLY_PREFIX + JSON.stringify(replyTo) + '\n' + text;
      clearReply();
    }
    if (!navigator.onLine) {
      if (!quiet && !fromQueue) {
        if (kind === 'image') toast('No connection — media not sent. Reconnect and try again.');
        else if (enqueueOutbox(text, kind)) toast('No connection — will send when reconnected.');
      }
      return false;
    }
    try {
      const payload = await encryptText(text, cryptoKey);
      const ctl = String.fromCharCode(1);
      const isControl = kind === 'signal' || text.indexOf(ctl + 'TYPING:') === 0 || text.indexOf(ctl + 'REACT:') === 0 || text.indexOf(ctl + 'UNSEND:') === 0;
      const data = await api('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ sender: session.name, deviceId, kind: kind || 'text', iv: payload.iv, ct: payload.ct, meta: isControl ? 'skip-push' : 'text' })
      });
      await ingest([data.message]);
      lastSendAt = Date.now();
      if (chatOpen && !quiet) scheduleScrollToBottom(true);
      return true;
    } catch (err) {
      if (err.status === 401) {
        const rejoined = await tryRejoin();
        if (rejoined && !(opts && opts.retried)) {
          return sendMessage(text, kind, quiet, { fromQueue, retried: true });
        }
        if (!quiet && !fromQueue) {
          if (kind === 'image') {
            toast('Could not send media — please try again.');
          } else if (enqueueOutbox(text, kind)) {
            toast(rejoined ? 'Reconnected — sending queued messages.' : 'Not connected — will send when reconnected.');
            if (rejoined) flushOutbox();
          }
        } else if (!quiet && rejoined) {
          flushOutbox();
        }
      } else if (!err.status) {
        if (!quiet && !fromQueue) {
          if (kind === 'image') toast('Could not send media — check your connection and try again.');
          else if (enqueueOutbox(text, kind)) toast('No connection — will send when reconnected.');
        }
      } else if (!quiet) {
        toast(err.message || 'Message not sent.');
      }
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Chat state & networking
  // ---------------------------------------------------------------------------
  let chatOpen = false;
  let cryptoKey = null;
  let currentToken = null;
  let lastId = 0;
  let rendered = new Map();
  let socket = null;
  let pollTimer = null;
  let reconnectTimer = null;
  let idleTimer = null;
  let fetching = false;

  async function api(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    if (currentToken) headers.Authorization = 'Bearer ' + currentToken;
    if (opts.body) headers['Content-Type'] = 'application/json';
    const res = await fetch(apiBase + path, Object.assign({}, opts, { headers }));
    let data = {};
    try { data = await res.json(); } catch { /* ignore */ }
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setStatus(text) { el.chatStatus.textContent = text; }

  // ---------------------------------------------------------------------------
  // Links + previews in text messages. Built with DOM nodes only (never
  // innerHTML) so message text can never inject markup.
  // ---------------------------------------------------------------------------
  const linkPreviewCache = readJson('weather_link_preview_v1', {});
  const previewInFlight = new Set();

  function cleanUrl(raw) {
    let url = raw;
    while (url && /[.,;:!?]$/.test(url)) url = url.slice(0, -1);
    while (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1);
    while (url.endsWith(']') && !url.includes('[')) url = url.slice(0, -1);
    return url;
  }

  function fillTextWithLinks(bubble, text) {
    const str = String(text);
    let last = 0;
    let firstUrl = null;
    for (const m of str.matchAll(/https?:\/\/[^\s<>"']+/g)) {
      const url = cleanUrl(m[0]);
      if (!url) continue;
      if (!firstUrl) firstUrl = url;
      if (m.index > last) bubble.appendChild(document.createTextNode(str.slice(last, m.index)));
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'msg-link';
      a.textContent = url;
      bubble.appendChild(a);
      last = m.index + url.length;
    }
    if (last < str.length) bubble.appendChild(document.createTextNode(str.slice(last)));
    if (firstUrl) bubble.appendChild(buildLinkPreview(firstUrl));
  }

  function buildLinkPreview(url) {
    const wrap = document.createElement('div');
    wrap.className = 'link-preview';
    const cached = linkPreviewCache[url];
    paintPreview(wrap, url, cached || null);
    if (!cached && !previewInFlight.has(url)) {
      previewInFlight.add(url);
      fetchLinkPreview(url).then((p) => {
        previewInFlight.delete(url);
        if (wrap.isConnected) paintPreview(wrap, url, p);
      }).catch(() => previewInFlight.delete(url));
    }
    return wrap;
  }

  function paintPreview(wrap, url, p) {
    wrap.textContent = '';
    let domain = '';
    try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch { domain = ''; }
    if (p && p.image) {
      const img = document.createElement('img');
      img.src = p.image;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove());
      wrap.appendChild(img);
    }
    const body = document.createElement('div');
    body.className = 'lp-body';
    const title = document.createElement('div');
    title.className = 'lp-title';
    title.textContent = (p && p.title) || domain || url;
    const desc = document.createElement('div');
    desc.className = 'lp-desc';
    desc.textContent = (p && p.description) || '';
    if (!desc.textContent) desc.classList.add('hidden');
    const dom = document.createElement('div');
    dom.className = 'lp-domain';
    dom.textContent = domain;
    body.append(title, desc, dom);
    wrap.appendChild(body);
    wrap.title = url;
    wrap.onclick = () => window.open(url, '_blank', 'noopener');
  }

  async function fetchLinkPreview(url) {
    let p = await fetchDirectPreview(url).catch(() => null);
    if (!p || (!p.title && !p.image && !p.description)) {
      p = await fetchMicrolinkPreview(url).catch(() => null);
    }
    const store = p && (p.title || p.image || p.description) ? p : { title: '', description: '', image: '' };
    linkPreviewCache[url] = store;
    const keys = Object.keys(linkPreviewCache);
    if (keys.length > 200) delete linkPreviewCache[keys[0]];
    try { writeJson('weather_link_preview_v1', linkPreviewCache); } catch { /* storage full/unavailable */ }
    return store;
  }

  function fetchWithTimeout(url, opts, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(t));
  }

  function fetchDirectPreview(url) {
    return fetchWithTimeout(url, { mode: 'cors' }, 4000)
      .then((r) => r.text())
      .then((html) => {
        const doc = new DOMParser().parseFromString(html.slice(0, 200000), 'text/html');
        const meta = (sel) => {
          const el = doc.querySelector(sel);
          return el ? (el.getAttribute('content') || '').trim() : '';
        };
        const abs = (v) => { try { return new URL(v, url).href; } catch { return ''; } };
        const image = abs(meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]'));
        return {
          title: meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]') || doc.title || '',
          description: meta('meta[property="og:description"]') || meta('meta[name="description"]') || '',
          image: /^https?:\/\//.test(image) ? image : ''
        };
      });
  }

  function fetchMicrolinkPreview(url) {
    return fetchWithTimeout('https://api.microlink.io/?url=' + encodeURIComponent(url), {}, 6000)
      .then((r) => r.json())
      .then((j) => {
        const d = (j && j.data) || {};
        const image = d.image && d.image.url ? String(d.image.url) : '';
        return {
          title: String(d.title || ''),
          description: String(d.description || ''),
          image: /^https?:\/\//.test(image) ? image : ''
        };
      });
  }

  // ---------------------------------------------------------------------------
  // Swipe-to-reply. A reply travels as a normal message whose decrypted text
  // starts with a REPLY_PREFIX line (JSON of the quoted message) followed by
  // the actual body (which may be text or a media data URL).
  // ---------------------------------------------------------------------------
  const REPLY_PREFIX = '\x01REPLY:';
  let replyTo = null;

  function splitReplyText(text) {
    if (typeof text !== 'string' || !text.startsWith(REPLY_PREFIX)) return { quote: null, body: text };
    const nl = text.indexOf('\n');
    if (nl < 0) return { quote: null, body: text };
    try {
      return { quote: JSON.parse(text.slice(REPLY_PREFIX.length, nl)), body: text.slice(nl + 1) };
    } catch { return { quote: null, body: text }; }
  }

  function quoteElement(q) {
    const box = document.createElement('div');
    box.className = 'quote-block';
    const who = document.createElement('div');
    who.className = 'quote-who';
    who.textContent = q.sender || 'Message';
    const prev = document.createElement('div');
    prev.className = 'quote-preview';
    prev.textContent = q.preview || '';
    box.append(who, prev);
    return box;
  }

  function previewOfItem(item) {
    const body = splitReplyText(item.text).body;
    if (item.msg.kind === 'image' && typeof body === 'string') {
      if (body.startsWith('data:video')) return 'Video';
      if (body.startsWith('data:audio')) return 'Voice memo';
      if (body.startsWith('data:image')) return 'Photo';
      return 'Media';
    }
    const t = String(body || '').replace(/\s+/g, ' ').trim();
    return t.length > 120 ? t.slice(0, 120) + '\u2026' : t;
  }

  function setReplyFromWrap(wrap) {
    const item = rendered.get(Number(wrap.dataset.msgId));
    if (!item) return;
    const isMe = item.msg.deviceId ? item.msg.deviceId === deviceId : (session && item.msg.sender === session.name);
    replyTo = {
      id: item.msg.id,
      sender: isMe ? 'You' : (item.msg.sender || 'Friend'),
      preview: previewOfItem(item)
    };
    el.replyWho.textContent = 'Replying to ' + replyTo.sender;
    el.replyPreview.textContent = replyTo.preview;
    el.replyBar.classList.remove('hidden');
    if (navigator.vibrate) { try { navigator.vibrate(8); } catch { /* ignore */ } }
    el.msgInput.focus();
  }

  function clearReply() {
    replyTo = null;
    if (el.replyBar) el.replyBar.classList.add('hidden');
  }

  let swipeWrap = null, swipeStartX = 0, swipeStartY = 0, swipeDx = 0, swipeMoved = 0, swipeDead = false, swipeHorizontal = false, swipeLongPressed = false;
  let suppressClickUntil = 0;
  let longPressTimer = null;
  let lastTap = { id: 0, ts: 0 };
  el.messages.addEventListener('pointerdown', (e) => {
    const wrap = e.target.closest('.msg');
    if (!wrap) return;
    suppressClickUntil = 0; // a fresh intentional tap must not be eaten by the previous gesture's suppression
    swipeWrap = wrap; swipeDead = false; swipeHorizontal = false; swipeLongPressed = false;
    swipeStartX = e.clientX; swipeStartY = e.clientY; swipeDx = 0; swipeMoved = 0;
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      if (swipeWrap === wrap && !swipeDead && swipeMoved < 12) {
        swipeLongPressed = true;
        if (navigator.vibrate) { try { navigator.vibrate(10); } catch { /* ignore */ } }
        openReactTray(wrap);
      }
    }, 480);
  });
  el.messages.addEventListener('pointermove', (e) => {
    if (!swipeWrap || swipeDead) return;
    const dx = e.clientX - swipeStartX;
    const dy = e.clientY - swipeStartY;
    swipeMoved = Math.max(swipeMoved, Math.abs(dx), Math.abs(dy));
    if (!swipeHorizontal && Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) swipeHorizontal = true;
    if (!swipeHorizontal && Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx) * 2) {
      swipeDead = true;
      clearTimeout(longPressTimer);
      swipeWrap.style.transform = '';
      return;
    }
    swipeDx = dx;
    swipeWrap.style.transform = dx > 0 ? 'translateX(' + Math.min(dx, 90) + 'px)' : '';
  });
  function endSwipe(commit, e) {
    clearTimeout(longPressTimer);
    if (!swipeWrap) return;
    const wrap = swipeWrap;
    if (e && typeof e.clientX === 'number' && swipeStartX) swipeDx = e.clientX - swipeStartX;
    const shouldReply = commit && !swipeDead && swipeDx > 55;
    const wasTap = commit && !swipeDead && !swipeLongPressed && swipeMoved < 12;
    if (swipeLongPressed) suppressClickUntil = Date.now() + 350;
    swipeWrap = null; swipeDx = 0; swipeMoved = 0; swipeDead = false; swipeHorizontal = false; swipeLongPressed = false;
    wrap.style.transition = 'transform .18s ease';
    wrap.style.transform = '';
    setTimeout(() => { wrap.style.transition = ''; }, 200);
    if (shouldReply) {
      suppressClickUntil = Date.now() + 350;
      setReplyFromWrap(wrap);
    } else if (wasTap) {
      registerTap(wrap);
    }
  }
  el.messages.addEventListener('pointerup', (e) => endSwipe(true, e));
  el.messages.addEventListener('pointercancel', () => endSwipe(false));
  window.addEventListener('pointerup', (e) => endSwipe(true, e));
  window.addEventListener('pointercancel', () => endSwipe(false));
  el.messages.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) {
      e.stopPropagation();
      e.preventDefault();
      suppressClickUntil = 0;
    }
  }, true);
  el.replyCancelBtn.addEventListener('click', () => { clearReply(); el.msgInput.focus(); });
  el.messages.addEventListener('contextmenu', (e) => {
    const wrap = e.target.closest('.msg');
    if (wrap) { e.preventDefault(); openReactTray(wrap); }
  });
  el.messages.addEventListener('scroll', () => closeReactTray(), { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (!el.reactTray.classList.contains('hidden') && !el.reactTray.contains(e.target)) closeReactTray();
  }, true);
  el.messages.addEventListener('click', (e) => {
    const pill = e.target.closest('.reaction-pill');
    if (!pill) return;
    const wrap = pill.closest('.msg');
    if (!wrap) return;
    const id = Number(wrap.dataset.msgId);
    sendReaction(id, myReactionOn(id) === pill.dataset.emoji ? '' : pill.dataset.emoji);
  });
  el.reactTray.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-emoji]');
    if (!btn || !trayMsgId) return;
    sendReaction(trayMsgId, myReactionOn(trayMsgId) === btn.dataset.emoji ? '' : btn.dataset.emoji);
    closeReactTray();
  });
  el.reactTray.addEventListener('click', async (e) => {
    const btn = e.target.closest('button.react-copy');
    if (!btn) return;
    const txt = trayCopyText;
    closeReactTray();
    if (!txt) return;
    const ok = await copyTextToClipboard(txt);
    toast(ok ? 'Copied' : 'Copy failed');
  });
  el.reactTray.addEventListener('click', (e) => {
    const btn = e.target.closest('button.react-download');
    if (!btn) return;
    const src = trayMediaSrc;
    closeReactTray();
    if (src) downloadMediaSrc(src);
  });
  el.reactTray.addEventListener('click', (e) => {
    const btn = e.target.closest('button.react-unsend');
    if (!btn) return;
    const id = trayMsgId;
    closeReactTray();
    unsendMessage(id);
  });

  // ---------------------------------------------------------------------------
  // Emoji reactions: double-tap = heart, long-press = tray. Reactions travel
  // as encrypted control messages (like call signaling) applied to the
  // target message; state persists per-room and replays from backlog.
  // ---------------------------------------------------------------------------
  const REACT_PREFIX = '\x01REACT:';
  const REACT_ORDER = ['❤️', '👍', '😂', '😮', '😢', '😡', '👏', '🔥'];
  const REACTIONS_KEY = 'weather_reactions_v1';
  let trayMsgId = 0;
  let trayCopyText = '';
  let trayMediaSrc = '';
  const UNSEND_PREFIX = '\x01UNSEND:';
  const UNSENT_KEY = 'weather_unsent_v1';
  let unsentIds = new Set();
  let unsentLoadedFor = null;
  function isUnsendText(t) { return typeof t === 'string' && t.startsWith(UNSEND_PREFIX); }
  function ensureUnsentIds() {
    if (session && unsentLoadedFor !== session.room) {
      try { unsentIds = new Set((readJson(UNSENT_KEY, {})[session.room] || []).map(Number)); }
      catch { unsentIds = new Set(); }
      unsentLoadedFor = session.room;
    }
  }
  function addUnsentId(id) {
    ensureUnsentIds();
    if (!id) return;
    unsentIds.add(id);
    try {
      const all = readJson(UNSENT_KEY, {});
      if (session && session.room) {
        const list = Array.isArray(all[session.room]) ? all[session.room] : [];
        if (!list.includes(id)) list.push(id);
        all[session.room] = list.slice(-500);
        writeJson(UNSENT_KEY, all);
      }
    } catch { /* ignore */ }
  }
  function itemIsMine(item) {
    if (!item) return false;
    return item.msg.deviceId ? item.msg.deviceId === deviceId : !!(session && item.msg.sender === session.name);
  }
  function removeRendered(id, rerender) {
    if (!id) return false;
    const had = rendered.delete(id);
    if (session && session.room) {
      try { vaultDelete([session.room + ':' + id]).catch(() => {}); } catch { /* ignore */ }
    }
    try {
      const all = readJson(REACTIONS_KEY, {});
      const room = session && all[session.room];
      if (room && room[id]) { delete room[id]; writeJson(REACTIONS_KEY, all); }
    } catch { /* ignore */ }
    if (rerender && chatOpen) renderMessages();
    return had;
  }
  async function unsendMessage(id) {
    if (!id || !session || !cryptoKey) return;
    try { await sendMessage(UNSEND_PREFIX + String(id), 'text', true); }
    catch { toast('Could not unsend'); return; }
    addUnsentId(id);
    removeRendered(id, true);
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch { /* ignore */ } }
    toast('Message unsent');
  }

  function isReactText(t) { return typeof t === 'string' && t.startsWith(REACT_PREFIX); }

  function reactionStoreRoom() {
    const all = readJson(REACTIONS_KEY, {});
    if (!session || !session.room) return {};
    return all[session.room] || {};
  }

  function myReactionOn(id) {
    const per = reactionStoreRoom()[id];
    return (per && per[deviceId]) || '';
  }

  function aggregatedReactions(id) {
    const per = reactionStoreRoom()[id] || {};
    const agg = {};
    for (const who of Object.keys(per)) {
      const em = per[who];
      if (!em) continue;
      (agg[em] = agg[em] || []).push(who);
    }
    return agg;
  }

  function reactionsBarFor(id) {
    const agg = aggregatedReactions(id);
    if (!Object.keys(agg).length) return null;
    const bar = document.createElement('div');
    bar.className = 'reactions';
    for (const emoji of REACT_ORDER) {
      const whoList = agg[emoji];
      if (!whoList || !whoList.length) continue;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'reaction-pill' + (whoList.includes(deviceId) ? ' mine' : '');
      pill.dataset.emoji = emoji;
      pill.textContent = emoji + (whoList.length > 1 ? ' ' + whoList.length : '');
      bar.appendChild(pill);
    }
    return bar;
  }

  function refreshReactions(id) {
    const wrap = el.messages.querySelector('.msg[data-msg-id="' + id + '"]');
    if (!wrap) return;
    const old = wrap.querySelector('.reactions');
    if (old) old.remove();
    const bar = reactionsBarFor(id);
    if (bar) {
      const meta = wrap.querySelector('.meta');
      if (meta) wrap.insertBefore(bar, meta); else wrap.appendChild(bar);
    }
  }

  function applyReaction(r, msg) {
    if (!session || !session.room || !r || !r.id) return;
    const all = readJson(REACTIONS_KEY, {});
    const room = all[session.room] || (all[session.room] = {});
    const per = room[r.id] || (room[r.id] = {});
    const who = msg.deviceId || msg.sender || '';
    if (!who) return;
    if (r.emoji) per[who] = r.emoji; else delete per[who];
    if (!Object.keys(per).length) delete room[r.id];
    try {
      const ids = Object.keys(room);
      if (ids.length > 500) ids.slice(0, ids.length - 500).forEach((k) => delete room[k]);
    } catch { /* ignore */ }
    try { writeJson(REACTIONS_KEY, all); } catch { /* ignore */ }
    refreshReactions(r.id);
  }

  async function sendReaction(id, emoji) {
    if (!session || !cryptoKey || !id) return;
    await sendMessage(REACT_PREFIX + JSON.stringify({ id, emoji: emoji || '' }), 'text', true);
  }

  function registerTap(wrap) {
    const id = Number(wrap.dataset.msgId);
    const now = Date.now();
    if (lastTap.id === id && now - lastTap.ts < 320) {
      lastTap = { id: 0, ts: 0 };
      sendReaction(id, myReactionOn(id) === '❤️' ? '' : '❤️');
    } else {
      lastTap = { id, ts: now };
    }
  }

  function copyableTextForId(id) {
    const item = rendered.get(id);
    if (!item || item.msg.kind === 'image') return '';
    const body = splitReplyText(item.text).body;
    return typeof body === 'string' ? body : '';
  }
  function mediaSrcForId(id) {
    const item = rendered.get(id);
    if (!item || item.msg.kind !== 'image') return '';
    const body = splitReplyText(item.text).body;
    return (typeof body === 'string' && body.startsWith('data:')) ? body : '';
  }
  async function downloadMediaSrc(src) {
    if (!src || !src.startsWith('data:')) return;
    try {
      const comma = src.indexOf(',');
      const header = src.slice(0, comma);
      const mime = (header.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
      const base64 = src.slice(comma + 1);
      const ext = mime.startsWith('video/') ? (mime.includes('webm') ? 'webm' : 'mp4') : (mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg');
      const name = (mime.startsWith('video/') ? 'video' : 'photo') + '.' + ext;
      // Native app: save through the MediaSave plugin into the device gallery.
      // (Anchor downloads silently no-op inside an Android WebView.)
      const cap = window.Capacitor;
      let plugin = cap && cap.Plugins && cap.Plugins.MediaSave;
      if (!plugin && cap && typeof cap.registerPlugin === 'function') {
        try { plugin = cap.registerPlugin('MediaSave'); } catch { plugin = null; }
      }
      if (plugin && typeof plugin.saveMedia === 'function') {
        await plugin.saveMedia({ base64, mime, name });
        toast('Saved to gallery');
        return;
      }
      const bytes = base64ToBytes(base64);
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Downloaded');
    } catch {
      toast('Download failed');
    }
  }

  async function copyTextToClipboard(txt) {
    try {
      if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        return true;
      }
    } catch { /* fall through to execCommand */ }
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }

  function openReactTray(wrap) {
    const id = Number(wrap.dataset.msgId);
    if (!id) return;
    trayMsgId = id;
    trayCopyText = copyableTextForId(id);
    const copyBtn = el.reactTray.querySelector('button.react-copy');
    if (copyBtn) copyBtn.classList.toggle('hidden', !trayCopyText);
    const dlBtn = el.reactTray.querySelector('button.react-download');
    trayMediaSrc = mediaSrcForId(id);
    if (dlBtn) dlBtn.classList.toggle('hidden', !trayMediaSrc);
    const unsendBtn = el.reactTray.querySelector('button.react-unsend');
    if (unsendBtn) unsendBtn.classList.toggle('hidden', !itemIsMine(rendered.get(id)));
    try { const sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch { /* ignore */ }
    const mine = myReactionOn(id);
    el.reactTray.querySelectorAll('button[data-emoji]').forEach((b) => {
      b.classList.toggle('sel', b.dataset.emoji === mine);
    });
    el.reactTray.classList.remove('hidden');
    const bubble = wrap.querySelector('.bubble') || wrap;
    const r = bubble.getBoundingClientRect();
    const tw = el.reactTray.offsetWidth, th = el.reactTray.offsetHeight;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
    let top = r.top - th - 10;
    if (top < 8) top = r.bottom + 10;
    el.reactTray.style.left = left + 'px';
    el.reactTray.style.top = top + 'px';
  }

  function closeReactTray() {
    if (el.reactTray) el.reactTray.classList.add('hidden');
    trayMsgId = 0;
    trayCopyText = '';
    trayMediaSrc = '';
  }

  // Typing indicator: ephemeral control text (never stored as a message,
  // and ignored when replayed from old backlog by timestamp).
  const TYPING_PREFIX = '\x01TYPING:';
  let typingTimer = null;
  let lastTypingSentAt = 0;
  function isTypingText(t) { return typeof t === 'string' && t.startsWith(TYPING_PREFIX); }
  function showTyping(who) {
    if (!el.typingBar) return;
    el.typingWho.textContent = who ? who + ' is typing' : 'Typing';
    el.typingBar.classList.remove('hidden');
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => el.typingBar.classList.add('hidden'), 4000);
  }
  function hideTyping() {
    clearTimeout(typingTimer);
    if (el.typingBar) el.typingBar.classList.add('hidden');
  }
  function maybeSendTyping() {
    if (!session || !cryptoKey || !chatOpen) return;
    const now = Date.now();
    if (now - lastTypingSentAt < 2500) return;
    lastTypingSentAt = now;
    sendMessage(TYPING_PREFIX, 'text', true);
  }
  el.msgInput.addEventListener('input', maybeSendTyping);


  function formatMemoTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function memoPlayerElement(src) {
    const root = document.createElement('div');
    root.className = 'memo-player';
    const au = document.createElement('audio');
    au.className = 'memo-audio';
    au.src = src;
    au.preload = 'metadata';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'memo-play';
    play.setAttribute('aria-label', 'Play voice memo');
    play.innerHTML = '<svg class="memo-ico-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
      + '<svg class="memo-ico-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
    const main = document.createElement('div');
    main.className = 'memo-main';
    const wave = document.createElement('div');
    wave.className = 'memo-wave';
    wave.setAttribute('role', 'slider');
    wave.setAttribute('tabindex', '0');
    wave.setAttribute('aria-label', 'Seek voice memo');
    wave.setAttribute('aria-valuemin', '0');
    wave.setAttribute('aria-valuemax', '100');
    wave.setAttribute('aria-valuenow', '0');
    const bars = [];
    for (let i = 0; i < 30; i += 1) {
      const code = src.charCodeAt(Math.floor((i + 1) * src.length / 31)) || 0;
      const bar = document.createElement('i');
      bar.style.height = (8 + ((code * 7 + i * 11) % 19)) + 'px';
      wave.appendChild(bar);
      bars.push(bar);
    }
    const times = document.createElement('div');
    times.className = 'memo-times';
    const cur = document.createElement('span');
    cur.className = 'memo-cur';
    cur.textContent = '0:00';
    const dur = document.createElement('span');
    dur.className = 'memo-dur';
    dur.textContent = '0:00';
    times.appendChild(cur);
    times.appendChild(dur);
    main.appendChild(wave);
    main.appendChild(times);
    const speed = document.createElement('button');
    speed.type = 'button';
    speed.className = 'memo-speed';
    speed.setAttribute('aria-label', 'Playback speed');
    speed.textContent = '1×';
    function renderProgress() {
      const d = au.duration;
      const r = (d && isFinite(d)) ? Math.min(1, au.currentTime / d) : 0;
      const n = Math.round(r * bars.length);
      bars.forEach((bar, i) => bar.classList.toggle('played', i < n || r >= 1));
      cur.textContent = formatMemoTime(au.currentTime);
      wave.setAttribute('aria-valuenow', String(Math.round(r * 100)));
    }
    function setPlayingIcon() {
      const playing = !au.paused && !au.ended;
      root.classList.toggle('playing', playing);
      play.setAttribute('aria-label', playing ? 'Pause voice memo' : 'Play voice memo');
    }
    function seekByRatio(ratio) {
      const d = au.duration;
      if (!d || !isFinite(d)) return;
      ratio = Math.max(0, Math.min(1, ratio));
      try { au.currentTime = ratio * d; } catch { /* ignore */ }
      renderProgress();
    }
    play.addEventListener('pointerdown', (e) => e.stopPropagation());
    play.addEventListener('click', (e) => {
      e.stopPropagation();
      if (au.paused || au.ended) {
        document.querySelectorAll('.memo-audio').forEach((other) => { if (other !== au && !other.paused) other.pause(); });
        if (au.ended) { try { au.currentTime = 0; } catch { /* ignore */ } }
        const pr = au.play();
        if (pr && pr.catch) pr.catch(() => toast('Could not play voice memo'));
      } else {
        au.pause();
      }
    });
    wave.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const rect = wave.getBoundingClientRect();
      if (rect.width) seekByRatio((e.clientX - rect.left) / rect.width);
    });
    wave.addEventListener('click', (e) => e.stopPropagation());
    wave.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const d = au.duration;
      if (!d || !isFinite(d)) return;
      if (e.key === 'ArrowRight') { au.currentTime = Math.min(d, au.currentTime + 5); renderProgress(); }
      else if (e.key === 'ArrowLeft') { au.currentTime = Math.max(0, au.currentTime - 5); renderProgress(); }
      else if (e.key === 'Home') { au.currentTime = 0; renderProgress(); }
      else if (e.key === 'End') { au.currentTime = d; renderProgress(); }
    });
    const rates = [1, 1.25, 1.5, 2];
    let rateIdx = 0;
    speed.addEventListener('pointerdown', (e) => e.stopPropagation());
    speed.addEventListener('click', (e) => {
      e.stopPropagation();
      rateIdx = (rateIdx + 1) % rates.length;
      au.playbackRate = rates[rateIdx];
      speed.textContent = (rates[rateIdx] === 1 ? '1' : String(rates[rateIdx])) + '×';
    });
    au.addEventListener('loadedmetadata', () => { dur.textContent = formatMemoTime(au.duration); renderProgress(); });
    au.addEventListener('durationchange', () => { dur.textContent = formatMemoTime(au.duration); renderProgress(); });
    au.addEventListener('timeupdate', renderProgress);
    au.addEventListener('play', setPlayingIcon);
    au.addEventListener('pause', setPlayingIcon);
    au.addEventListener('ended', () => { setPlayingIcon(); renderProgress(); });
    root.appendChild(play);
    root.appendChild(main);
    root.appendChild(speed);
    root.appendChild(au);
    renderProgress();
    return root;
  }

  function fmtVideoTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const s = Math.round(sec);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function videoThumbElement(src) {
    const root = document.createElement('div');
    root.className = 'video-thumb';
    const vid = document.createElement('video');
    vid.src = src;
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    const shade = document.createElement('div');
    shade.className = 'video-shade';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'video-play-btn';
    play.setAttribute('aria-label', 'Play video');
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    const dur = document.createElement('span');
    dur.className = 'video-dur hidden';
    dur.textContent = '0:00';
    vid.addEventListener('loadedmetadata', () => {
      dur.textContent = fmtVideoTime(vid.duration);
      dur.classList.remove('hidden');
      try { vid.currentTime = Math.min(0.15, (vid.duration || 0) / 2 || 0); } catch { /* ignore */ }
    });
    root.addEventListener('click', () => openVideoPlayer(src));
    root.appendChild(vid);
    root.appendChild(shade);
    root.appendChild(play);
    root.appendChild(dur);
    return root;
  }

  function messageElement(msg, text) {
    const isMe = msg.deviceId ? msg.deviceId === deviceId : (session && msg.sender === session.name);
    const wrap = document.createElement('div');
    wrap.className = 'msg ' + (isMe ? 'me' : 'them');
    wrap.dataset.msgId = msg.id;
    const bubble = document.createElement('div');
    bubble.className = 'bubble' + (msg.kind === 'image' ? ' img-bubble' : '');
    const replySplit = splitReplyText(text);
    text = replySplit.body;
    if (replySplit.quote) bubble.appendChild(quoteElement(replySplit.quote));
    if (msg.kind === 'image' && typeof text === 'string' && text.startsWith('data:audio')) {
      bubble.appendChild(memoPlayerElement(text));
    } else if (msg.kind === 'image' && typeof text === 'string' && text.startsWith('data:video')) {
      bubble.appendChild(videoThumbElement(text));
    } else if (msg.kind === 'image') {
      const img = document.createElement('img');
      img.src = text;
      img.alt = 'Photo';
      img.loading = 'lazy';
      img.addEventListener('click', () => {
        el.lightboxImg.src = text;
        resetLightboxZoom();
        el.lightbox.classList.remove('hidden');
      });
      bubble.appendChild(img);
    } else {
      fillTextWithLinks(bubble, text);
    }
    const meta = document.createElement('div');
    meta.className = 'meta';
    const time = new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    meta.textContent = (isMe ? '' : msg.sender + ' · ') + time;
    wrap.appendChild(bubble);
    const rbar = reactionsBarFor(msg.id);
    if (rbar) wrap.appendChild(rbar);
    wrap.appendChild(meta);
    return wrap;
  }

  let stickToBottom = true;
  let lastSendAt = 0;
  let unreadBelow = 0;
  let renderingMessages = false;
  function isNearBottom() {
    const sc = el.messages;
    if (!sc) return true;
    return (sc.scrollHeight - sc.scrollTop - sc.clientHeight) < 160;
  }
  function updateScrollPill() {
    const btn = el.scrollDownBtn;
    if (!btn) return;
    btn.classList.toggle('hidden', !(unreadBelow > 0 && chatOpen));
    if (el.scrollDownCount) {
      el.scrollDownCount.textContent = unreadBelow > 0 ? String(unreadBelow) : '';
      el.scrollDownCount.classList.toggle('hidden', unreadBelow === 0);
    }
  }
  function noteUnreadBelow(n) {
    unreadBelow += n;
    updateScrollPill();
  }
  function scrollMessagesToBottom() {
    const sc = el.messages;
    if (!sc) return;
    stickToBottom = true;
    unreadBelow = 0;
    updateScrollPill();
    sc.scrollTop = sc.scrollHeight;
    requestAnimationFrame(() => { if (isNearBottom() || stickToBottom) sc.scrollTop = sc.scrollHeight; });
  }
  function scheduleScrollToBottom(force) {
    if (!force && !isNearBottom()) return;
    scrollMessagesToBottom();
    const retryPin = () => { if (isNearBottom() || stickToBottom) scrollMessagesToBottom(); };
    setTimeout(retryPin, 60);
    setTimeout(retryPin, 250);
    setTimeout(retryPin, 600);
  }
  el.messages.addEventListener('scroll', () => {
    const sc = el.messages;
    stickToBottom = (sc.scrollHeight - sc.scrollTop - sc.clientHeight) < 160;
    if (renderingMessages) return;
    if (stickToBottom && unreadBelow) {
      unreadBelow = 0;
      updateScrollPill();
    }
  }, { passive: true });
  if (el.scrollDownBtn) {
    el.scrollDownBtn.addEventListener('click', () => {
      unreadBelow = 0;
      updateScrollPill();
      const sc = el.messages;
      if (sc && typeof sc.scrollTo === 'function') {
        try { sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' }); } catch { scrollMessagesToBottom(); }
      } else {
        scrollMessagesToBottom();
      }
      scheduleScrollToBottom(true);
    });
  }
  function keepBottomOnResize() {
    if (!chatOpen) return;
    if (stickToBottom || Date.now() - lastSendAt < 2500) {
      requestAnimationFrame(scrollMessagesToBottom);
      setTimeout(scrollMessagesToBottom, 120);
    }
  }
  window.addEventListener('resize', keepBottomOnResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', keepBottomOnResize);

  function renderMessages(forceBottom) {
    const sc = el.messages;
    const wasNearBottom = isNearBottom();
    let anchorId = 0;
    let anchorTop = 0;
    let prevTop = 0;
    if (sc && !forceBottom && !wasNearBottom) {
      prevTop = sc.scrollTop;
      const baseTop = sc.getBoundingClientRect().top;
      const kids = sc.children;
      for (let i = 0; i < kids.length; i++) {
        const kid = kids[i];
        if (!kid.classList || !kid.classList.contains('msg')) continue;
        const r = kid.getBoundingClientRect();
        if (r.bottom > baseTop + 8) {
          anchorId = Number(kid.dataset.msgId || 0);
          anchorTop = r.top;
          break;
        }
      }
    }
    renderingMessages = true;
    sc.innerHTML = '';
    const sorted = [...rendered.values()].sort((a, b) => a.msg.id - b.msg.id);
    for (const item of sorted) {
      sc.appendChild(messageElement(item.msg, item.text));
    }
    renderingMessages = false;
    if (forceBottom || wasNearBottom) {
      scrollMessagesToBottom();
    } else if (anchorId) {
      const anchorEl = sc.querySelector('.msg[data-msg-id="' + anchorId + '"]');
      if (anchorEl) {
        sc.scrollTop = Math.max(0, anchorEl.getBoundingClientRect().top - anchorTop + sc.scrollTop);
      } else {
        sc.scrollTop = prevTop;
      }
    } else {
      sc.scrollTop = prevTop;
    }
  }

  async function ingest(messages, saveLocally = true) {
    let changed = false;
    let newestId = 0;
    let ownVisible = false;
    let peerVisible = 0;
    for (const msg of messages) {
      if (rendered.has(msg.id)) continue;
      try {
        const text = await decryptMessage(msg, cryptoKey);
        lastId = Math.max(lastId, msg.id);
        if (isSignalText(text)) {
          // Ephemeral call signaling: route it, never render or store it.
          let sig = null;
          try { sig = JSON.parse(text.slice(CALL_PREFIX.length)); } catch { /* ignore */ }
          if (sig) {
            if (msg.sender && session && msg.sender !== session.name) lastPeerName = msg.sender;
            handleSignal(sig, msg);
          }
          continue;
        }
        if (isReactText(text)) {
          let r = null;
          try { r = JSON.parse(text.slice(REACT_PREFIX.length)); } catch { /* ignore */ }
          if (r && r.id) applyReaction(r, msg);
          continue;
        }
        if (isTypingText(text)) {
          if (msg.ts && Date.now() - msg.ts < 10000 && session && msg.sender && msg.sender !== session.name) showTyping(msg.sender);
          continue;
        }
        if (isUnsendText(text)) {
          const uid = Number(text.slice(UNSEND_PREFIX.length));
          if (uid) {
            const existing = rendered.get(uid);
            const mine = existing ? (existing.msg.deviceId ? existing.msg.deviceId === msg.deviceId : existing.msg.sender === msg.sender) : false;
            if (!existing || mine) {
              addUnsentId(uid);
              removeRendered(uid, false);
              changed = true;
            }
          }
          continue;
        }
        ensureUnsentIds();
        if (unsentIds.has(msg.id)) {
          if (session && session.room) { try { await vaultDelete([session.room + ':' + msg.id]); } catch { /* ignore */ } }
          continue;
        }
        rendered.set(msg.id, { msg, text });
        newestId = Math.max(newestId, msg.id);
        changed = true;
        if (msg.deviceId === deviceId) ownVisible = true; else peerVisible++;
        if (saveLocally && session) {
          try { await vaultPut(session.room, msg); } catch { /* storage full */ }
        }
        if (msg.deviceId !== deviceId) {
          hideTyping();
          if (session && msg.sender !== session.name) lastPeerName = msg.sender;
          if (!chatOpen) showWeatherAlert(msg.id);
        }
      } catch { /* message from a different key/room */ }
    }
    if (changed && chatOpen) {
      const wasNear = isNearBottom();
      renderMessages();
      if (ownVisible) {
        scheduleScrollToBottom(true);
      } else {
        if (!wasNear && peerVisible) noteUnreadBelow(peerVisible);
        scheduleScrollToBottom(false);
      }
      if (newestId) {
        const freshWrap = el.messages.querySelector('.msg[data-msg-id="' + newestId + '"]');
        if (freshWrap) freshWrap.classList.add('fresh');
      }
      if (chatSearchOpen) runChatSearch();
    }
  }

  async function fetchMessages() {
    if (!cryptoKey || fetching) return;
    fetching = true;
    try {
      const data = await api('/api/messages?after=' + lastId);
      setStatus('Connected');
      await ingest(data.messages || []);
      if (outbox.length) flushOutbox();
    } catch (err) {
      if (err.status === 401) {
        await tryRejoin();
      } else {
        setStatus(navigator.onLine ? 'Reconnecting…' : 'Offline · saved messages only');
      }
    } finally { fetching = false; }
  }

  async function tryRejoin() {
    if (!session) return false;
    try {
      cryptoKey = await deriveKey(session.room, session.pass);
      const data = await api('/api/room/join', {
        method: 'POST',
        body: JSON.stringify({ room: session.room, passphrase: session.pass })
      });
      currentToken = data.token;
      session.token = currentToken;
      saveSession();
      setStatus('Connected');
      return true;
    } catch {
      setStatus('Session expired');
      return false;
    }
  }

  function stopStream() {
    if (socket) { try { socket.close(); } catch { /* ignore */ } socket = null; }
    clearInterval(pollTimer); pollTimer = null;
    clearTimeout(reconnectTimer); reconnectTimer = null;
  }

  function setPollRate(ms) {
    clearInterval(pollTimer);
    pollTimer = setInterval(fetchMessages, ms);
  }

  function startStream() {
    stopStream();
    if (!currentToken) return;
    // Polling always runs as a safety net (and is the only transport when offline)
    setPollRate(chatOpen ? 2500 : 5000);
    fetchMessages();
    try {
      const wsBase = (apiBase || location.origin).replace(/^http/, 'ws');
      const ws = new WebSocket(wsBase + '/api/ws?token=' + encodeURIComponent(currentToken) + '&device=' + encodeURIComponent(deviceId));
      socket = ws;
      ws.onopen = () => {
        if (socket !== ws) return;
        setStatus('Connected');
        setPollRate(chatOpen ? 15000 : 60000);
        fetchMessages();
      };
      ws.onmessage = (e) => {
        try { ingest([JSON.parse(e.data)]); } catch { /* ignore */ }
      };
      ws.onclose = () => {
        if (socket !== ws) return;
        socket = null;
        setPollRate(2500);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(async () => {
          await fetchMessages();
          startStream();
        }, 4000);
      };
      ws.onerror = () => { /* onclose handles retry */ };
    } catch { /* polling keeps working */ }
  }

  async function loadLocalArchive() {
    if (!session || !cryptoKey) return;
    try {
      await pruneVault(session.room, prefs.keepDays, false);
      const items = await vaultGetAll(session.room);
      await ingest(items, false);
    } catch { /* IndexedDB unavailable */ }
  }

  async function joinRoom(room, passphrase, name) {
    const cleanRoom = room.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(cleanRoom)) throw new Error('Room code should be 6–12 letters or numbers.');
    if (passphrase.length < 4) throw new Error('Passphrase must be at least 4 characters.');
    if (!name.trim()) throw new Error('Please enter a name.');
    if (NATIVE_APP) {
      const srv = (el.desktopServerInput.value || apiBase || '').trim().replace(/\/+$/, '');
      if (!srv) throw new Error('Enter your Cloudflare server address first.');
      apiBase = srv;
      localStorage.setItem(SERVER_KEY, apiBase);
      el.serverUrlInput.value = apiBase;
    }
    const key = await deriveKey(cleanRoom, passphrase);
    const data = await api('/api/room/join', {
      method: 'POST',
      body: JSON.stringify({ room: cleanRoom, passphrase })
    });
    cryptoKey = key;
    currentToken = data.token;
    session = { room: cleanRoom, pass: passphrase, name: name.trim().slice(0, 40), token: currentToken };
    saveSession();
    lastId = 0;
    rendered.clear();
    enterRoomView();
  }

  function enterRoomView() {
    el.gate.classList.add('hidden');
    el.room.classList.remove('hidden');
    registerForPush(false);
    el.sheetRoom.textContent = session.room;
    el.renameInput.value = session.name;
    setStatus('Connected');
    renderMessages(true);
    loadLocalArchive().then(() => { renderMessages(true); startStream(); flushPendingShare(); });
  }

  el.joinBtn.addEventListener('click', async () => {
    el.gateError.textContent = '';
    el.joinBtn.disabled = true;
    try {
      await joinRoom(el.roomInput.value, el.passInput.value, el.nameInput.value);
      localStorage.setItem(NAME_KEY, session.name);
      friendCode = '';
      localStorage.removeItem(FRIEND_CODE_KEY);
      showFriendCode();
    } catch (err) {
      el.gateError.textContent = err.message || 'Could not connect.';
    } finally { el.joinBtn.disabled = false; }
  });

  el.createBtn.addEventListener('click', () => {
    const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 7; i++) code += alpha[Math.floor(Math.random() * alpha.length)];
    const words = ['cobalt', 'cedar', 'mango', 'quartz', 'harbor', 'maple', 'velvet', 'linen', 'amber', 'sable'];
    const w1 = words[Math.floor(Math.random() * words.length)];
    const w2 = words[Math.floor(Math.random() * words.length)];
    const pass = w1 + '-' + w2 + '-' + Math.floor(10 + Math.random() * 89);
    el.roomInput.value = code;
    el.passInput.value = pass;
    if (!el.nameInput.value.trim()) el.nameInput.value = 'Me';
    el.gateError.textContent = '';
    toast('Room created — share the code and passphrase, then tap Open messages.');
  });

  // "Create friend code" ONLY creates + shows the code (the button then
  // relabels to "Enter my room"). It does not dump the creator into an
  // empty chat. The other phone pastes the code under "Add a friend" and
  // lands in the shared room (auto-accepted, no approval step); the
  // creator taps "Enter my room" whenever ready and sees any backlog.
  el.createFriendBtn.addEventListener('click', async () => {
    if (!friendCode) {
      friendCode = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
      localStorage.setItem(FRIEND_CODE_KEY, friendCode);
      showFriendCode();
      el.gateError.textContent = '';
      toast('Code created — copy and send it to your friend');
      return;
    }
    const name = el.nameInput.value.trim() || localStorage.getItem(NAME_KEY) || 'Me';
    el.nameInput.value = name;
    el.gateError.textContent = '';
    el.createFriendBtn.disabled = true;
    try {
      const pair = await friendCodeToRoomPass(friendCode);
      await joinRoom(pair.room, pair.pass, name);
      localStorage.setItem(NAME_KEY, name);
      showFriendCode();
    } catch (err) {
      el.gateError.textContent = err.message || 'Could not connect.';
    } finally {
      el.createFriendBtn.disabled = false;
    }
  });

  el.copyFriendBtn.addEventListener('click', () => { copyFriendCode(); });
  if (el.optCopyFriendBtn) el.optCopyFriendBtn.addEventListener('click', () => { copyFriendCode(); });

  el.addFriendBtn.addEventListener('click', async () => {
    el.gateError.textContent = '';
    const code = (el.friendInput.value || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (!/^[A-Z2-7]{32}$/.test(code)) {
      el.gateError.textContent = 'Friend code should be 32 letters/numbers — copy it exactly.';
      return;
    }
    const name = el.nameInput.value.trim() || localStorage.getItem(NAME_KEY) || 'Me';
    el.nameInput.value = name;
    el.addFriendBtn.disabled = true;
    try {
      const pair = await friendCodeToRoomPass(code);
      await joinRoom(pair.room, pair.pass, name);
      friendCode = code;
      localStorage.setItem(FRIEND_CODE_KEY, code);
      localStorage.setItem(NAME_KEY, name);
      showFriendCode();
      toast('Friend added — you can chat now');
    } catch (err) {
      el.gateError.textContent = err.message || 'Could not connect.';
    } finally {
      el.addFriendBtn.disabled = false;
    }
  });

  // ---------------------------------------------------------------------------
  // Voice / video calls (WebRTC). Media is peer-to-peer (DTLS-SRTP encrypted);
  // the relay only carries encrypted signaling (offer/answer/ICE/bye) inside
  // ordinary room messages marked with CALL_PREFIX, so no server change is
  // needed and signal content never touches the server in plaintext.
  // ---------------------------------------------------------------------------
  const CALL_PREFIX = String.fromCharCode(1) + 'CALL:';
  let pc = null, localStream = null, remoteStream = null;
  let callState = 'idle', activeCallId = null, callMode = 'audio';
  let pendingOffer = null, remoteIceQueue = [], ringTimer = null, lastPeerName = '';
  let callTimerId = null, callConnectedAt = 0;
  let iceRestarts = 0, iceWatchTimer = null;
  function isSignalText(text) { return typeof text === 'string' && text.indexOf(CALL_PREFIX) === 0; }
  async function sendSignal(obj) {
    if (!cryptoKey || !session) return;
    try { await sendMessage(CALL_PREFIX + JSON.stringify(obj), 'signal', true); } catch { /* transport retries via polling */ }
  }
  function peerLabel() { return lastPeerName || 'your friend'; }
  function fmtCallDuration(ms) { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function stopCallTimer() { if (callTimerId) { clearInterval(callTimerId); callTimerId = null; } }
  function startCallTimer() {
    if (callTimerId) return;
    callConnectedAt = Date.now();
    if (el.callStatus) el.callStatus.textContent = 'Connected · 00:00';
    callTimerId = setInterval(() => {
      if (callState !== 'connected') { stopCallTimer(); return; }
      if (el.callStatus) el.callStatus.textContent = 'Connected · ' + fmtCallDuration(Date.now() - callConnectedAt);
    }, 1000);
  }
  function setCallStatus(t) { if (el.callStatus) el.callStatus.textContent = t; if (t === 'Connected') startCallTimer(); }
  function setCallPeer(t) {
    if (el.callPeer) el.callPeer.textContent = t;
    if (el.callAvatar) { const nm = (t || '').trim(); const ch = (nm && nm !== 'your friend') ? nm.charAt(0) : '?'; el.callAvatar.textContent = ch.toUpperCase(); }
  }
  function updateCallButtons() {
    const incoming = callState === 'incoming';
    const inCall = callState === 'calling' || callState === 'connected' || callState === 'connecting';
    if (el.callOverlay) {
      el.callOverlay.classList.toggle('is-incoming', incoming);
      el.callOverlay.classList.toggle('is-calling', callState === 'calling' || callState === 'connecting');
      el.callOverlay.classList.toggle('is-connected', callState === 'connected');
    }
    if (el.callAcceptBtn) el.callAcceptBtn.classList.toggle('hidden', !incoming);
    if (el.callDeclineBtn) el.callDeclineBtn.classList.toggle('hidden', !incoming);
    if (el.callHangupBtn) el.callHangupBtn.classList.toggle('hidden', !inCall);
    if (el.callMuteBtn) el.callMuteBtn.classList.toggle('hidden', !inCall);
    if (el.callCamBtn) el.callCamBtn.classList.toggle('hidden', !(inCall && callMode === 'video'));
  }
  function showCallUI() {
    if (!el.callOverlay) return;
    el.callOverlay.classList.toggle('video', callMode === 'video');
    el.callOverlay.classList.toggle('audio-only', callMode !== 'video');
    if (el.callModeLabel) el.callModeLabel.textContent = callMode === 'video' ? 'Video call' : 'Voice call';
    el.callOverlay.classList.remove('hidden');
    updateCallButtons();
  }
  function hideCallUI() { if (el.callOverlay) el.callOverlay.classList.add('hidden'); }
  function attachLocal() {
    if (el.localVideo && localStream) {
      el.localVideo.srcObject = localStream;
      el.localVideo.classList.add('has-stream');
      const pr = el.localVideo.play(); if (pr && pr.catch) pr.catch(() => {});
    }
  }
  function attachRemote() {
    if (el.remoteVideo && remoteStream) {
      el.remoteVideo.srcObject = remoteStream;
      const pr = el.remoteVideo.play(); if (pr && pr.catch) pr.catch(() => {});
    }
  }
  async function setNativeCallAudio(on) {
    try {
      const cap = window.Capacitor;
      if (!cap) return;
      let plugin = cap.Plugins && cap.Plugins.CallAudio;
      if (!plugin && typeof cap.registerPlugin === 'function') {
        try { plugin = cap.registerPlugin('CallAudio'); } catch { plugin = null; }
      }
      if (!plugin || !plugin.setCallAudioMode) return;
      const p = plugin.setCallAudioMode({ enabled: !!on });
      if (p && p.then) return await Promise.race([p, new Promise((r) => setTimeout(() => r(null), on ? 2500 : 800))]);
      return null;
    } catch { return null; /* native audio routing is best-effort */ }
  }
  let wakeLockObj = null;
  async function acquireWakeLock() {
    try {
      if (wakeLockObj) return;
      if (!navigator.wakeLock || !navigator.wakeLock.request) return;
      wakeLockObj = await navigator.wakeLock.request('screen');
      wakeLockObj.addEventListener('release', () => { wakeLockObj = null; });
    } catch { wakeLockObj = null; }
  }
  function releaseWakeLock() {
    try {
      if (wakeLockObj) { wakeLockObj.release().catch(() => {}); wakeLockObj = null; }
    } catch { wakeLockObj = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && callState !== 'idle') acquireWakeLock();
  });

  async function getCallMedia(mode) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Calls are not supported on this device.');
    await setNativeCallAudio(true);
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: mode === 'video' ? { facingMode: 'user' } : false
    });
    acquireWakeLock();
    return stream;
  }
  function restartIceIfNeeded() {
    if (!pc || !activeCallId || iceRestarts >= 2) return false;
    if (pc.connectionState === 'connected') return true;
    iceRestarts++;
    setCallStatus('Reconnecting…');
    (async () => {
      try {
        pc.restartIce();
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        await sendSignal({ t: 'offer', callId: activeCallId, mode: callMode, fromName: session ? session.name : undefined, sdp: offer.sdp, restart: true });
      } catch { /* ignore */ }
    })();
    return true;
  }
  function makePeerConnection(callId) {
    const conn = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] });
    conn.onicecandidate = (e) => { if (e.candidate) sendSignal({ t: 'ice', callId, candidate: e.candidate.toJSON() }); };
    conn.ontrack = (e) => {
      if (e.streams && e.streams[0]) remoteStream = e.streams[0];
      if (!remoteStream) remoteStream = new MediaStream();
      if (e.track && remoteStream.getTracks().indexOf(e.track) < 0) remoteStream.addTrack(e.track);
      attachRemote();
    };
    conn.onconnectionstatechange = () => {
      if (!pc || conn !== pc) return;
      if (conn.connectionState === 'connected') {
        callState = 'connected';
        iceRestarts = 0;
        clearTimeout(ringTimer);
        clearTimeout(iceWatchTimer);
        setCallPeer(peerLabel());
        setCallStatus('Connected');
        updateCallButtons();
        attachRemote();
        attachLocal();
      } else if (conn.connectionState === 'disconnected') {
        if (callState === 'connected' || callState === 'connecting' || callState === 'calling') {
          setCallStatus('Reconnecting…');
          clearTimeout(iceWatchTimer);
          iceWatchTimer = setTimeout(() => {
            if (pc && conn === pc && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')) {
              if (!restartIceIfNeeded()) { toast('Network trouble — call ended'); endCall(true); }
            }
          }, 6000);
        }
      } else if (conn.connectionState === 'connecting') {
        clearTimeout(iceWatchTimer);
        iceWatchTimer = setTimeout(() => {
          if (pc && conn === pc && pc.connectionState !== 'connected' && (callState === 'connecting' || callState === 'calling')) {
            if (!restartIceIfNeeded()) { toast('Network trouble — call ended'); endCall(true); }
          }
        }, 15000);
      } else if (conn.connectionState === 'failed' || conn.connectionState === 'closed') {
        if (callState === 'calling' || callState === 'connected' || callState === 'connecting') {
          clearTimeout(iceWatchTimer);
          if (!restartIceIfNeeded()) { toast('Network trouble — call ended'); endCall(true); }
        }
      }
    };
    return conn;
  }
  async function flushIceQueue() {
    if (!pc) return;
    const q = remoteIceQueue; remoteIceQueue = [];
    for (const c of q) { try { await pc.addIceCandidate(c); } catch { /* ignore */ } }
  }
  function cleanupCall() {
    releaseWakeLock();
    setNativeCallAudio(false);
    clearTimeout(ringTimer); ringTimer = null;
    clearTimeout(iceWatchTimer); iceWatchTimer = null;
    iceRestarts = 0;
    stopCallTimer();
    if (localStream) { localStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } }); localStream = null; }
    if (pc) { try { pc.close(); } catch { /* ignore */ } pc = null; }
    remoteStream = null;
    if (el.remoteVideo) el.remoteVideo.srcObject = null;
    if (el.localVideo) { el.localVideo.srcObject = null; el.localVideo.classList.remove('has-stream'); }
    pendingOffer = null; activeCallId = null; callState = 'idle'; remoteIceQueue = [];
    if (el.callMuteBtn) { el.callMuteBtn.classList.remove('off'); const ml = el.callMuteBtn.querySelector('.call-btn-label'); if (ml) ml.textContent = 'Mute'; el.callMuteBtn.setAttribute('aria-label', 'Mute'); }
    if (el.callCamBtn) { el.callCamBtn.classList.remove('off'); const cl = el.callCamBtn.querySelector('.call-btn-label'); if (cl) cl.textContent = 'Camera'; el.callCamBtn.setAttribute('aria-label', 'Camera on/off'); }
    hideCallUI();
    updateCallButtons();
  }
  async function endCall(sendBye) {
    const id = activeCallId;
    if (sendBye && id) await sendSignal({ t: 'bye', callId: id });
    cleanupCall();
  }
  async function declineCall() {
    const id = pendingOffer ? pendingOffer.callId : activeCallId;
    if (id) await sendSignal({ t: 'bye', callId: id, reason: 'declined' });
    cleanupCall();
  }
  async function startCall(mode) {
    if (!session || !cryptoKey) { toast('Open the chat first'); return; }
    if (callState !== 'idle') { toast(callState === 'incoming' ? 'Accept or decline the incoming call first' : 'A call is already in progress'); return; }
    discardRecording();
    callMode = mode;
    activeCallId = Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
    pendingOffer = null; remoteIceQueue = []; remoteStream = null; iceRestarts = 0;
    setCallPeer(peerLabel());
    setCallStatus('Getting permission…');
    showCallUI();
    try { localStream = await getCallMedia(mode); }
    catch (err) { cleanupCall(); toast('Microphone/camera permission denied'); return; }
    attachLocal();
    pc = makePeerConnection(activeCallId);
    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal({ t: 'offer', callId: activeCallId, mode, fromName: session.name, sdp: offer.sdp });
      callState = 'calling';
      setCallStatus('Calling…');
      updateCallButtons();
      clearTimeout(ringTimer);
      ringTimer = setTimeout(() => { if (callState === 'calling') { toast('No answer'); endCall(true); } }, 45000);
    } catch (err) { cleanupCall(); toast('Could not start call'); }
  }
  async function acceptCall() {
    const offer = pendingOffer;
    if (!offer || callState !== 'incoming') return;
    callMode = offer.mode || 'audio';
    activeCallId = offer.callId;
    setCallPeer(offer.fromName || peerLabel());
    setCallStatus('Getting permission…');
    showCallUI();
    try { localStream = await getCallMedia(callMode); }
    catch (err) { await declineCall(); toast('Microphone/camera permission denied'); return; }
    attachLocal();
    pc = makePeerConnection(activeCallId);
    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      await flushIceQueue();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendSignal({ t: 'answer', callId: activeCallId, sdp: answer.sdp });
      pendingOffer = null;
      iceRestarts = 0;
      callState = pc.connectionState === 'connected' ? 'connected' : 'connecting';
      clearTimeout(ringTimer);
      setCallStatus(callState === 'connected' ? 'Connected' : 'Connecting…');
      updateCallButtons();
    } catch (err) { toast('Could not answer call'); cleanupCall(); }
  }
  async function handleSignal(obj, msg) {
    if (!obj || !msg || msg.deviceId === deviceId) return;
    if (obj.fromName) lastPeerName = obj.fromName;
    else if (msg.sender && session && msg.sender !== session.name) lastPeerName = msg.sender;
    if (obj.t === 'offer') {
      if (obj.restart && pc && obj.callId === activeCallId && (callState === 'connected' || callState === 'connecting' || callState === 'calling')) {
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: obj.sdp });
          await flushIceQueue();
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          await sendSignal({ t: 'answer', callId: activeCallId, sdp: ans.sdp });
          if (callState !== 'connected') { callState = 'connecting'; setCallStatus('Reconnecting…'); }
        } catch { /* ignore */ }
        return;
      }
      if (callState !== 'idle' || pendingOffer) { sendSignal({ t: 'busy', callId: obj.callId }); return; }
      if (Date.now() - (msg.ts || 0) > 120000) return; // stale offer from history sync
      pendingOffer = { callId: obj.callId, mode: obj.mode === 'video' ? 'video' : 'audio', sdp: obj.sdp, fromName: obj.fromName || msg.sender || 'Your friend' };
      activeCallId = obj.callId; callMode = pendingOffer.mode; callState = 'incoming';
      setCallPeer(pendingOffer.fromName);
      setCallStatus(callMode === 'video' ? 'Incoming video call…' : 'Incoming voice call…');
      showCallUI();
      if (!chatOpen) showWeatherAlert(msg.id); // disguised notification while locked
      clearTimeout(ringTimer);
      ringTimer = setTimeout(() => {
        if (callState === 'incoming' && pendingOffer && pendingOffer.callId === obj.callId) cleanupCall();
      }, 60000);
    } else if (obj.t === 'answer') {
      if (pc && obj.callId === activeCallId && (callState === 'calling' || callState === 'connecting' || callState === 'connected') && pc.signalingState === 'have-local-offer') {
        try {
          await pc.setRemoteDescription({ type: 'answer', sdp: obj.sdp });
          await flushIceQueue();
          clearTimeout(ringTimer);
          setCallPeer(peerLabel());
          if (pc.connectionState !== 'connected' && callState !== 'connected') {
            callState = 'connecting';
            setCallStatus(iceRestarts ? 'Reconnecting…' : 'Connecting…');
          }
          updateCallButtons();
        } catch { /* ignore */ }
      }
    } else if (obj.t === 'ice') {
      if (!obj.candidate) return;
      if (pc && obj.callId === activeCallId && pc.remoteDescription) {
        try { await pc.addIceCandidate(obj.candidate); } catch { /* ignore */ }
      } else if (obj.callId === activeCallId || (pendingOffer && obj.callId === pendingOffer.callId)) {
        remoteIceQueue.push(obj.candidate);
      }
    } else if (obj.t === 'busy') {
      if (obj.callId === activeCallId && callState === 'calling') { toast('Your friend is busy'); cleanupCall(); }
    } else if (obj.t === 'bye') {
      if (obj.callId === activeCallId || (pendingOffer && obj.callId === pendingOffer.callId)) {
        const wasIncoming = callState === 'incoming';
        cleanupCall();
        if (!wasIncoming) toast('Call ended');
      }
    }
  }
  if (el.voiceCallBtn) el.voiceCallBtn.addEventListener('click', () => startCall('audio'));
  if (el.videoCallBtn) el.videoCallBtn.addEventListener('click', () => startCall('video'));
  if (el.callAcceptBtn) el.callAcceptBtn.addEventListener('click', acceptCall);
  if (el.callDeclineBtn) el.callDeclineBtn.addEventListener('click', declineCall);
  if (el.callHangupBtn) el.callHangupBtn.addEventListener('click', () => endCall(true));
  if (el.callOverlay) el.callOverlay.addEventListener('pointerdown', () => { attachRemote(); attachLocal(); });
  if (el.callMuteBtn) el.callMuteBtn.addEventListener('click', () => {
    if (!localStream) return;
    const tr = localStream.getAudioTracks()[0];
    if (!tr) return;
    tr.enabled = !tr.enabled;
    el.callMuteBtn.classList.toggle('off', !tr.enabled);
    el.callMuteBtn.setAttribute('aria-label', tr.enabled ? 'Mute' : 'Unmute');
    const ml = el.callMuteBtn.querySelector('.call-btn-label'); if (ml) ml.textContent = tr.enabled ? 'Mute' : 'Muted';
  });
  if (el.callCamBtn) el.callCamBtn.addEventListener('click', () => {
    if (!localStream) return;
    const tracks = localStream.getVideoTracks();
    if (!tracks.length) return;
    tracks.forEach((tr) => { tr.enabled = !tr.enabled; });
    el.callCamBtn.classList.toggle('off', !tracks[0].enabled);
    const cl = el.callCamBtn.querySelector('.call-btn-label'); if (cl) cl.textContent = tracks[0].enabled ? 'Camera' : 'Off';
  });

  el.composer.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = el.msgInput.value.trim();
    if (!text || !cryptoKey || !session) return;
    el.msgInput.value = '';
    el.msgInput.style.height = 'auto';
    await sendMessage(text, 'text');
  });
  // ---------------------------------------------------------------------------
  // Voice memos: tap mic -> recording bar -> send/cancel. A memo travels as
  // an 'image' kind message whose decrypted text is an audio data URL; the
  // renderer turns data:audio URLs into an <audio> player.
  // ---------------------------------------------------------------------------
  const REC_MAX_MS = 120000;
  let recStream = null;
  let recRecorder = null;
  let recChunks = [];
  let recStartedAt = 0;
  let recTimerId = null;
  let recAutoId = null;

  function pickAudioMime() {
    const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg'];
    try {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
        for (const c of candidates) if (MediaRecorder.isTypeSupported(c)) return c;
      }
    } catch { /* fall through to default */ }
    return '';
  }

  function setComposerRecording(on) {
    el.attachBtn.classList.toggle('hidden', on);
    el.msgInput.classList.toggle('hidden', on);
    el.micBtn.classList.toggle('hidden', on);
    el.sendBtn.classList.toggle('hidden', on);
    el.recBar.classList.toggle('hidden', !on);
  }

  function formatRecTime(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function cleanupRecording() {
    setNativeCallAudio(false);
    clearInterval(recTimerId); recTimerId = null;
    clearTimeout(recAutoId); recAutoId = null;
    if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; }
    recRecorder = null;
    recChunks = [];
    setComposerRecording(false);
  }

  function discardRecording() {
    if (!recRecorder && !recStream) return;
    try { if (recRecorder && recRecorder.state !== 'inactive') recRecorder.stop(); } catch { /* ignore */ }
    cleanupRecording();
  }

  async function startRecording() {
    if (recRecorder || callState !== 'idle') return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      toast('Voice memos are not supported on this device.');
      return;
    }
    try {
      const audioInfo = await setNativeCallAudio(true);
      // Call-audio mode is only useful with a live Bluetooth SCO device
      // (earbuds). With none present it can leave the mic routed to a dead
      // path and the recording comes out unplayable - restore normal mode.
      if (!audioInfo || !audioInfo.bluetooth) await setNativeCallAudio(false);
      recStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
    } catch {
      setNativeCallAudio(false);
      toast('Microphone permission denied — allow mic access for Weather.');
      return;
    }
    const mime = pickAudioMime();
    recChunks = [];
    try {
      recRecorder = mime ? new MediaRecorder(recStream, { mimeType: mime, audioBitsPerSecond: 96000 }) : new MediaRecorder(recStream);
    } catch {
      cleanupRecording();
      toast('Could not start recording on this device.');
      return;
    }
    recRecorder.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
    recRecorder.onstop = finishRecording;
    recRecorder.start(250);
    recStartedAt = Date.now();
    el.recTime.textContent = '00:00';
    setComposerRecording(true);
    recTimerId = setInterval(() => { el.recTime.textContent = formatRecTime(Date.now() - recStartedAt); }, 250);
    recAutoId = setTimeout(() => stopRecording(true), REC_MAX_MS);
  }

  function stopRecording(send) {
    if (!recRecorder) return;
    recRecorder._recSend = send;
    try { recRecorder.stop(); } catch { cleanupRecording(); }
  }

  async function blobPlayable(blob) {
    try {
      if (!blob || !blob.size) return false;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return true;
      const buf = await blob.arrayBuffer();
      const ctx = new Ctx();
      try { await ctx.decodeAudioData(buf); return true; }
      catch { return false; }
      finally { try { await ctx.close(); } catch { /* ignore */ } }
    } catch { return false; }
  }

  async function finishRecording() {
    const send = !!(recRecorder && recRecorder._recSend);
    const mime = (recRecorder && recRecorder.mimeType) || 'audio/mp4';
    const chunks = recChunks.slice();
    cleanupRecording();
    if (!send || !chunks.length) return;
    try {
      const blob = new Blob(chunks, { type: mime });
      if (blob.size > 8 * 1024 * 1024) { toast('Voice memo too large.'); return; }
      if (!(await blobPlayable(blob))) {
        toast('That recording came out empty — check your mic/earbuds and tap the mic to try again.');
        return;
      }
      const dataUrl = await readFileAsDataUrl(blob);
      await sendMessage(dataUrl, 'image');
      if (chatOpen) toast('Voice memo sent.');
    } catch (err) {
      toast(err.message || 'Could not send voice memo.');
    }
  }

  el.micBtn.addEventListener('click', startRecording);
  el.recCancelBtn.addEventListener('click', () => stopRecording(false));
  el.recSendBtn.addEventListener('click', () => stopRecording(true));

  // ---------------------------------------------------------------------------
  // Attach: in-app gallery + camera (Instagram-style). The system file picker
  // is only a fallback; opening it gets a lock grace window so returning from
  // it does not trigger auto-cover locking.
  // ---------------------------------------------------------------------------
  const mg = {
    sheet: $('mediaSheet'), grid: $('mediaGrid'), status: $('mediaStatus'),
    empty: $('mediaEmpty'), fallbackBtn: $('mediaFallbackBtn'), cameraBtn: $('mediaCameraBtn'),
    closeBtn: $('closeMedia'), multiBtn: $('mediaMultiBtn'), filters: $('mediaFilters'), previewBar: $('mediaPreviewBar'), previewImg: $('mediaPreviewImg'),
    previewVideo: $('mediaPreviewVideo'), previewName: $('mediaPreviewName'), previewMeta: $('mediaPreviewMeta'),
    sendBtn: $('mediaSendBtn'),
    overlay: $('cameraOverlay'), video: $('cameraVideo'), previewPhoto: $('cameraPreviewImg'),
    closeCamBtn: $('cameraCloseBtn'), galleryBtn: $('cameraGalleryBtn'), shutterBtn: $('cameraShutterBtn'),
    flipBtn: $('cameraFlipBtn'), modeLabel: $('cameraModeLabel'), recLabel: $('cameraRecLabel'),
    recTime: $('cameraRecTime'), previewBarC: $('cameraPreviewBar'), discardBtn: $('cameraDiscardBtn'),
    sendCamBtn: $('cameraSendBtn'), camInput: $('cameraInput'),
  };
  let galleryOpen = false;
  let suppressAutoLockUntil = 0;
  function suppressAutoLock(ms) { suppressAutoLockUntil = Date.now() + (ms || 120000); }
  window.addEventListener('focus', () => { suppressAutoLockUntil = 0; });

  function mediaGalleryPlugin() {
    const Cap = window.Capacitor;
    if (!Cap) return null;
    if (Cap.Plugins && Cap.Plugins.MediaGallery) return Cap.Plugins.MediaGallery;
    if (typeof Cap.registerPlugin === 'function') {
      try { return Cap.registerPlugin('MediaGallery'); } catch { return null; }
    }
    return null;
  }
  function withTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
  }
  function fmtBytes(n) {
    if (!n || n <= 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function fmtDurationMs(ms) {
    const s = Math.max(0, Math.round((ms || 0) / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function handleMediaFile(file) {
    if (!file) return;
    try {
      if (file.type.startsWith('video/')) {
        if (file.size > SHARE_MAX_BYTES) { toast('Video too large (max 25 MB).'); return; }
        toast('Sending video…');
        const dataUrl = await readFileAsDataUrl(file);
        await sendMessage(dataUrl, 'image');
      } else {
        toast('Compressing photo…');
        const dataUrl = await compressImage(file);
        await sendMessage(dataUrl, 'image');
      }
    } catch (err) {
      toast(err.message || 'Could not attach image.');
    }
  }
  function openLegacyPicker() {
    suppressAutoLock(120000);
    el.imageInput.click();
  }
  function openLegacyCamera() {
    suppressAutoLock(120000);
    mg.camInput.click();
  }

  let mediaItems = [];
  const MEDIA_PAGE = 90;
  let mediaOffset = 0;
  let mediaTotal = 0;
  let mediaLoadingMore = false;
  const mediaSeen = new Set();
  let mediaFilter = 'all';
  let mediaMultiMode = false;
  const mediaMultiSel = new Map();
  let selectedMedia = null;
  let selectedPreviewUrl = '';
  let mediaSelectSeq = 0;
  function clearMediaSelection() {
    selectedMedia = null;
    mediaSelectSeq += 1;
    mg.previewBar.classList.add('hidden');
    mg.grid.querySelectorAll('.media-thumb.selected').forEach((b) => b.classList.remove('selected'));
    if (selectedPreviewUrl) { URL.revokeObjectURL(selectedPreviewUrl); selectedPreviewUrl = ''; }
    mg.previewVideo.removeAttribute('src');
    mg.previewImg.classList.add('hidden');
    mg.previewVideo.classList.add('hidden');
    mg.sendBtn.disabled = true;
    mg.sendBtn.textContent = 'Send';
  }
  function closeMediaSheet() {
    galleryOpen = false;
    mediaMultiSel.clear();
    if (mediaMultiMode) setMediaMultiMode(false);
    mediaLoadingMore = false;
    if (mediaMoreObserver) { mediaMoreObserver.disconnect(); mediaMoreObserver = null; }
    mg.sheet.classList.add('hidden');
    clearMediaSelection();
  }
  function showMediaFallback(msg) {
    mg.status.textContent = msg || '';
    mg.status.classList.toggle('hidden', !msg);
    mg.grid.innerHTML = '';
    mg.empty.classList.remove('hidden');
  }
  let thumbObserver = null;
  let thumbActive = 0;
  const thumbQueue = [];
  function pumpThumbQueue() {
    while (thumbActive < 4 && thumbQueue.length) {
      const job = thumbQueue.shift();
      thumbActive += 1;
      loadItemThumbNow(job).then(
        () => { thumbActive -= 1; pumpThumbQueue(); },
        () => { thumbActive -= 1; pumpThumbQueue(); }
      );
    }
  }
  async function loadItemThumbNow(job) {
    const item = job.item, img = job.img, ph = job.ph;
    if (!item || !img || img.dataset.loaded) return;
    const plugin = mediaGalleryPlugin();
    if (!plugin || typeof plugin.getMediaThumb !== 'function') return;
    try {
      const res = await withTimeout(plugin.getMediaThumb({ id: String(item.id), kind: item.kind }), 15000);
      if (res && res.thumb) {
        item.thumb = res.thumb;
        img.src = res.thumb;
        img.classList.remove('hidden');
        img.dataset.loaded = '1';
        if (ph) ph.classList.add('hidden');
      }
    } catch { /* keep placeholder */ }
  }
  function queueItemThumb(btn, item, img, ph) {
    const job = { item, img, ph };
    if ('IntersectionObserver' in window) {
      if (!thumbObserver) {
        thumbObserver = new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (e.isIntersecting && e.target._thumbJob) {
              thumbQueue.push(e.target._thumbJob);
              e.target._thumbJob = null;
              thumbObserver.unobserve(e.target);
              pumpThumbQueue();
            }
          }
        }, { root: mg.grid, rootMargin: '260px' });
      }
      btn._thumbJob = job;
      thumbObserver.observe(btn);
    } else {
      thumbQueue.push(job);
      pumpThumbQueue();
    }
  }
  let mediaSentinel = null;
  let mediaMoreObserver = null;
  function placeMediaSentinel() {
    if (!mediaSentinel) {
      mediaSentinel = document.createElement('div');
      mediaSentinel.className = 'media-load-sentinel';
      mediaSentinel.setAttribute('aria-hidden', 'true');
    }
    mg.grid.appendChild(mediaSentinel);
    if (!mediaMoreObserver && 'IntersectionObserver' in window) {
      mediaMoreObserver = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) loadMoreMedia();
        }
      }, { root: mg.grid, rootMargin: '600px' });
    }
    if (mediaMoreObserver) mediaMoreObserver.observe(mediaSentinel);
  }
  async function loadMoreMedia() {
    if (!galleryOpen || mediaLoadingMore) return;
    if (mediaTotal > 0 && mediaOffset >= mediaTotal) return;
    const plugin = mediaGalleryPlugin();
    if (!plugin || typeof plugin.getMedia !== 'function') return;
    mediaLoadingMore = true;
    try {
      const res = await withTimeout(plugin.getMedia({ limit: MEDIA_PAGE, offset: mediaOffset }), 45000);
      if (!galleryOpen) return;
      const items = (res && res.items) || [];
      if (typeof res.total === 'number') mediaTotal = res.total;
      mediaOffset += items.length;
      if (!items.length) { mediaTotal = mediaOffset; return; }
      const fresh = [];
      for (const item of items) {
        const key = item.kind + ':' + item.id;
        if (mediaSeen.has(key)) continue;
        mediaSeen.add(key);
        fresh.push(item);
      }
      if (fresh.length) {
        mediaItems = mediaItems.concat(fresh);
        renderMediaGrid(fresh, true);
      } else {
        placeMediaSentinel();
      }
      if (typeof res.total !== 'number' && items.length < MEDIA_PAGE) mediaTotal = mediaOffset;
    } catch {
      mediaTotal = mediaOffset;
    } finally {
      mediaLoadingMore = false;
    }
  }
  function renderMediaGrid(items, appendMode) {
    if (!appendMode) {
      if (thumbObserver) thumbObserver.disconnect();
      thumbQueue.length = 0;
      mg.grid.innerHTML = '';
    }
    items.forEach((item) => {
      if (mediaFilter !== 'all' && item.kind !== mediaFilter) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'media-thumb';
      btn.dataset.kind = item.kind;
      btn.dataset.id = item.id;
      if (mediaMultiMode && mediaMultiSel.has(item.kind + ':' + item.id)) btn.classList.add('selected');
      btn.setAttribute('aria-label', (item.kind === 'video' ? 'Select video ' : 'Select photo ') + (item.name || ''));
      const ph = document.createElement('span');
      ph.className = 'media-thumb-ph';
      ph.textContent = item.kind === 'video' ? '▶' : '▣';
      btn.appendChild(ph);
      const img = document.createElement('img');
      img.className = 'media-thumb-img hidden';
      img.alt = '';
      img.loading = 'lazy';
      if (item.thumb) {
        img.src = item.thumb;
        img.classList.remove('hidden');
        img.dataset.loaded = '1';
        ph.classList.add('hidden');
      }
      btn.appendChild(img);
      if (item.kind === 'video') {
        const badge = document.createElement('span');
        badge.className = 'media-badge';
        badge.textContent = '▶ ' + fmtDurationMs(item.durationMs);
        btn.appendChild(badge);
      }
      btn.addEventListener('click', () => {
        if (mediaMultiMode) toggleMultiMedia(item, btn);
        else selectMediaItem(item, btn);
      });
      mg.grid.appendChild(btn);
      if (!img.dataset.loaded) queueItemThumb(btn, item, img, ph);
    });
    placeMediaSentinel();
  }
  function updateMultiPreviewBar() {
    const n = mediaMultiSel.size;
    if (!n) {
      mg.previewBar.classList.add('hidden');
      mg.sendBtn.disabled = true;
      mg.sendBtn.textContent = 'Send';
      return;
    }
    mg.previewBar.classList.remove('hidden');
    mg.previewImg.classList.add('hidden');
    mg.previewVideo.classList.add('hidden');
    mg.previewName.textContent = n + (n === 1 ? ' item' : ' items') + ' selected';
    let total = 0;
    mediaMultiSel.forEach((it) => { total += it.size || 0; });
    mg.previewMeta.textContent = total ? fmtBytes(total) : '';
    mg.sendBtn.disabled = false;
    mg.sendBtn.textContent = 'Send (' + n + ')';
  }
  function toggleMultiMedia(item, btn) {
    const key = item.kind + ':' + item.id;
    if (mediaMultiSel.has(key)) {
      mediaMultiSel.delete(key);
      btn.classList.remove('selected');
    } else {
      mediaMultiSel.set(key, item);
      btn.classList.add('selected');
    }
    updateMultiPreviewBar();
  }
  function clearMultiSelection() {
    mediaMultiSel.clear();
    mg.grid.querySelectorAll('.media-thumb.selected').forEach((b) => b.classList.remove('selected'));
    updateMultiPreviewBar();
  }
  function setMediaMultiMode(on) {
    mediaMultiMode = !!on;
    mg.sheet.classList.toggle('multi', mediaMultiMode);
    if (mg.multiBtn) {
      mg.multiBtn.setAttribute('aria-pressed', mediaMultiMode ? 'true' : 'false');
      mg.multiBtn.textContent = mediaMultiMode ? 'Cancel' : 'Select';
    }
    clearMediaSelection();
    clearMultiSelection();
  }
  async function sendMultiMedia() {
    const items = [...mediaMultiSel.values()];
    if (!items.length) return;
    const plugin = mediaGalleryPlugin();
    if (!plugin || typeof plugin.getMediaItem !== 'function') return;
    closeMediaSheet();
    let sent = 0;
    for (const item of items) {
      try {
        toast('Sending ' + (sent + 1) + ' of ' + items.length + '…');
        const res = await withTimeout(plugin.getMediaItem({ id: String(item.id), kind: item.kind }), 30000);
        if (!res || res.toolarge || !res.base64) { toast('Skipped a file that is too large.'); continue; }
        const mime = res.mime || item.mime || (item.kind === 'video' ? 'video/mp4' : 'image/jpeg');
        const bytes = base64ToBytes(res.base64);
        if (item.kind === 'video') {
          if (bytes.length > SHARE_MAX_BYTES) { toast('Skipped a video over 25 MB.'); continue; }
          const dataUrl = await readFileAsDataUrl(new Blob([bytes], { type: mime }));
          await sendMessage(dataUrl, 'image');
        } else {
          const file = new File([bytes], item.name || 'photo.jpg', { type: mime });
          const dataUrl = await compressImage(file);
          await sendMessage(dataUrl, 'image');
        }
        sent += 1;
      } catch { /* keep sending the rest */ }
    }
    if (sent) toast(sent === 1 ? 'Sent 1 item.' : 'Sent ' + sent + ' items.');
  }

  async function selectMediaItem(item, btn) {
    clearMediaSelection();
    const seq = mediaSelectSeq;
    btn.classList.add('selected');
    mg.previewBar.classList.remove('hidden');
    mg.previewName.textContent = item.name || (item.kind === 'video' ? 'Video' : 'Photo');
    const metaParts = [];
    if (item.width && item.height) metaParts.push(item.width + '×' + item.height);
    if (item.kind === 'video' && item.durationMs) metaParts.push(fmtDurationMs(item.durationMs));
    if (item.size) metaParts.push(fmtBytes(item.size));
    mg.previewMeta.textContent = metaParts.join(' · ');
    if (item.kind === 'image' && item.thumb) {
      mg.previewImg.src = item.thumb;
      mg.previewImg.classList.remove('hidden');
    }
    mg.sendBtn.disabled = true;
    mg.sendBtn.textContent = 'Loading…';
    const plugin = mediaGalleryPlugin();
    if (!plugin || typeof plugin.getMediaItem !== 'function') return;
    try {
      const res = await withTimeout(plugin.getMediaItem({ id: String(item.id), kind: item.kind }), 30000);
      if (seq !== mediaSelectSeq) return;
      if (!res || res.toolarge || !res.base64) {
        toast('File too large.');
        mg.previewBar.classList.add('hidden');
        btn.classList.remove('selected');
        return;
      }
      const mime = res.mime || item.mime || (item.kind === 'video' ? 'video/mp4' : 'image/jpeg');
      const bytes = base64ToBytes(res.base64);
      selectedMedia = { item, mime, bytes };
      if (item.kind === 'video') {
        if (bytes.length > SHARE_MAX_BYTES) {
          toast('Video too large (max 25 MB).');
          selectedMedia = null;
          mg.previewBar.classList.add('hidden');
          btn.classList.remove('selected');
          return;
        }
        if (selectedPreviewUrl) URL.revokeObjectURL(selectedPreviewUrl);
        selectedPreviewUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
        mg.previewVideo.src = selectedPreviewUrl;
        mg.previewVideo.classList.remove('hidden');
        const pr = mg.previewVideo.play();
        if (pr && pr.catch) pr.catch(() => {});
      } else {
        mg.previewImg.src = 'data:' + mime + ';base64,' + res.base64;
        mg.previewImg.classList.remove('hidden');
      }
      mg.sendBtn.disabled = false;
      mg.sendBtn.textContent = 'Send';
    } catch (err) {
      if (seq !== mediaSelectSeq) return;
      toast('Could not load that file.');
      mg.previewBar.classList.add('hidden');
      btn.classList.remove('selected');
    }
  }
  async function sendSelectedMedia() {
    const sel = selectedMedia;
    if (!sel) return;
    closeMediaSheet();
    try {
      if (sel.item.kind === 'video') {
        toast('Sending video…');
        const dataUrl = await readFileAsDataUrl(new Blob([sel.bytes], { type: sel.mime }));
        await sendMessage(dataUrl, 'image');
      } else {
        toast('Compressing photo…');
        const file = new File([sel.bytes], sel.item.name || 'photo.jpg', { type: sel.mime });
        const dataUrl = await compressImage(file);
        await sendMessage(dataUrl, 'image');
      }
    } catch (err) {
      toast(err.message || 'Could not send.');
    }
  }
  async function openMediaSheet() {
    if (callState !== 'idle') { toast('Finish the current call first'); return; }
    galleryOpen = true;
    mg.sheet.classList.remove('hidden');
    clearMediaSelection();
    mg.empty.classList.add('hidden');
    mg.grid.innerHTML = '';
    mg.status.textContent = 'Loading gallery…';
    mg.status.classList.remove('hidden');
    const plugin = mediaGalleryPlugin();
    if (!plugin || typeof plugin.getMedia !== 'function') {
      showMediaFallback('Gallery is available in the Android app. Pick from files instead:');
      return;
    }
    mediaFilter = 'all';
    if (mg.filters) mg.filters.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.filter === 'all'));
    if (mediaMultiMode) setMediaMultiMode(false);
    mediaOffset = 0;
    mediaTotal = 0;
    mediaLoadingMore = false;
    mediaSeen.clear();
    mediaItems = [];
    try {
      const res = await withTimeout(plugin.getMedia({ limit: MEDIA_PAGE, offset: 0 }), 45000);
      if (!galleryOpen) return;
      const items = (res && res.items) || [];
      if (typeof res.total === 'number') mediaTotal = res.total;
      mediaOffset = items.length;
      if (typeof res.total !== 'number') mediaTotal = items.length >= MEDIA_PAGE ? MEDIA_PAGE + 1 : items.length;
      for (const item of items) mediaSeen.add(item.kind + ':' + item.id);
      mediaItems = items.slice();
      if (!items.length) {
        showMediaFallback('No photos or videos found on this device.');
        return;
      }
      mg.status.classList.add('hidden');
      renderMediaGrid(items);
    } catch (err) {
      if (!galleryOpen) return;
      showMediaFallback('Could not load gallery. Pick from files instead:');
    }
  }

  let cameraOpen = false;
  let cameraStream = null;
  let cameraFacing = 'environment';
  let cameraMode = 'live';
  let camRecorder = null, camChunks = [], camMime = '';
  let camStartedAt = 0, camTimerId = null, camAutoId = null, camHoldTimer = null;
  let camHoldFired = false, camRecordCancelled = false;
  let camPhotoUrl = '', camVideoBlob = null, camPreviewObjectUrl = '';

  function pickVideoMime() {
    const candidates = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    try {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
        for (const c of candidates) if (MediaRecorder.isTypeSupported(c)) return c;
      }
    } catch { /* ignore */ }
    return '';
  }
  function stopCameraTracks() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
      cameraStream = null;
    }
  }
  async function startCameraStream(withAudio) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Camera is not supported on this device.');
    // Stop the old stream FIRST: many phones refuse a second camera
    // while the first is still active (this broke flip).
    stopCameraTracks();
    mg.video.srcObject = null;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: !!withAudio,
      video: { facingMode: { ideal: cameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    cameraStream = stream;
    mg.video.removeAttribute('src');
    mg.video.srcObject = cameraStream;
    mg.overlay.classList.toggle('front', cameraFacing === 'user');
    const pr = mg.video.play();
    if (pr && pr.catch) pr.catch(() => {});
  }
  function setCameraUiLive() {
    cameraMode = 'live';
    mg.previewBarC.classList.add('hidden');
    mg.recLabel.classList.add('hidden');
    mg.shutterBtn.classList.remove('recording');
    mg.overlay.classList.toggle('front', cameraFacing === 'user');
    mg.modeLabel.textContent = 'Camera';
  }
  async function openCamera() {
    if (callState !== 'idle') { toast('Finish the current call first'); return; }
    closeMediaSheet();
    cameraOpen = true;
    camPhotoUrl = '';
    camVideoBlob = null;
    mg.previewPhoto.classList.add('hidden');
    mg.previewPhoto.removeAttribute('src');
    mg.video.removeAttribute('src');
    mg.video.srcObject = null;
    mg.overlay.classList.remove('hidden');
    setCameraUiLive();
    try {
      await startCameraStream(false);
      if (!cameraOpen) { stopCameraTracks(); return; }
    } catch (err) {
      closeCamera();
      toast('Camera unavailable — opening file picker');
      openLegacyCamera();
    }
  }
  function closeCamera() {
    if (camRecorder && camRecorder.state !== 'inactive' && cameraMode === 'recording') {
      camRecordCancelled = true;
      try { camRecorder.stop(); } catch { /* ignore */ }
    }
    clearTimeout(camHoldTimer);
    camHoldTimer = null;
    clearInterval(camTimerId);
    camTimerId = null;
    clearTimeout(camAutoId);
    camAutoId = null;
    stopCameraTracks();
    if (camPreviewObjectUrl) { URL.revokeObjectURL(camPreviewObjectUrl); camPreviewObjectUrl = ''; }
    camPhotoUrl = '';
    camVideoBlob = null;
    camRecorder = null;
    mg.video.srcObject = null;
    mg.video.removeAttribute('src');
    mg.previewPhoto.classList.add('hidden');
    mg.previewPhoto.removeAttribute('src');
    mg.overlay.classList.add('hidden');
    cameraOpen = false;
    cameraMode = 'live';
    mg.shutterBtn.classList.remove('recording');
    mg.recLabel.classList.add('hidden');
    mg.previewBarC.classList.add('hidden');
  }
  function capturePhoto() {
    if (cameraMode !== 'live') return;
    const v = mg.video;
    const sw = v.videoWidth || 1280;
    const sh = v.videoHeight || 720;
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (cameraFacing === 'user') { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, w, h);
    camPhotoUrl = canvas.toDataURL('image/jpeg', 0.85);
    mg.previewPhoto.src = camPhotoUrl;
    mg.previewPhoto.classList.remove('hidden');
    mg.video.srcObject = null;
    cameraMode = 'preview';
    mg.modeLabel.textContent = 'Preview';
    mg.previewBarC.classList.remove('hidden');
  }
  async function startRecordVideo() {
    if (cameraMode !== 'live') return;
    cameraMode = 'starting';
    camRecordCancelled = false;
    if (cameraStream && !cameraStream.getAudioTracks().length) {
      try { await startCameraStream(true); } catch { /* keep silent video if mic denied */ }
    }
    if (camRecordCancelled || !cameraOpen) { if (cameraOpen) setCameraUiLive(); return; }
    if (!cameraStream || !window.MediaRecorder) { setCameraUiLive(); toast('Video recording is not supported on this device.'); return; }
    const mime = pickVideoMime();
    camMime = mime;
    camChunks = [];
    try { camRecorder = mime ? new MediaRecorder(cameraStream, { mimeType: mime }) : new MediaRecorder(cameraStream); }
    catch { setCameraUiLive(); toast('Could not start recording.'); return; }
    camRecorder.ondataavailable = (e) => { if (e.data && e.data.size) camChunks.push(e.data); };
    camRecorder.onstop = finishRecordVideo;
    camRecorder.start(250);
    cameraMode = 'recording';
    camStartedAt = Date.now();
    mg.shutterBtn.classList.add('recording');
    mg.recLabel.classList.remove('hidden');
    mg.recTime.textContent = '00:00';
    mg.modeLabel.textContent = 'Recording';
    camTimerId = setInterval(() => { mg.recTime.textContent = formatRecTime(Date.now() - camStartedAt); }, 250);
    camAutoId = setTimeout(() => { if (cameraMode === 'recording') stopRecordVideo(); }, 60000);
  }
  function stopRecordVideo() {
    if (camRecorder && camRecorder.state !== 'inactive') {
      try { camRecorder.stop(); } catch { finishRecordVideo(); }
    } else if (cameraMode === 'recording' || cameraMode === 'starting') {
      finishRecordVideo();
    }
  }
  function finishRecordVideo() {
    clearInterval(camTimerId);
    camTimerId = null;
    clearTimeout(camAutoId);
    camAutoId = null;
    mg.shutterBtn.classList.remove('recording');
    mg.recLabel.classList.add('hidden');
    camRecorder = null;
    if (camRecordCancelled || !cameraOpen) { if (cameraOpen) setCameraUiLive(); return; }
    const blob = new Blob(camChunks, { type: camMime || 'video/mp4' });
    camChunks = [];
    if (!blob.size) { setCameraUiLive(); return; }
    camVideoBlob = blob;
    if (camPreviewObjectUrl) URL.revokeObjectURL(camPreviewObjectUrl);
    camPreviewObjectUrl = URL.createObjectURL(blob);
    mg.video.srcObject = null;
    mg.video.src = camPreviewObjectUrl;
    mg.overlay.classList.remove('front');
    cameraMode = 'preview';
    mg.modeLabel.textContent = 'Preview';
    mg.previewBarC.classList.remove('hidden');
    const pr = mg.video.play();
    if (pr && pr.catch) pr.catch(() => {});
  }
  function discardCameraPreview() {
    if (camPreviewObjectUrl) { URL.revokeObjectURL(camPreviewObjectUrl); camPreviewObjectUrl = ''; }
    camPhotoUrl = '';
    camVideoBlob = null;
    mg.previewPhoto.classList.add('hidden');
    mg.previewPhoto.removeAttribute('src');
    mg.video.removeAttribute('src');
    if (cameraStream) {
      mg.video.srcObject = cameraStream;
      const pr = mg.video.play();
      if (pr && pr.catch) pr.catch(() => {});
    }
    setCameraUiLive();
  }
  async function sendCameraPreview() {
    const photo = camPhotoUrl;
    const blob = camVideoBlob;
    if (!photo && !blob) return;
    closeCamera();
    try {
      if (blob) {
        if (blob.size > SHARE_MAX_BYTES) { toast('Video too large (max 25 MB).'); return; }
        toast('Sending video…');
        const dataUrl = await readFileAsDataUrl(blob);
        await sendMessage(dataUrl, 'image');
      } else {
        toast('Sending photo…');
        await sendMessage(photo, 'image');
      }
    } catch (err) {
      toast(err.message || 'Could not send.');
    }
  }

  el.attachBtn.addEventListener('click', () => openMediaSheet());
  mg.closeBtn.addEventListener('click', closeMediaSheet);
  mg.sheet.addEventListener('pointerdown', (e) => { if (e.target === mg.sheet) closeMediaSheet(); });
  mg.fallbackBtn.addEventListener('click', () => { closeMediaSheet(); openLegacyPicker(); });
  mg.cameraBtn.addEventListener('click', () => openCamera());
  mg.sendBtn.addEventListener('click', () => {
    if (mediaMultiMode && mediaMultiSel.size) sendMultiMedia();
    else sendSelectedMedia();
  });
  if (mg.multiBtn) mg.multiBtn.addEventListener('click', () => setMediaMultiMode(!mediaMultiMode));
  if (mg.filters) mg.filters.querySelectorAll('button[data-filter]').forEach((b) => {
    b.addEventListener('click', () => {
      mediaFilter = b.dataset.filter || 'all';
      mg.filters.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      clearMediaSelection();
      renderMediaGrid(mediaItems, false);
      if (mediaMultiMode) updateMultiPreviewBar();
    });
  });
  mg.closeCamBtn.addEventListener('click', closeCamera);
  mg.galleryBtn.addEventListener('click', () => { closeCamera(); openMediaSheet(); });
  mg.discardBtn.addEventListener('click', discardCameraPreview);
  mg.sendCamBtn.addEventListener('click', sendCameraPreview);
  mg.flipBtn.addEventListener('click', async () => {
    if (cameraMode !== 'live' && cameraMode !== 'starting') return;
    if (mg.flipBtn.disabled) return;
    const prevFacing = cameraFacing;
    cameraFacing = prevFacing === 'user' ? 'environment' : 'user';
    const hadAudio = !!(cameraStream && cameraStream.getAudioTracks().length);
    mg.flipBtn.disabled = true;
    try { await startCameraStream(hadAudio); }
    catch {
      // Put the original camera back so a failed flip never leaves a dead preview.
      cameraFacing = prevFacing;
      try { await startCameraStream(hadAudio); } catch { /* ignore */ }
      toast('Could not switch camera.');
    } finally { mg.flipBtn.disabled = false; }
  });
  mg.shutterBtn.addEventListener('pointerdown', (e) => {
    if (cameraMode !== 'live') return;
    e.preventDefault();
    try { mg.shutterBtn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    camHoldFired = false;
    clearTimeout(camHoldTimer);
    camHoldTimer = setTimeout(() => { camHoldFired = true; startRecordVideo(); }, 240);
  });
  mg.shutterBtn.addEventListener('pointerup', () => {
    clearTimeout(camHoldTimer);
    camHoldTimer = null;
    if (cameraMode === 'recording') { stopRecordVideo(); return; }
    if (cameraMode === 'starting') { camRecordCancelled = true; return; }
    if (cameraMode === 'live' && !camHoldFired) capturePhoto();
  });
  mg.shutterBtn.addEventListener('pointercancel', () => {
    clearTimeout(camHoldTimer);
    camHoldTimer = null;
    if (cameraMode === 'starting') camRecordCancelled = true;
  });

  el.imageInput.addEventListener('change', () => {
    const file = el.imageInput.files && el.imageInput.files[0];
    el.imageInput.value = '';
    suppressAutoLockUntil = 0;
    if (file) handleMediaFile(file);
  });
  el.imageInput.addEventListener('cancel', () => { suppressAutoLockUntil = 0; });
  mg.camInput.addEventListener('change', () => {
    const file = mg.camInput.files && mg.camInput.files[0];
    mg.camInput.value = '';
    suppressAutoLockUntil = 0;
    if (file) handleMediaFile(file);
  });
  mg.camInput.addEventListener('cancel', () => { suppressAutoLockUntil = 0; });
  // ---------------------------------------------------------------------------
  // Shared media (Android share sheet + gallery videos)
  // A shared photo/video travels as an 'image' kind message whose decrypted
  // text is a data URL; the renderer turns data:video URLs into a player.
  // ---------------------------------------------------------------------------
  const SHARE_MAX_BYTES = 25 * 1024 * 1024;
  let pendingShare = null;

  function shareBridgePlugin() {
    const Cap = window.Capacitor;
    if (!Cap) return null;
    if (Cap.Plugins && Cap.Plugins.ShareBridge) return Cap.Plugins.ShareBridge;
    if (typeof Cap.registerPlugin === 'function') {
      try { return Cap.registerPlugin('ShareBridge'); } catch { return null; }
    }
    return null;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read video.'));
      reader.readAsDataURL(file);
    });
  }

  async function flushPendingShare() {
    if (!pendingShare || !session || !cryptoKey) return;
    const item = pendingShare;
    pendingShare = null;
    if (item.type === 'text') {
      await sendMessage(item.text, 'text');
      if (chatOpen) toast('Shared link sent.');
    } else {
      const dataUrl = 'data:' + item.mime + ';base64,' + item.base64;
      await sendMessage(dataUrl, 'image');
      if (chatOpen) toast(item.mime.startsWith('video') ? 'Video sent.' : 'Photo sent.');
    }
  }

  function handleShared(payload) {
    if (!payload || !payload.kind) return;
    if (payload.kind === 'toolarge') {
      if (chatOpen) toast('Shared video too large (max 25 MB).');
      return;
    }
    // Android re-delivers the original share intent when the app/process is
    // restored, which would resend the same file. Drop exact duplicates of
    // a share we already handled in the last 10 minutes.
    const shareFp = payload.kind === 'text'
      ? 't|' + payload.text
      : payload.kind + '|' + (payload.mime || '') + '|' + payload.base64.length + '|' + payload.base64.slice(0, 64) + '|' + payload.base64.slice(-64);
    const shareNow = Date.now();
    try {
      const lastShare = readJson('weather_last_share_v1', null);
      if (lastShare && lastShare.fp === shareFp && shareNow - lastShare.ts < 10 * 60 * 1000) return;
      writeJson('weather_last_share_v1', { fp: shareFp, ts: shareNow });
    } catch { /* dedupe unavailable */ }
    if ((payload.kind === 'video' || payload.kind === 'image') && payload.base64) {
      pendingShare = {
        type: 'media',
        mime: payload.mime || (payload.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        base64: payload.base64
      };
    } else if (payload.kind === 'text' && payload.text) {
      pendingShare = { type: 'text', text: String(payload.text).slice(0, 1000) };
    } else {
      return;
    }
    flushPendingShare();
  }

  let sharePollBusy = false;
  async function pollShared() {
    if (sharePollBusy) return;
    const plugin = shareBridgePlugin();
    if (!plugin || typeof plugin.getPendingShare !== 'function') return;
    sharePollBusy = true;
    try {
      handleShared(await plugin.getPendingShare());
    } catch { /* share bridge unavailable (web) */ }
    sharePollBusy = false;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollShared(); });
  window.addEventListener('focus', pollShared);
  pollShared();

  const lbState = { scale: 1, tx: 0, ty: 0 };
  function applyLbTransform() {
    el.lightboxImg.style.transform = 'translate(' + lbState.tx + 'px, ' + lbState.ty + 'px) scale(' + lbState.scale + ')';
  }
  function resetLightboxZoom() {
    lbState.scale = 1;
    lbState.tx = 0;
    lbState.ty = 0;
    applyLbTransform();
  }
  function lbZoomAt(cx, cy, newScale) {
    const img = el.lightboxImg;
    const box = el.lightbox.getBoundingClientRect();
    const dx = cx - box.left - img.offsetLeft;
    const dy = cy - box.top - img.offsetTop;
    const px = (dx - lbState.tx) / lbState.scale;
    const py = (dy - lbState.ty) / lbState.scale;
    lbState.scale = Math.max(1, Math.min(4, newScale));
    lbState.tx = dx - px * lbState.scale;
    lbState.ty = dy - py * lbState.scale;
    if (lbState.scale === 1) {
      lbState.tx = 0;
      lbState.ty = 0;
    } else {
      const vw = box.width, vh = box.height;
      const iw = img.offsetWidth * lbState.scale, ih = img.offsetHeight * lbState.scale;
      const minTx = 60 - img.offsetLeft - iw, maxTx = vw - 60 - img.offsetLeft;
      const minTy = 60 - img.offsetTop - ih, maxTy = vh - 60 - img.offsetTop;
      lbState.tx = Math.max(minTx, Math.min(maxTx, lbState.tx));
      lbState.ty = Math.max(minTy, Math.min(maxTy, lbState.ty));
    }
    applyLbTransform();
  }
  function closeLightbox() {
    el.lightbox.classList.add('hidden');
    resetLightboxZoom();
  }
  el.closeLightbox.addEventListener('click', closeLightbox);
  el.lightbox.addEventListener('click', (e) => { if (e.target === el.lightbox) closeLightbox(); });
  const lbDownloadBtn = $('lightboxDownload');
  if (lbDownloadBtn) lbDownloadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    downloadMediaSrc(el.lightboxImg.src || '');
  });
  const lbPointers = new Map();
  let lbPinchStart = null;
  let lbDragStart = null;
  let lbLastTapAt = 0;
  el.lightboxImg.addEventListener('pointerdown', (e) => {
    lbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { el.lightboxImg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (lbPointers.size === 1) {
      lbDragStart = { x: e.clientX, y: e.clientY, tx: lbState.tx, ty: lbState.ty };
    } else if (lbPointers.size === 2) {
      const pts = [...lbPointers.values()];
      lbPinchStart = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale: lbState.scale };
      lbDragStart = null;
    }
  });
  el.lightboxImg.addEventListener('pointermove', (e) => {
    if (!lbPointers.has(e.pointerId)) return;
    lbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (lbPinchStart && lbPointers.size === 2) {
      const pts = [...lbPointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
      if (lbPinchStart.d > 0) lbZoomAt(cx, cy, lbPinchStart.scale * (d / lbPinchStart.d));
    } else if (lbDragStart && lbState.scale > 1 && lbPointers.size === 1) {
      lbState.tx = lbDragStart.tx + (e.clientX - lbDragStart.x);
      lbState.ty = lbDragStart.ty + (e.clientY - lbDragStart.y);
      applyLbTransform();
    }
  });
  function lbPointerEnd(e) {
    lbPointers.delete(e.pointerId);
    if (lbPointers.size < 2) lbPinchStart = null;
    if (lbPointers.size === 0) lbDragStart = null;
  }
  el.lightboxImg.addEventListener('pointerup', (e) => {
    const wasDrag = lbDragStart && (Math.abs(e.clientX - lbDragStart.x) > 6 || Math.abs(e.clientY - lbDragStart.y) > 6);
    lbPointerEnd(e);
    if (!wasDrag) {
      const now = Date.now();
      if (now - lbLastTapAt < 320) {
        if (lbState.scale > 1) resetLightboxZoom();
        else lbZoomAt(e.clientX, e.clientY, 2.5);
        lbLastTapAt = 0;
      } else {
        lbLastTapAt = now;
      }
    }
  });
  el.lightboxImg.addEventListener('pointercancel', lbPointerEnd);
  el.lightboxImg.addEventListener('wheel', (e) => {
    e.preventDefault();
    lbZoomAt(e.clientX, e.clientY, lbState.scale * (e.deltaY < 0 ? 1.15 : 0.87));
  }, { passive: false });
  // ---------- Custom video player ----------
  const vp = {
    overlay: $('videoPlayer'), video: $('videoPlayerEl'), closeBtn: $('videoCloseBtn'),
    fullBtn: $('videoFullBtn'), playBtn: $('videoPlayBtn'), playPath: $('videoPlayPath'),
    seek: $('videoSeek'), cur: $('videoCurTime'), dur: $('videoDurTime'),
  };
  let vpSeeking = false;
  function vpOpen() { return !!(vp.overlay && !vp.overlay.classList.contains('hidden')); }
  function syncVideoPlayIcon() {
    const playing = !!(vp.video && !vp.video.paused && !vp.video.ended);
    if (vp.playPath) vp.playPath.setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5v14l11-7z');
  }
  function openVideoPlayer(src) {
    if (!vp.overlay || !vp.video || !src) return;
    if (vp.video.dataset.src !== src) {
      vp.video.dataset.src = src;
      vp.video.src = src;
      vp.seek.value = '0';
      vp.cur.textContent = '0:00';
      vp.dur.textContent = '0:00';
    }
    vp.overlay.classList.remove('hidden');
    syncVideoPlayIcon();
    const pr = vp.video.play();
    if (pr && pr.catch) pr.catch(() => syncVideoPlayIcon());
  }
  function closeVideoPlayer() {
    if (vp.video) { try { vp.video.pause(); } catch { /* ignore */ } }
    if (vp.overlay) vp.overlay.classList.add('hidden');
    syncVideoPlayIcon();
  }
  if (vp.video) {
    vp.video.addEventListener('click', () => {
      if (vp.video.paused) { const pr = vp.video.play(); if (pr && pr.catch) pr.catch(() => {}); }
      else vp.video.pause();
    });
    vp.video.addEventListener('loadedmetadata', () => { vp.dur.textContent = fmtVideoTime(vp.video.duration); });
    vp.video.addEventListener('timeupdate', () => {
      vp.cur.textContent = fmtVideoTime(vp.video.currentTime);
      if (!vpSeeking && vp.video.duration) vp.seek.value = String(Math.round((vp.video.currentTime / vp.video.duration) * 1000));
    });
    vp.video.addEventListener('play', syncVideoPlayIcon);
    vp.video.addEventListener('pause', syncVideoPlayIcon);
    vp.video.addEventListener('ended', syncVideoPlayIcon);
    vp.seek.addEventListener('input', () => {
      vpSeeking = true;
      if (vp.video.duration) vp.cur.textContent = fmtVideoTime((Number(vp.seek.value) / 1000) * vp.video.duration);
    });
    vp.seek.addEventListener('change', () => {
      if (vp.video.duration) vp.video.currentTime = (Number(vp.seek.value) / 1000) * vp.video.duration;
      vpSeeking = false;
    });
    vp.playBtn.addEventListener('click', () => {
      if (vp.video.paused) { const pr = vp.video.play(); if (pr && pr.catch) pr.catch(() => {}); }
      else vp.video.pause();
    });
    vp.closeBtn.addEventListener('click', closeVideoPlayer);
    vp.fullBtn.addEventListener('click', () => {
      try {
        if (document.fullscreenElement) { document.exitFullscreen(); return; }
        const p = vp.video.requestFullscreen && vp.video.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => {});
      } catch { try { vp.video.webkitEnterFullscreen(); } catch { /* ignore */ } }
    });
    vp.overlay.addEventListener('click', (e) => { if (e.target === vp.overlay) closeVideoPlayer(); });
  }

  el.msgInput.addEventListener('input', () => {
    el.msgInput.style.height = 'auto';
    el.msgInput.style.height = Math.min(el.msgInput.scrollHeight, 110) + 'px';
  });
  el.msgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.composer.requestSubmit(); }
  });

  // ---------------------------------------------------------------------------
  // Unlock / cover
  // ---------------------------------------------------------------------------
  function resetIdleTimer() {
    clearTimeout(idleTimer);
    idleTimer = null;
    if (!chatOpen || !prefs.idleSec) return;
    idleTimer = setTimeout(() => { if (chatOpen && !cameraOpen && !galleryOpen) lockChat(); else if (chatOpen) resetIdleTimer(); }, prefs.idleSec * 1000);
  }
  function unlockChat() {
    chatOpen = true;
    closePopovers();
    closeOptions();
    el.weather.classList.add('hidden');
    el.chat.classList.remove('hidden');
    el.msgInput.value = '';
    el.msgInput.style.height = 'auto';
    document.title = 'Weather';
    if (session && session.room && session.pass) {
      const saved = readJson(SESSION_KEY, null);
      if (saved && saved.name) session.name = saved.name;
      el.gate.classList.add('hidden');
      el.room.classList.remove('hidden');
      el.sheetRoom.textContent = session.room;
      el.renameInput.value = session.name;
      renderMessages(true);
      if (!cryptoKey || !currentToken) {
        (async () => {
          try { cryptoKey = await deriveKey(session.room, session.pass); } catch { /* archive load below retries once */ }
          try {
            if (session.token && !currentToken) currentToken = session.token;
            if (!currentToken) await tryRejoin();
          } catch { /* offline: local archive still loads below */ }
          await loadLocalArchive();
          if (!rendered.size) {
            // Nothing decrypted (transient key/vault hiccup): retry the archive once.
            try { cryptoKey = await deriveKey(session.room, session.pass); } catch { /* ignore */ }
            await loadLocalArchive();
          }
          renderMessages(true);
          startStream();
          flushPendingShare();
        })();
      } else {
        loadLocalArchive().then(() => { renderMessages(true); startStream(); flushPendingShare(); });
      }
    } else {
      el.gate.classList.remove('hidden');
      el.room.classList.add('hidden');
      el.roomInput.value = '';
      el.passInput.value = '';
      el.friendInput.value = '';
      el.nameInput.value = localStorage.getItem(NAME_KEY) || '';
      showFriendCode();
      el.desktopServerWrap.classList.toggle('hidden', !NATIVE_APP);
      el.desktopServerInput.value = apiBase || (window.weatherDesktop && window.weatherDesktop.defaultServer) || '';
      el.gateError.textContent = '';
      setStatus('Not connected');
      stopStream();
    }
    if (pendingOffer && callState === 'incoming') showCallUI();
    resetIdleTimer();
  }
  function lockChat() {
    unreadBelow = 0;
    updateScrollPill();
    discardRecording();
    clearReply();
    hideTyping();
    closeChatSearch();
    closeVideoPlayer();
    if (cameraOpen) closeCamera();
    if (galleryOpen) closeMediaSheet();
    chatOpen = false;
    closeOptions();
    startStream();
    clearTimeout(idleTimer);
    el.chat.classList.add('hidden');
    el.weather.classList.remove('hidden');
    document.title = 'Weather';
    taps = [];
    closePopovers();
    el.msgInput.value = '';
    el.msgInput.style.height = 'auto';
  }
  el.coverBtn.addEventListener('click', lockChat);
  el.chat.addEventListener('pointerdown', resetIdleTimer, { passive: true });
  el.chat.addEventListener('keydown', resetIdleTimer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && chatOpen && prefs.autoCover && Date.now() > suppressAutoLockUntil) lockChat();
  });
  window.addEventListener('blur', () => {
    if (chatOpen && prefs.autoCover && Date.now() > suppressAutoLockUntil) lockChat();
  });

  // ---------------------------------------------------------------------------
  // Options sheet
  // ---------------------------------------------------------------------------
  const STEP_NAMES = { settings: 'Settings', profile: 'Profile', search: 'Location', refresh: 'Refresh', units: 'Units' };
  function renderPattern() {
    el.patternSteps.innerHTML = '';
    prefs.pattern.forEach((step, i) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'step-chip';
      chip.innerHTML = '<span>' + (i + 1) + '. ' + (STEP_NAMES[step] || step) + '</span><span class="x">×</span>';
      chip.addEventListener('click', () => {
        if (prefs.pattern.length <= 1) return;
        prefs.pattern.splice(i, 1);
        savePrefs();
        renderPattern();
      });
      el.patternSteps.appendChild(chip);
    });
  }
  function closeOptions() { el.optionsSheet.classList.add('hidden'); }
  function openOptions() {
    renderPattern();
    el.serverUrlInput.value = apiBase;
    updateStorageInfo();
    el.optionsSheet.classList.remove('hidden');
  }
  el.chatMenuBtn.addEventListener('click', openOptions);

  // ---------------------------------------------------------------------------
  // Real push notifications (FCM via Capacitor PushNotifications).
  // The relay stores device tokens per room and sends a disguised
  // notification when a message arrives for a device that is not connected.
  // Without google-services.json / Worker FCM secrets this no-ops safely.
  // ---------------------------------------------------------------------------
  function pushPlugin() {
    const cap = window.Capacitor;
    if (!cap) return null;
    if (cap.Plugins && cap.Plugins.PushNotifications) return cap.Plugins.PushNotifications;
    if (typeof cap.registerPlugin === 'function') {
      try { return cap.registerPlugin('PushNotifications'); } catch { return null; }
    }
    return null;
  }
  let pushInitDone = false;
  let pushTokenValue = '';
  function pushEnabled() { return prefs.alerts && prefs.weatherNotify; }
  async function reportPushToken(tok) {
    if (!tok || !currentToken) return;
    pushTokenValue = tok;
    try { localStorage.setItem('weather_push_token_v1', tok); } catch { /* ignore */ }
    try { await api('/api/push/register', { method: 'POST', body: JSON.stringify({ token: tok, deviceId }) }); } catch { /* relay without push support */ }
  }
  async function unregisterPush() {
    const plugin = pushPlugin();
    let tok = pushTokenValue;
    if (!tok) { try { tok = localStorage.getItem('weather_push_token_v1') || ''; } catch { tok = ''; } }
    if (tok && currentToken) { try { await api('/api/push/unregister', { method: 'POST', body: JSON.stringify({ token: tok }) }); } catch { /* ignore */ } }
    if (plugin && typeof plugin.unregister === 'function') { try { await plugin.unregister(); } catch { /* ignore */ } }
  }
  async function registerForPush(force) {
    if (!NATIVE_APP || !pushEnabled()) return;
    const plugin = pushPlugin();
    if (!plugin || typeof plugin.register !== 'function') return;
    try {
      const ln = localNotificationPlugin();
      if (ln) ensureNotifyChannel(ln); // so FCM can post to 'weather-alerts'
    } catch { /* ignore */ }
    if (!pushInitDone && typeof plugin.addListener === 'function') {
      pushInitDone = true;
      try { plugin.addListener('registration', (tok) => { reportPushToken(tok && tok.value); }); } catch { /* ignore */ }
      try { plugin.addListener('registrationError', () => { /* no google-services.json yet */ }); } catch { /* ignore */ }
      try {
        plugin.addListener('pushNotificationReceived', (n) => {
          const mid = Number(n && n.data && n.data.msgId);
          if (mid && rendered.has(mid)) return; // already shown via WS/poll
          if (chatOpen) fetchMessages();
        });
      } catch { /* ignore */ }
      try {
        plugin.addListener('pushNotificationActionPerformed', () => {
          if (chatOpen) { fetchMessages(); renderMessages(true); }
        });
      } catch { /* ignore */ }
    }
    try {
      if (typeof plugin.checkPermissions === 'function') {
        let st = await plugin.checkPermissions();
        if (!st || st.receive !== 'granted') {
          if (!force) return;
          if (typeof plugin.requestPermissions === 'function') st = await plugin.requestPermissions();
        }
        if (!st || st.receive !== 'granted') return;
      }
      await plugin.register();
    } catch { /* registration needs Firebase config; safe no-op */ }
  }

  // ---------------------------------------------------------------------------
  // In-chat search over decrypted messages (the rendered map).
  // ---------------------------------------------------------------------------
  const chatSearchEls = {
    btn: $('chatSearchBtn'), bar: $('chatSearchBar'), input: $('chatSearchInput'),
    count: $('chatSearchCount'), close: $('chatSearchClose'), results: $('chatSearchResults')
  };
  let chatSearchOpen = false;
  function searchCleanText(item) {
    let t = String(item.text || '');
    if (t.startsWith('data:image/')) return 'Photo';
    if (t.startsWith('data:video/') || t.startsWith('data:application/')) return 'Video';
    if (t.startsWith('data:audio/')) return 'Voice memo';
    if (t.charCodeAt(0) === 1 && t.indexOf('REPLY:') === 1) {
      const nl = t.indexOf('\n');
      if (nl >= 0) t = t.slice(nl + 1);
    }
    return t;
  }
  function runChatSearch() {
    if (!chatSearchOpen || !chatSearchEls.input) return;
    const q = chatSearchEls.input.value.trim().toLowerCase();
    const box = chatSearchEls.results;
    box.innerHTML = '';
    if (!q) { chatSearchEls.count.textContent = ''; box.classList.add('hidden'); return; }
    const hits = [];
    const sorted = [...rendered.values()].sort((a, b) => b.msg.id - a.msg.id);
    for (const item of sorted) {
      const clean = searchCleanText(item);
      const idx = clean.toLowerCase().indexOf(q);
      if (idx >= 0) hits.push({ item, idx, clean });
      if (hits.length >= 50) break;
    }
    chatSearchEls.count.textContent = hits.length ? String(hits.length) + (hits.length >= 50 ? '+' : '') : '0';
    if (!hits.length) {
      const d = document.createElement('div');
      d.className = 'chat-search-empty';
      d.textContent = 'No matches';
      box.appendChild(d);
      box.classList.remove('hidden');
      return;
    }
    for (const h of hits) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chat-search-item';
      const who = document.createElement('span');
      who.className = 'chat-search-who';
      who.textContent = h.item.msg.sender || '';
      const sn = document.createElement('span');
      sn.className = 'chat-search-snip';
      const full = h.clean.replace(/\s+/g, ' ');
      const s = Math.max(0, h.idx - 30);
      sn.textContent = (s > 0 ? '…' : '') + full.slice(s, h.idx + q.length + 40);
      b.append(who, sn);
      b.addEventListener('click', () => jumpToMessage(h.item.msg.id));
      box.appendChild(b);
    }
    box.classList.remove('hidden');
  }
  function jumpToMessage(id) {
    closeChatSearch();
    const elx = el.messages.querySelector('.msg[data-msg-id="' + id + '"]');
    if (!elx) return;
    elx.scrollIntoView({ block: 'center' });
    elx.classList.add('search-hit');
    setTimeout(() => elx.classList.remove('search-hit'), 1800);
  }
  function openChatSearch() {
    chatSearchOpen = true;
    chatSearchEls.bar.classList.remove('hidden');
    chatSearchEls.input.focus();
    runChatSearch();
  }
  function closeChatSearch() {
    chatSearchOpen = false;
    if (chatSearchEls.bar) chatSearchEls.bar.classList.add('hidden');
    if (chatSearchEls.results) chatSearchEls.results.classList.add('hidden');
    if (chatSearchEls.input) chatSearchEls.input.value = '';
    if (chatSearchEls.count) chatSearchEls.count.textContent = '';
  }
  if (chatSearchEls.btn) chatSearchEls.btn.addEventListener('click', () => (chatSearchOpen ? closeChatSearch() : openChatSearch()));
  if (chatSearchEls.close) chatSearchEls.close.addEventListener('click', closeChatSearch);
  if (chatSearchEls.input) {
    chatSearchEls.input.addEventListener('input', runChatSearch);
    chatSearchEls.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = chatSearchEls.results.querySelector('.chat-search-item');
        if (first) first.click();
      }
    });
  }

  el.closeOptions.addEventListener('click', closeOptions);
  el.optionsSheet.addEventListener('click', (e) => { if (e.target === el.optionsSheet) closeOptions(); });
  document.querySelectorAll('.pattern-picker button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (prefs.pattern.length >= 8) { toast('Maximum 8 taps'); return; }
      prefs.pattern.push(btn.dataset.step);
      savePrefs();
      renderPattern();
    });
  });
  el.resetPattern.addEventListener('click', () => {
    prefs.pattern = DEFAULT_PATTERN.slice();
    savePrefs();
    renderPattern();
  });
  el.saveName.addEventListener('click', () => {
    const n = el.renameInput.value.trim().slice(0, 40);
    if (!n || !session) return;
    session.name = n;
    saveSession();
    toast('Name updated');
  });
  el.setAutoCover.addEventListener('change', () => { prefs.autoCover = el.setAutoCover.checked; savePrefs(); });
  el.setIdle.addEventListener('change', () => { prefs.idleSec = Number(el.setIdle.value); savePrefs(); resetIdleTimer(); });
  el.enableAlerts.addEventListener('click', async () => { await requestAlertPermission(false); registerForPush(true); });
  el.setWeatherNotify.addEventListener('change', () => { prefs.weatherNotify = el.setWeatherNotify.checked; savePrefs(); if (el.setWeatherNotify.checked) registerForPush(true); else unregisterPush(); });
  el.testAlert.addEventListener('click', async () => { const okPerm = await requestAlertPermission(true); if (okPerm) { showWeatherAlert(Date.now() % 997); toast('Test weather alert sent'); } });
  el.setKeepDays.addEventListener('change', () => { prefs.keepDays = Number(el.setKeepDays.value); savePrefs(); });
  el.pruneBtn.addEventListener('click', async () => {
    if (!session) return;
    try {
      const days = prefs.keepDays || 90;
      const n = await pruneVault(session.room, days, true);
      updateStorageInfo();
      toast('Removed ' + n + ' old photo' + (n === 1 ? '' : 's') + ' from this device.');
    } catch { toast('Could not clear media.'); }
  });
  el.saveServerUrl.addEventListener('click', () => {
    const srv = el.serverUrlInput.value.trim().replace(/\/+$/, '');
    apiBase = srv;
    localStorage.setItem(SERVER_KEY, srv);
    el.desktopServerInput.value = srv;
    toast(srv ? 'Server address saved' : 'Using this page as the server');
  });
  el.copyInvite.addEventListener('click', async () => {
    if (!session) return;
    const text = 'Room: ' + session.room + '\nPassphrase: ' + session.pass;
    try {
      await navigator.clipboard.writeText(text);
      toast('Room details copied');
    } catch {
      window.prompt('Copy these details:', text);
    }
  });
  el.wipeBtn.addEventListener('click', async () => {
    const room = session && session.room;
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(FRIEND_CODE_KEY);
    friendCode = '';
    showFriendCode();
    session = null;
    cryptoKey = null;
    currentToken = null;
    lastId = 0;
    rendered.clear();
    if (room) {
      try {
        const items = await vaultGetAll(room);
        await vaultDelete(items.map((it) => it.key));
      } catch { /* ignore */ }
    }
    closeOptions();
    lockChat();
    toast('Room and saved history forgotten on this device');
  });

  // Close popovers when tapping elsewhere on the weather screen
  el.weather.addEventListener('click', (e) => {
    if (e.target.closest('.popover')) return;
    closePopovers();
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
