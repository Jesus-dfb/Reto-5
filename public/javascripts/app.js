(function () {
  const STORAGE_KEY = 'parkfinder-state';
  const state = {
    authenticatedUser: window.__APP_CONFIG__?.sessionUser || null,
    currentPosition: null,
    activeParking: null,
    history: [],
    watchId: null,
    map: null,
    userMarker: null,
    carMarker: null
  };

  const els = {
    loginForm: document.getElementById('loginForm'),
    logoutBtn: document.getElementById('logoutBtn'),
    username: document.getElementById('username'),
    password: document.getElementById('password'),
    authMessage: document.getElementById('authMessage'),
    sessionBadge: document.getElementById('sessionBadge'),
    parkBtn: document.getElementById('parkBtn'),
    finishBtn: document.getElementById('finishBtn'),
    syncBtn: document.getElementById('syncBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    parkingStatus: document.getElementById('parkingStatus'),
    distanceValue: document.getElementById('distanceValue'),
    timeValue: document.getElementById('timeValue'),
    currentCoords: document.getElementById('currentCoords'),
    carCoords: document.getElementById('carCoords'),
    historyTableBody: document.getElementById('historyTableBody'),
    statusMessage: document.getElementById('statusMessage')
  };

  function saveLocalState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      activeParking: state.activeParking,
      history: state.history
    }));
  }

  function loadLocalState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      state.activeParking = raw.activeParking || null;
      state.history = Array.isArray(raw.history) ? raw.history : [];
    } catch (error) {
      console.error('No se pudo cargar el estado local', error);
    }
  }

  function showMessage(message, type = 'info') {
    els.statusMessage.className = `alert alert-${type} mt-3 mb-0 small`;
    els.statusMessage.textContent = message;
  }

  function setAuthMessage(message, type = 'info') {
    els.authMessage.className = `alert alert-${type} mt-3 mb-0 py-2 small`;
    els.authMessage.textContent = message;
  }

  function formatCoords(position) {
    if (!position) return 'No disponible';
    return `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
  }

  function formatDistance(meters) {
    if (meters == null || Number.isNaN(meters)) return '--';
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(2)} km`;
  }

  function formatElapsed(timestamp) {
    if (!timestamp) return '--';
    const diff = Date.now() - new Date(timestamp).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days} d ${hours % 24} h`;
    if (hours > 0) return `${hours} h ${mins % 60} min`;
    return `${mins} min`;
  }

  function haversineDistance(a, b) {
    if (!a || !b) return null;
    const toRad = (deg) => deg * (Math.PI / 180);
    const R = 6371000;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function renderHistory() {
    if (!state.history.length) {
      els.historyTableBody.innerHTML = '<tr><td colspan="5" class="text-center text-secondary py-4">Todavía no hay aparcamientos registrados.</td></tr>';
      return;
    }

    els.historyTableBody.innerHTML = state.history
      .slice()
      .reverse()
      .map((item, index) => {
        const duration = item.finishedAt ? formatElapsedFromRange(item.timestamp, item.finishedAt) : 'Activo';
        return `
          <tr>
            <td>${index + 1}</td>
            <td>${new Date(item.timestamp).toLocaleString('es-ES')}</td>
            <td><span class="small text-monospace">${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}</span></td>
            <td>${duration}</td>
            <td><span class="badge text-bg-${item.origin === 'remote' ? 'primary' : 'secondary'}">${item.origin === 'remote' ? 'Remoto' : 'Local'}</span></td>
          </tr>`;
      })
      .join('');
  }

  function formatElapsedFromRange(start, end) {
    const diff = new Date(end).getTime() - new Date(start).getTime();
    const mins = Math.max(0, Math.floor(diff / 60000));
    const hours = Math.floor(mins / 60);
    if (hours > 0) return `${hours} h ${mins % 60} min`;
    return `${mins} min`;
  }

  function renderStatus() {
    els.currentCoords.textContent = state.currentPosition ? formatCoords(state.currentPosition) : 'Esperando geolocalización…';
    els.carCoords.textContent = state.activeParking ? formatCoords(state.activeParking) : 'No registrada';

    if (state.activeParking) {
      els.parkingStatus.className = 'badge text-bg-success';
      els.parkingStatus.textContent = 'Aparcamiento activo';
      els.timeValue.textContent = formatElapsed(state.activeParking.timestamp);
      els.distanceValue.textContent = formatDistance(haversineDistance(state.currentPosition, state.activeParking));
    } else {
      els.parkingStatus.className = 'badge text-bg-warning';
      els.parkingStatus.textContent = 'Sin aparcamiento activo';
      els.timeValue.textContent = '--';
      els.distanceValue.textContent = '--';
    }

    renderHistory();
    updateMap();
  }

  function createMap() {
    state.map = L.map('map').setView([40.4168, -3.7038], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(state.map);
  }

  function updateMap() {
    if (!state.map) return;

    if (state.currentPosition) {
      if (!state.userMarker) {
        state.userMarker = L.marker([state.currentPosition.lat, state.currentPosition.lng]).addTo(state.map);
      }
      state.userMarker.setLatLng([state.currentPosition.lat, state.currentPosition.lng]).bindPopup('Tu posición actual');
    }

    if (state.activeParking) {
      if (!state.carMarker) {
        state.carMarker = L.marker([state.activeParking.lat, state.activeParking.lng]).addTo(state.map);
      }
      state.carMarker.setLatLng([state.activeParking.lat, state.activeParking.lng]).bindPopup('Vehículo aparcado');
    } else if (state.carMarker) {
      state.map.removeLayer(state.carMarker);
      state.carMarker = null;
    }

    const points = [];
    if (state.currentPosition) points.push([state.currentPosition.lat, state.currentPosition.lng]);
    if (state.activeParking) points.push([state.activeParking.lat, state.activeParking.lng]);

    if (points.length === 1) {
      state.map.setView(points[0], 17);
    } else if (points.length === 2) {
      state.map.fitBounds(points, { padding: [40, 40] });
    }
  }

  function startGeolocation() {
    if (!navigator.geolocation) {
      showMessage('Tu navegador no soporta geolocalización.', 'danger');
      return;
    }

    state.watchId = navigator.geolocation.watchPosition((pos) => {
      state.currentPosition = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy
      };
      renderStatus();
    }, (err) => {
      showMessage(`No se pudo obtener la ubicación: ${err.message}`, 'danger');
    }, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 10000
    });
  }

  async function syncRemote() {
    if (!state.authenticatedUser) {
      showMessage('Sin sesión iniciada: los datos siguen guardados en localStorage.', 'warning');
      return;
    }

    const response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeParking: state.activeParking, history: state.history })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Error de sincronización');
    showMessage('Datos sincronizados correctamente con el servidor.', 'success');
  }

  async function loadSession() {
    const response = await fetch('/api/session');
    const data = await response.json();
    if (data.authenticated && data.user) {
      state.authenticatedUser = { username: data.user.username };
      state.activeParking = data.user.activeParking || state.activeParking;
      state.history = data.user.history?.length ? data.user.history : state.history;
      setAuthMessage(`Sesión activa como ${data.user.username}.`, 'success');
      els.sessionBadge.className = 'badge text-bg-success';
      els.sessionBadge.textContent = `Usuario: ${data.user.username}`;
      saveLocalState();
    }
    renderStatus();
  }

  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: els.username.value, password: els.password.value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo iniciar sesión');

      state.authenticatedUser = { username: data.user.username };
      if (data.user.activeParking) state.activeParking = data.user.activeParking;
      if (data.user.history?.length) state.history = data.user.history;
      setAuthMessage(`Sesión iniciada correctamente como ${data.user.username}.`, 'success');
      els.sessionBadge.className = 'badge text-bg-success';
      els.sessionBadge.textContent = `Usuario: ${data.user.username}`;
      saveLocalState();
      renderStatus();
      showMessage('Puedes sincronizar tus datos entre dispositivos.', 'success');
    } catch (error) {
      setAuthMessage(error.message, 'danger');
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    state.authenticatedUser = null;
    els.sessionBadge.className = 'badge text-bg-secondary';
    els.sessionBadge.textContent = 'Modo local';
    setAuthMessage('Sesión cerrada. Los datos siguen disponibles en este dispositivo.', 'info');
  });

  els.parkBtn.addEventListener('click', () => {
    if (!state.currentPosition) {
      showMessage('Esperando una posición válida antes de registrar el aparcamiento.', 'warning');
      return;
    }

    state.activeParking = {
      lat: state.currentPosition.lat,
      lng: state.currentPosition.lng,
      timestamp: new Date().toISOString(),
      origin: 'local'
    };
    state.history.push({ ...state.activeParking, finishedAt: null, origin: 'local' });
    saveLocalState();
    renderStatus();
    showMessage('Ubicación del vehículo registrada correctamente.', 'success');
  });

  els.finishBtn.addEventListener('click', () => {
    if (!state.activeParking) {
      showMessage('No hay un aparcamiento activo que finalizar.', 'warning');
      return;
    }

    const activeTimestamp = state.activeParking.timestamp;
    const historyIndex = [...state.history].reverse().findIndex(item => item.timestamp === activeTimestamp && !item.finishedAt);
    if (historyIndex !== -1) {
      const actualIndex = state.history.length - 1 - historyIndex;
      state.history[actualIndex].finishedAt = new Date().toISOString();
    }

    state.activeParking = null;
    saveLocalState();
    renderStatus();
    showMessage('Sesión de aparcamiento finalizada. La app queda lista para el siguiente uso.', 'secondary');
  });

  els.syncBtn.addEventListener('click', async () => {
    try {
      await syncRemote();
    } catch (error) {
      showMessage(error.message, 'danger');
    }
  });

  els.clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    saveLocalState();
    renderStatus();
    showMessage('Historial local eliminado.', 'secondary');
  });

  window.addEventListener('load', async () => {
    createMap();
    loadLocalState();
    renderStatus();
    startGeolocation();
    await loadSession();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js').catch(console.error);
    }
  });

  setInterval(renderStatus, 30000);
})();
