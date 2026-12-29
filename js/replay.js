import { getRaces, getBoats, getTrackPoints } from "./data.js";
import { esc } from "./ui.js";

document.getElementById("year").textContent = new Date().getFullYear();
const [races, boats] = await Promise.all([getRaces(), getBoats()]);
const raceSel = document.getElementById("replayRace");
const boatSel = document.getElementById("replayBoat");
const seek = document.getElementById("replaySeek");
const time = document.getElementById("replayTime");
const speedSel = document.getElementById("replaySpeed");
const standings = document.getElementById("replayResultsRows");
const resultTitle = document.getElementById("replayResultsTitle");
const liveRows = document.getElementById("replayLiveRows");
const liveClock = document.getElementById("replayLiveClock");
const liveMode = document.getElementById("replayLiveMode");
const mapShell = document.getElementById("replayMapShell");
raceSel.innerHTML = '<option value="">Odaberi regatu</option>' + races.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("");

const map = L.map("replayMap", { zoomControl: false }).setView([43.05, 17.45], 8);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
L.control.zoom({ position: "bottomright" }).addTo(map);
let points = [], lines = new Map(), markers = new Map(), timer = null, index = 0, fitted = false, currentRace = null;

function parseTime(value) {
  if (!value) return null;
  if (typeof value === "number") return value;
  const match = String(value).match(/^(\d{1,3}):(\d{2}):(\d{2})$/);
  return match ? (+match[1] * 3600 + +match[2] * 60 + +match[3]) : null;
}
function fmtSeconds(value) {
  if (!Number.isFinite(value) || value < 0) return "—";
  const n = Math.round(value), h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = n % 60;
  return [h, m, s].map(v => String(v).padStart(2, "0")).join(":");
}
function hasRating(boat, scoring) {
  if (scoring === "tot") return boat.orcToT != null && String(boat.orcToT).trim() !== "" && Number(boat.orcToT) > 0;
  if (scoring === "tod") return boat.orcToD != null && String(boat.orcToD).trim() !== "" && Number(boat.orcToD) > 0;
  if (scoring === "custom") return boat.handicapFactor != null && String(boat.handicapFactor).trim() !== "" && Number(boat.handicapFactor) > 0;
  return false;
}
function fmtClock(value) {
  if (!value) return "—";
  const date = new Date(Number(value));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleTimeString("hr-HR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function parsePair(value) {
  if (!value) return null;
  const nums = String(value).trim().replace(/[°NSEW]/gi, "").split(/[ ,;]+/).map(Number);
  return nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1]) ? { lat: nums[0], lng: nums[1] } : null;
}
function officialStartTimestamp(race) {
  if (!race?.date || !race?.startTime) return null;
  const value = new Date(`${race.date}T${race.startTime}:00`).getTime();
  return Number.isFinite(value) ? value : null;
}
function bearingBetween(a, b) {
  if (!a || !b) return 0;
  const rad = n => n * Math.PI / 180, deg = n => (n + 360) % 360;
  const p1 = rad(Number(a.lat)), p2 = rad(Number(b.lat)), dl = rad(Number(b.lng) - Number(a.lng));
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return deg(Math.atan2(y, x) * 180 / Math.PI);
}
function finishPoint(race) {
  const a = parsePair(race?.finishBuoy1Coords), b = parsePair(race?.finishBuoy2Coords);
  if (a && b) return { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  return parsePair(race?.finishCoords);
}
function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const rad = n => n * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function eligibleBoats(race) {
  return boats.filter(b => (race.boatIds || []).includes(b.id) || b.raceId === race.id || race.startCrossings?.[b.id] || race.finishCrossings?.[b.id] || points.some(p => p.boatId === b.id));
}
function renderOfficialResults(race) {
  if (!race) { resultTitle.textContent = "Rezultati regate"; standings.innerHTML = '<tr><td colspan="8">Odaberi regatu za prikaz rezultata.</td></tr>'; return; }
  resultTitle.textContent = `Službeni rezultati · ${race.name}`;
  const scored = eligibleBoats(race).map(boat => {
    const startAt = officialStartTimestamp(race) || Number(race.startCrossings?.[boat.id]) || null;
    const finishAt = Number(race.finishCrossings?.[boat.id]) || null;
    const elapsed = parseTime(race.manualFinishTimes?.[boat.id]) ?? (finishAt && startAt ? (finishAt - startAt) / 1000 : null) ?? parseTime(race.finishTimes?.[boat.id]);
    let corrected = elapsed;
    if (elapsed !== null && hasRating(boat, race.scoringMethod)) {
      if (race.scoringMethod === "tot") corrected = elapsed * Number(boat.orcToT);
      if (race.scoringMethod === "tod") corrected = elapsed - Number(boat.orcToD) * Number(race.courseDistanceNm || 0);
      if (race.scoringMethod === "custom") corrected = elapsed * Number(boat.handicapFactor);
    } else if (race.scoringMethod && race.scoringMethod !== "time") corrected = null;
    return { boat, startAt, finishAt, elapsed, corrected };
  });
  const hasHandicap = race.scoringMethod && race.scoringMethod !== "time";
  const finished = scored.filter(x => x.elapsed !== null && x.elapsed >= 0 && (!hasHandicap || (hasRating(x.boat, race.scoringMethod) && x.corrected !== null))).sort((a, b) => hasHandicap ? a.corrected - b.corrected : a.elapsed - b.elapsed);
  const unrankedFinished = scored.filter(x => x.elapsed !== null && x.elapsed >= 0 && !finished.includes(x));
  const unfinished = scored.filter(x => x.elapsed === null);
  const rows = [...finished, ...unrankedFinished, ...unfinished];
  standings.innerHTML = rows.length ? rows.map(x => {
    const rank = x.elapsed === null || (hasHandicap && !hasRating(x.boat, race.scoringMethod)) ? "—" : String(finished.indexOf(x) + 1);
    return `<tr><td><strong>${rank}</strong></td><td><strong>${esc(x.boat.boatName || "Brod")}</strong></td><td>${esc(x.boat.sailNumber || "—")}</td><td>${fmtClock(x.startAt)}</td><td>${fmtClock(x.finishAt)}</td><td>${fmtSeconds(x.elapsed)}</td><td>${x.elapsed !== null && hasHandicap ? fmtSeconds(x.corrected) : "—"}</td><td>${x.finishAt ? "Završio" : x.startAt ? "U plovidbi" : "Nije startao"}</td></tr>`;
  }).join("") : '<tr><td colspan="8">Još nema spremljenih prolazaka kroz cilj za ovu regatu.</td></tr>';
}
function boatIcon(boat, point) {
  const color = /^#[0-9a-f]{6}$/i.test(boat?.color || "") ? boat.color : "#c6a878";
  const heading = point?.heading != null && Number.isFinite(Number(point.heading)) ? Number(point.heading) : Number(point?.courseHeading || 0);
  const speed = Number(point.speed || 0).toFixed(1);
  const name = esc(boat?.boatName || "Brod");
  return L.divIcon({ className: "replay-boat-wrap", html: `<div class="replay-marker-card" style="--boat-color:${color}"><div class="replay-direction-line"></div><div class="replay-boat" style="--boat-color:${color};--boat-heading:${heading}deg"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3 C24 13 13 31 13 43 C13 54 22 61 32 62 C42 61 51 54 51 43 C51 31 40 13 32 3Z" fill="var(--boat-color)" stroke="#eaf4fb" stroke-width="2.5"/><path d="M31 10 L31 47 L17 40 C20 27 25 17 31 10Z" fill="#f7fbff" stroke="#31495c" stroke-width="1.5"/><path d="M34 14 L34 47 L47 40 C44 28 39 19 34 14Z" fill="#d5e5ee" stroke="#31495c" stroke-width="1.5"/><path d="M32 5 L32 53" stroke="#233747" stroke-width="2"/><path d="M22 51 Q32 57 42 51" fill="none" stroke="#fff" stroke-width="1.5"/></svg></div><div class="replay-boat-tag"><strong>${speed} kn</strong><span>${name}</span></div></div>`, iconSize: [190, 74], iconAnchor: [30, 37] });
}
function buildHistoricalStandings(timestamp) {
  if (!currentRace) return [];
  const finish = finishPoint(currentRace);
  const eligible = eligibleBoats(currentRace);
  const state = eligible.map(boat => {
    const startAt = officialStartTimestamp(currentRace) || Number(currentRace.startCrossings?.[boat.id]) || null;
    const finishAt = Number(currentRace.finishCrossings?.[boat.id]) || null;
    const started = !!startAt && startAt <= timestamp;
    const finished = !!finishAt && finishAt <= timestamp;
    const track = points.filter(p => p.boatId === boat.id && Number(p.timestamp) <= timestamp).sort((a, b) => a.timestamp - b.timestamp);
    const latest = track[track.length - 1] || null;
    const elapsed = started ? Math.max(0, ((finished ? finishAt : timestamp) - startAt) / 1000) : null;
    let progress = Infinity;
    if (latest && finish) progress = distanceMeters({ lat: Number(latest.lat), lng: Number(latest.lng) }, finish);
    else if (track.length > 1) {
      progress = -track.slice(1).reduce((sum, p, i) => sum + distanceMeters({ lat: Number(track[i].lat), lng: Number(track[i].lng) }, { lat: Number(p.lat), lng: Number(p.lng) }), 0);
    }
    let corrected = elapsed;
    if (elapsed !== null && hasRating(boat, currentRace.scoringMethod)) {
      if (currentRace.scoringMethod === "tot") corrected = elapsed * Number(boat.orcToT);
      if (currentRace.scoringMethod === "tod") corrected = elapsed - Number(boat.orcToD) * Number(currentRace.courseDistanceNm || 0);
      if (currentRace.scoringMethod === "custom") corrected = elapsed * Number(boat.handicapFactor);
    } else if (currentRace.scoringMethod && currentRace.scoringMethod !== "time") corrected = null;
    return { boat, started, finished, startAt, finishAt, latest, elapsed, corrected, progress };
  });
  const handicap = currentRace.scoringMethod && currentRace.scoringMethod !== "time";
  const finished = state.filter(x => x.finished && (!handicap || (hasRating(x.boat, currentRace.scoringMethod) && x.corrected !== null))).sort((a, b) => {
    if (handicap) return (a.corrected ?? Infinity) - (b.corrected ?? Infinity);
    return a.finishAt - b.finishAt;
  });
  const unrankedFinished = state.filter(x => x.finished && !finished.includes(x));
  const active = state.filter(x => x.started && !x.finished).sort((a, b) => a.progress - b.progress);
  const notStarted = state.filter(x => !x.started && !x.finished);
  return [...finished, ...unrankedFinished, ...active, ...notStarted].map((x, i) => ({ ...x, rank: finished.includes(x) ? finished.indexOf(x) + 1 : null }));
}
function renderHistoricalStandings(timestamp) {
  const rows = buildHistoricalStandings(timestamp);
  const handicap = currentRace?.scoringMethod && currentRace.scoringMethod !== "time";
  liveMode.textContent = "REPLAY";
  liveClock.textContent = new Date(timestamp).toLocaleString("hr-HR", { dateStyle: "short", timeStyle: "medium" });
  liveRows.innerHTML = rows.length ? rows.map(x => {
    const status = x.finished ? "CILJ" : x.started ? "U TRCI" : "ČEKA";
    const detail = x.finished ? (handicap ? (x.corrected===null?"—":fmtSeconds(x.corrected)) : fmtClock(x.finishAt)) : x.started ? `${Number(x.latest?.speed || 0).toFixed(1)} kn` : "—";
    return `<div class="replay-live-row ${x.finished ? "is-finished" : x.started ? "is-active" : ""}"><span class="replay-live-rank">${x.rank??"—"}</span><span class="replay-live-boat"><i style="--row-color:${/^#[0-9a-f]{6}$/i.test(x.boat.color || "") ? x.boat.color : "#c6a878"}"></i><b>${esc(x.boat.boatName || "Brod")}</b><small>${status}</small></span><strong>${detail}</strong></div>`;
  }).join("") : '<div class="replay-live-empty">Nema podataka za ovaj trenutak snimke.</div>';
}
raceSel.onchange = async () => {
  currentRace = races.find(r => r.id === raceSel.value) || null;
  renderOfficialResults(currentRace);
  const allowed = currentRace ? eligibleBoats(currentRace) : [];
  boatSel.innerHTML = '<option value="">Svi brodovi</option>' + allowed.map(b => `<option value="${esc(b.id)}">${esc(b.boatName)}</option>`).join("");
  await load();
};
boatSel.onchange = load;
async function load() {
  stop(); points = []; index = 0; fitted = false;
  lines.forEach(layer => map.removeLayer(layer)); markers.forEach(layer => map.removeLayer(layer)); lines.clear(); markers.clear();
  if (!raceSel.value) { seek.max = 0; draw(); return; }
  try {
    points = await getTrackPoints(raceSel.value, boatSel.value);
    points = points.filter(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Number.isFinite(Number(p.timestamp))).sort((a, b) => a.timestamp - b.timestamp);
    seek.max = Math.max(0, points.length - 1); seek.value = 0;
    draw();
  } catch (error) { time.textContent = `Greška učitavanja snimke: ${error.message || error}`; }
}
function draw() {
  for (const layer of lines.values()) map.removeLayer(layer);
  for (const layer of markers.values()) map.removeLayer(layer);
  lines.clear(); markers.clear();
  if (!points.length) {
    time.textContent = "Nema snimljenih GPS točaka za odabranu regatu";
    liveRows.innerHTML = '<div class="replay-live-empty">Nema GPS snimke.</div>';
    return;
  }
  const current = points[index], cursorTime = Number(current.timestamp);
  const visible = points.slice(0, index + 1), groups = new Map();
  for (const point of visible) { if (!groups.has(point.boatId)) groups.set(point.boatId, []); groups.get(point.boatId).push(point); }
  for (const [boatId, track] of groups) {
    const boat = boats.find(b => b.id === boatId), color = boat?.color || "#c6a878";
    const coords = track.map(x => [Number(x.lat), Number(x.lng)]);
    if (coords.length > 1) lines.set(boatId, L.polyline(coords, { color, weight: 3, opacity: .8 }).addTo(map));
    const last = track[track.length - 1], previous = track.length > 1 ? track[track.length - 2] : null;
    const headingPoint = { ...last, courseHeading: last.heading != null ? Number(last.heading) : bearingBetween(previous, last) };
    const marker = L.marker([last.lat, last.lng], { icon: boatIcon(boat, headingPoint), zIndexOffset: 500 }).addTo(map);
    marker.bindPopup(`<strong>${esc(boat?.boatName || "Brod")}</strong><br>${Number(last.speed || 0).toFixed(1)} kn<br>${fmtClock(last.timestamp)}`);
    markers.set(boatId, marker);
  }
  renderHistoricalStandings(cursorTime);
  time.textContent = `${new Date(cursorTime).toLocaleString("hr-HR")} · ${index + 1}/${points.length}`;
  if (!fitted) {
    const bounds = L.latLngBounds(points.map(x => [x.lat, x.lng]));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
    fitted = true;
  }
}
function stop() { if (timer) clearTimeout(timer); timer = null; }
function play() {
  stop();
  if (!points.length || index >= points.length - 1) return;
  const multiplier = Math.max(1, Number(speedSel.value) || 1);
  const advance = () => {
    if (index >= points.length - 1) { stop(); return; }
    const currentStamp = Number(points[index].timestamp) || Date.now();
    const nextStamp = Number(points[index + 1].timestamp) || currentStamp + 1000;
    index++; seek.value = index; draw();
    if (index < points.length - 1) timer = setTimeout(advance, Math.max(35, (nextStamp - currentStamp) / multiplier));
    else stop();
  };
  const gap = Math.max(35, ((Number(points[index + 1]?.timestamp) || Date.now() + 1000) - (Number(points[index].timestamp) || Date.now())) / multiplier);
  timer = setTimeout(advance, gap);
}
document.getElementById("playReplay").onclick = play;
document.getElementById("pauseReplay").onclick = stop;
speedSel.onchange = () => { if (timer) play(); };
seek.oninput = () => { index = Number(seek.value); draw(); };
document.getElementById("replayFullscreen").onclick = async () => {
  try {
    if (!document.fullscreenElement) await mapShell.requestFullscreen();
    else await document.exitFullscreen();
    setTimeout(() => map.invalidateSize(), 180);
  } catch (error) { console.warn("Fullscreen nije dostupan", error); }
};
document.addEventListener("fullscreenchange", () => setTimeout(() => map.invalidateSize(), 180));
renderOfficialResults(null);
