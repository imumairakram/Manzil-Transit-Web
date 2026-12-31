const fs = require('fs');
const path = require('path');
const http = require('http');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const DATA_DIR = path.resolve(__dirname, 'data');
const COORDS_JSON = path.join(DATA_DIR, 'stop-coordinates.json');
const MANUAL_JSON = path.join(DATA_DIR, 'stop-coordinates.manual.json');
const OUTPUT_HTML = path.join(DATA_DIR, 'coordinate-review.html');

function buildHtml(embeddedData) {
  const dataScript = JSON.stringify(embeddedData).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Manzil Coordinate Review Tool</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; display: flex; flex-direction: column; height: 100vh; }
    header { background: #0f766e; color: #fff; padding: 10px 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    header h1 { margin: 0; font-size: 16px; font-weight: 700; margin-right: 12px; }
    .btn { border: 1px solid rgba(255,255,255,0.35); background: rgba(255,255,255,0.14); color: #fff; padding: 6px 10px; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 600; }
    .btn:hover { background: rgba(255,255,255,0.25); }
    .btn-primary { background: #14b8a6; border-color: #14b8a6; color: #042f2e; }
    .btn-light { background: #fff; color: #0f172a; border-color: #cbd5e1; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 600; }
    .pill-counter { background: #fef3c7; color: #92400e; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .main { display: flex; flex: 1; min-height: 0; }
    .sidebar { width: 370px; max-width: 45vw; background: #fff; border-right: 1px solid #e2e8f0; display: flex; flex-direction: column; min-height: 0; }
    .controls { padding: 10px; border-bottom: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 8px; }
    .row { display: flex; gap: 6px; align-items: center; }
    input[type="text"], select { width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
    .stop-list { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
    .stop-item { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; cursor: pointer; background: #fff; font-size: 12px; }
    .stop-item:hover { border-color: #0d9488; background: #f0fdfa; }
    .stop-item.selected { border-color: #9333ea; background: #faf5ff; box-shadow: 0 0 0 2px rgba(147,51,234,0.2); }
    .stop-item.needs-pos { border-left: 4px solid #dc2626; background: #fef2f2; }
    #map { flex: 1; height: 100%; }
    .legend { padding: 8px 10px; border-top: 1px solid #e2e8f0; font-size: 11px; display: flex; flex-wrap: wrap; gap: 8px; background: #f8fafc; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
    .marker-num { display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 700; border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.35); }
    .marker-estimated { border: 2px dashed #fff !important; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <header>
    <h1>Manzil Coordinate Review</h1>
    <button id="btnModeRoute" class="btn btn-primary" type="button">Route View</button>
    <button id="btnModeAll" class="btn" type="button">Map-Wide View</button>
    <label id="wrapFilterIssues" class="hidden" style="font-size:12px; display:flex; align-items:center; gap:4px; cursor:pointer;">
      <input id="chkOnlyIssues" type="checkbox" /> Only unresolved / estimated / culprit
    </label>
    <span id="pendingCounter" class="pill-counter">0 pending corrections</span>
    <div style="margin-left:auto; display:flex; gap:8px; flex-wrap:wrap;">
      <button id="btnDownloadManual" class="btn btn-light" type="button">Download manual JSON</button>
      <label class="btn" style="cursor:pointer;">
        Import existing manual JSON
        <input id="fileImportManual" type="file" accept=".json" style="display:none;" />
      </label>
      <button id="btnResetEdits" class="btn" type="button">Reset local edits</button>
    </div>
  </header>

  <div class="main">
    <aside class="sidebar">
      <div class="controls">
        <input id="routeFilter" type="text" placeholder="Filter routes by code or stop..." />
        <div class="row">
          <button id="btnPrevRoute" class="btn btn-light" type="button" title="Previous (p)">← Prev (p)</button>
          <select id="routeSelect"></select>
          <button id="btnNextRoute" class="btn btn-light" type="button" title="Next (n)">Next (n) →</button>
        </div>
        <div id="routeMeta" style="font-size:12px; color:#475569;"></div>
        <div id="selectedHint" style="font-size:12px; color:#6b21a8; font-weight:600; min-height:16px;"></div>
      </div>
      <div id="stopList" class="stop-list"></div>
      <div class="legend">
        <span><i class="dot" style="background:#16a34a"></i>high</span>
        <span><i class="dot" style="background:#2563eb"></i>medium</span>
        <span><i class="dot" style="background:#0d9488"></i>route-consistent</span>
        <span><i class="dot" style="background:#ea580c; border:1px dashed #000"></i>estimated</span>
        <span><i class="dot" style="background:#9333ea"></i>manual</span>
        <span><i class="dot" style="background:#dc2626"></i>red segment (&gt;3x median)</span>
      </div>
    </aside>
    <div id="map"></div>
  </div>

  <script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
  <script>
    const DATA = ${dataScript};
    const STORAGE_KEY = 'manzil:coord-review:v1';

    const stopsBySlug = new Map(DATA.stops.map(s => [s.slug, { ...s }]));
    let corrections = {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved && typeof saved === 'object') corrections = saved;
    } catch {}

    function applyCorrectionsToStops() {
      for (const s of DATA.stops) {
        const base = stopsBySlug.get(s.slug);
        Object.assign(base, s);
        if (corrections[s.slug]) {
          base.lat = corrections[s.slug].lat;
          base.lng = corrections[s.slug].lng;
          base.source = 'manual';
          base.confidence = 'manual';
          base.status = 'ok';
        }
      }
    }
    applyCorrectionsToStops();

    function saveCorrection(slug, lat, lng) {
      corrections[slug] = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(corrections));
      applyCorrectionsToStops();
      updateCounter();
    }

    function updateCounter() {
      const count = Object.keys(corrections).length;
      document.getElementById('pendingCounter').textContent = count + ' pending corrections';
    }

    function haversineKm(a, b) {
      const R = 6371;
      const dLat = (b.lat - a.lat) * Math.PI / 180;
      const dLon = (b.lng - a.lng) * Math.PI / 180;
      const lat1 = a.lat * Math.PI / 180;
      const lat2 = b.lat * Math.PI / 180;
      const s = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
      return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
    }

    function median(arr) {
      if (!arr.length) return 0;
      const s = [...arr].sort((a,b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2;
    }

    function confColor(conf) {
      if (conf === 'high') return '#16a34a';
      if (conf === 'medium') return '#2563eb';
      if (conf === 'route-consistent') return '#0d9488';
      if (conf === 'estimated') return '#ea580c';
      if (conf === 'manual') return '#9333ea';
      return '#dc2626';
    }

    const map = L.map('map').setView([24.89, 67.06], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    let viewMode = 'route';
    let filteredRoutes = [...DATA.routes];
    let currentRouteIdx = 0;
    let selectedStopSlug = null;

    function populateRouteSelect() {
      const sel = document.getElementById('routeSelect');
      sel.innerHTML = '';
      filteredRoutes.forEach((r, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = r.code + ' (' + r.stops.length + ' stops)';
        sel.appendChild(opt);
      });
      if (currentRouteIdx >= filteredRoutes.length) currentRouteIdx = 0;
      sel.value = String(currentRouteIdx);
    }

    function renderSelectedRoute() {
      layerGroup.clearLayers();
      const route = filteredRoutes[currentRouteIdx];
      const stopListEl = document.getElementById('stopList');
      stopListEl.innerHTML = '';
      if (!route) return;

      const routeStops = route.stops.map((st, idx) => ({
        idx,
        stop: stopsBySlug.get(st.slug) || { slug: st.slug, name: st.name, lat: null, lng: null, confidence: 'unresolved', status: 'unresolved' }
      }));

      // Segment distances
      const segDists = [];
      for (let i = 0; i < routeStops.length - 1; i++) {
        const a = routeStops[i].stop;
        const b = routeStops[i + 1].stop;
        if (a.lat !== null && b.lat !== null) {
          segDists.push(haversineKm(a, b));
        }
      }
      const medKm = median(segDists);

      // Draw segments
      const bounds = [];
      for (let i = 0; i < routeStops.length - 1; i++) {
        const a = routeStops[i].stop;
        const b = routeStops[i + 1].stop;
        if (a.lat !== null && b.lat !== null) {
          const d = haversineKm(a, b);
          const isRed = medKm > 0 && d > 3 * medKm;
          L.polyline([[a.lat, a.lng], [b.lat, b.lng]], {
            color: isRed ? '#dc2626' : '#0d9488',
            weight: isRed ? 4 : 3,
            opacity: 0.85
          }).addTo(layerGroup);
        }
      }

      // Draw numbered markers
      routeStops.forEach(({ idx, stop }) => {
        if (stop.lat === null || stop.lng === null) return;
        bounds.push([stop.lat, stop.lng]);
        const bg = confColor(stop.confidence);
        const estCls = stop.confidence === 'estimated' ? ' marker-estimated' : '';
        const icon = L.divIcon({
          className: '',
          html: '<div class="marker-num' + estCls + '" style="background:' + bg + '">' + (idx + 1) + '</div>',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        const m = L.marker([stop.lat, stop.lng], { icon, draggable: true }).addTo(layerGroup);
        m.bindTooltip((idx + 1) + '. ' + stop.name + ' (' + stop.confidence + ')');
        m.on('dragend', () => {
          const ll = m.getLatLng();
          saveCorrection(stop.slug, ll.lat, ll.lng);
          render();
        });
      });

      if (bounds.length > 0 && !selectedStopSlug) {
        map.fitBounds(bounds, { padding: [30, 30] });
      }

      const locatedCount = routeStops.filter(x => x.stop.lat !== null).length;
      document.getElementById('routeMeta').textContent =
        route.code + ' • ' + locatedCount + '/' + routeStops.length + ' located • median spacing ' + medKm.toFixed(2) + ' km';

      // Side list: needs-position at top, then ordered stops
      const missing = routeStops.filter(x => x.stop.lat === null || x.stop.lng === null);
      const present = routeStops.filter(x => x.stop.lat !== null && x.stop.lng !== null);
      const displayList = [...missing, ...present];

      displayList.forEach(({ idx, stop }) => {
        const div = document.createElement('div');
        const isMissing = stop.lat === null || stop.lng === null;
        div.className = 'stop-item' + (isMissing ? ' needs-pos' : '') + (selectedStopSlug === stop.slug ? ' selected' : '');

        let distTxt = '';
        if (!isMissing && idx > 0) {
          const prev = routeStops[idx - 1].stop;
          if (prev.lat !== null) distTxt = ' • +' + haversineKm(prev, stop).toFixed(2) + ' km';
        }

        div.innerHTML =
          '<div style="display:flex; justify-content:space-between; gap:6px;">' +
            '<strong>' + (idx + 1) + '. ' + stop.name + '</strong>' +
            '<span class="badge" style="background:' + (isMissing ? '#fee2e2;color:#991b1b' : '#e2e8f0;color:#0f172a') + '">' +
              (isMissing ? 'needs position' : stop.confidence) +
            '</span>' +
          '</div>' +
          '<div style="color:#64748b; margin-top:2px;">' + stop.slug + distTxt + '</div>';

        div.onclick = () => {
          selectedStopSlug = selectedStopSlug === stop.slug ? null : stop.slug;
          document.getElementById('selectedHint').textContent = selectedStopSlug
            ? 'Click on map to set position for: ' + stop.name
            : '';
          renderSelectedRoute();
        };
        stopListEl.appendChild(div);
      });
    }

    function renderMapWide() {
      layerGroup.clearLayers();
      const onlyIssues = document.getElementById('chkOnlyIssues').checked;
      const stopListEl = document.getElementById('stopList');
      stopListEl.innerHTML = '';

      let shown = 0;
      for (const stop of stopsBySlug.values()) {
        const isIssue = stop.lat === null || stop.confidence === 'estimated' || stop.culprit || stop.status === 'rejected';
        if (onlyIssues && !isIssue) continue;
        if (stop.lat !== null && stop.lng !== null) {
          shown++;
          L.circleMarker([stop.lat, stop.lng], {
            radius: 6,
            color: '#fff',
            weight: 1.5,
            fillColor: confColor(stop.confidence),
            fillOpacity: 0.9
          }).bindTooltip(stop.name + ' (' + stop.confidence + ')').addTo(layerGroup);
        }
      }
      document.getElementById('routeMeta').textContent = 'Map-wide view: ' + shown + ' markers shown';
    }

    function render() {
      if (viewMode === 'route') renderSelectedRoute();
      else renderMapWide();
    }

    map.on('click', (e) => {
      if (!selectedStopSlug) return;
      saveCorrection(selectedStopSlug, e.latlng.lat, e.latlng.lng);
      selectedStopSlug = null;
      document.getElementById('selectedHint').textContent = '';
      render();
    });

    document.getElementById('routeSelect').addEventListener('change', (e) => {
      currentRouteIdx = Number(e.target.value) || 0;
      selectedStopSlug = null;
      render();
    });

    document.getElementById('routeFilter').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      filteredRoutes = !q
        ? [...DATA.routes]
        : DATA.routes.filter(r =>
            r.code.toLowerCase().includes(q) ||
            r.stops.some(s => s.name.toLowerCase().includes(q))
          );
      currentRouteIdx = 0;
      populateRouteSelect();
      render();
    });

    document.getElementById('btnPrevRoute').onclick = () => {
      if (filteredRoutes.length === 0) return;
      currentRouteIdx = (currentRouteIdx - 1 + filteredRoutes.length) % filteredRoutes.length;
      document.getElementById('routeSelect').value = String(currentRouteIdx);
      selectedStopSlug = null;
      render();
    };

    document.getElementById('btnNextRoute').onclick = () => {
      if (filteredRoutes.length === 0) return;
      currentRouteIdx = (currentRouteIdx + 1) % filteredRoutes.length;
      document.getElementById('routeSelect').value = String(currentRouteIdx);
      selectedStopSlug = null;
      render();
    };

    document.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'n') document.getElementById('btnNextRoute').click();
      if (e.key === 'p') document.getElementById('btnPrevRoute').click();
    });

    document.getElementById('btnModeRoute').onclick = () => {
      viewMode = 'route';
      document.getElementById('btnModeRoute').classList.add('btn-primary');
      document.getElementById('btnModeAll').classList.remove('btn-primary');
      document.getElementById('wrapFilterIssues').classList.add('hidden');
      render();
    };

    document.getElementById('btnModeAll').onclick = () => {
      viewMode = 'all';
      document.getElementById('btnModeAll').classList.add('btn-primary');
      document.getElementById('btnModeRoute').classList.remove('btn-primary');
      document.getElementById('wrapFilterIssues').classList.remove('hidden');
      render();
    };

    document.getElementById('chkOnlyIssues').onchange = render;

    document.getElementById('btnDownloadManual').onclick = () => {
      const merged = { ...(DATA.existingManual || {}), ...corrections };
      const blob = new Blob([JSON.stringify(merged, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'stop-coordinates.manual.json';
      a.click();
    };

    document.getElementById('fileImportManual').onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        for (const [slug, val] of Object.entries(parsed)) {
          if (val && Number.isFinite(Number(val.lat)) && Number.isFinite(Number(val.lng))) {
            corrections[slug] = { lat: Number(val.lat), lng: Number(val.lng) };
          }
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(corrections));
        applyCorrectionsToStops();
        updateCounter();
        render();
      } catch (err) {
        alert('Invalid JSON file: ' + err.message);
      }
    };

    document.getElementById('btnResetEdits').onclick = () => {
      if (!confirm('Clear all local coordinate edits?')) return;
      corrections = {};
      localStorage.removeItem(STORAGE_KEY);
      applyCorrectionsToStops();
      updateCounter();
      render();
    };

    updateCounter();
    populateRouteSelect();
    render();
  </script>
</body>
</html>`;
}

async function main() {
  if (!fs.existsSync(COORDS_JSON)) {
    throw new Error(`${COORDS_JSON} not found. Run geocode-stops.js dry-run first.`);
  }
  const coordsData = JSON.parse(fs.readFileSync(COORDS_JSON, 'utf8'));
  const existingManual = fs.existsSync(MANUAL_JSON)
    ? JSON.parse(fs.readFileSync(MANUAL_JSON, 'utf8'))
    : {};

  if (!MONGO_URI) throw new Error('MONGO_URI is not set in server/.env');
  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db(DB_NAME);
    const [stops, routes] = await Promise.all([
      db.collection('stops').find({ isActive: true }).project({ _id: 1, slug: 1 }).toArray(),
      db.collection('bus_routes_v2').find({ isActive: true }).sort({ category: 1, routeId: 1 }).project({ code: 1, category: 1, stops: 1 }).toArray()
    ]);

    const idToSlug = new Map(stops.map((s) => [String(s._id), s.slug]));
    const embeddedRoutes = routes.map((r) => ({
      code: r.code,
      category: r.category,
      stops: (r.stops || [])
        .map((st) => ({ slug: idToSlug.get(String(st.stopId)), name: st.name }))
        .filter((st) => Boolean(st.slug))
    }));

    const html = buildHtml({
      stops: coordsData.stops || [],
      routes: embeddedRoutes,
      existingManual
    });

    fs.writeFileSync(OUTPUT_HTML, html, 'utf8');
    console.log(`Generated coordinate review tool: ${OUTPUT_HTML} (${embeddedRoutes.length} routes, ${(coordsData.stops || []).length} stops, ${fs.statSync(OUTPUT_HTML).size} bytes)`);
  } finally {
    await client.close();
  }
}

function startLocalServer(port = 5555) {
  const server = http.createServer((req, res) => {
    const html = fs.readFileSync(OUTPUT_HTML, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Coordinate review tool running at http://127.0.0.1:${port}/`);
  });
}

main()
  .then(() => {
    if (process.argv.includes('--serve')) {
      startLocalServer(5555);
    }
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
