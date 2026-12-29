import {getRaces,getBoats,savePosition,saveTrackPoint,getTrackPoints,watchPositions,getStorageMode,getStorageMessage,saveRace} from "./data.js";
import {esc} from "./ui.js";
document.getElementById("menuToggle")?.addEventListener("click",()=>document.getElementById("mainNav").classList.toggle("open"));
document.getElementById("year").textContent=new Date().getFullYear();
const [races,boats]=await Promise.all([getRaces(),getBoats()]);
const gpsRace=document.getElementById("gpsRace"),shareRace=document.getElementById("shareRace"),shareBoat=document.getElementById("shareBoat");
const options='<option value="">Odaberi regatu...</option>'+races.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("");
gpsRace.innerHTML=options;shareRace.innerHTML=options;
let map=null,markers=new Map(),unwatch=null,watchId=null,currentPositions=[],lastPositionSave=0,lastTrackSave=0;
let routeLayer=null,courseLine=null,trackLayers=new Map(),previousPositions=new Map(),markerPreviousPositions=new Map(),markerHeadings=new Map(),activeRace=null,finishSaveQueue=Promise.resolve();
if(window.L){
  routeLayer=L.layerGroup();courseLine=L.layerGroup();
  map=L.map("map").setView([43.05,17.45],8);
  let tileLayer=L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  let tileFallbackUsed=false;
  tileLayer.on("tileerror",()=>{
    if(tileFallbackUsed)return;
    tileFallbackUsed=true;
    map.removeLayer(tileLayer);
    tileLayer=L.tileLayer("https://{s}.tile.openstreetmap.de/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  });
  routeLayer.addTo(map);courseLine.addTo(map);
  setTimeout(()=>map.invalidateSize(),250);
}else{
  const mapEl=document.getElementById("map");
  if(mapEl)mapEl.innerHTML='<div class="empty-state"><h3>Kartografska biblioteka nije učitana</h3><p>Provjeri internetsku vezu ili osvježi stranicu. Karta koristi Leaflet i OpenStreetMap.</p></div>';
}

const gpsMapStage=document.getElementById("gpsMapStage");
document.getElementById("gpsMapFullscreen")?.addEventListener("click",async()=>{try{if(!document.fullscreenElement)await gpsMapStage.requestFullscreen();else await document.exitFullscreen();}catch(e){console.warn("Fullscreen nije dostupan",e);}});
document.addEventListener("fullscreenchange",()=>setTimeout(()=>map?.invalidateSize(),180));

function parseCoords(value){if(!value)return null;const nums=String(value).trim().replace(/[°NSEW]/gi,"").split(/[,\s;]+/).map(Number);if(nums.length<2||!Number.isFinite(nums[0])||!Number.isFinite(nums[1]))return null;return [nums[0],nums[1]];}
async function geocodePlace(name){
  if(!name)return null;
  try{
    const url=`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(name)}`;
    const response=await fetch(url,{headers:{"Accept":"application/json"}});
    if(!response.ok)return null;
    const rows=await response.json();
    if(!rows.length)return null;
    return [Number(rows[0].lat),Number(rows[0].lon)];
  }catch(error){console.warn("Geokodiranje lokacije nije uspjelo:",name,error);return null;}
}
async function resolvePoint(name,coords,type){
  let position=parseCoords(coords);
  if(!position&&name)position=await geocodePlace(name);
  return position?{name:name||type.toUpperCase(),coords:position,type}:null;
}
async function racePoints(r){
  const pts=[];
  const start=await resolvePoint(r.startName,r.startCoords,"start");if(start)pts.push(start);
  for(let i=0;i<(r.waypoints||[]).length;i++){const w=r.waypoints[i];const point=await resolvePoint(w.name,w.coords,"buoy");if(point)pts.push(point);}
  const finish=await resolvePoint(r.finishName,r.finishCoords,"finish");if(finish)pts.push(finish);
  return pts;
}
function parsePair(value){if(!value)return null;const nums=String(value).trim().replace(/[°NSEW]/gi,"").split(/[ ,;]+/).map(Number);return nums.length>=2&&Number.isFinite(nums[0])&&Number.isFinite(nums[1])?{lat:nums[0],lng:nums[1]}:null;}
function midpoint(a,b){return a&&b?{lat:(a.lat+b.lat)/2,lng:(a.lng+b.lng)/2}:a||b||null;}
async function drawCourse(r){
 const s1=parsePair(r.startBuoy1Coords),s2=parsePair(r.startBuoy2Coords),f1=parsePair(r.finishBuoy1Coords),f2=parsePair(r.finishBuoy2Coords);
 const pts=[];
 const start=midpoint(s1,s2)||await resolvePoint(r.startName,r.startCoords,"start");if(start)pts.push({...start,name:r.startName||"Start",type:"start"});
 for(let i=0;i<(r.waypoints||[]).length;i++){const w=r.waypoints[i],point=await resolvePoint(w.name,w.coords,"buoy");if(point)pts.push(point);}
 const finish=midpoint(f1,f2)||await resolvePoint(r.finishName,r.finishCoords,"finish");if(finish)pts.push({...finish,name:r.finishName||"Cilj",type:"finish"});
 if(!map||!routeLayer||!courseLine)return;
 routeLayer.clearLayers();courseLine.clearLayers();
 if(s1&&s2){L.polyline([[s1.lat,s1.lng],[s2.lat,s2.lng]],{color:"#22c55e",weight:6,opacity:1}).addTo(routeLayer).bindTooltip("STARTNA LINIJA");[[s1,"START BOVA 1"],[s2,"START BOVA 2"]].forEach(([p,label])=>L.circleMarker([p.lat,p.lng],{radius:8,color:"#fff",weight:2,fillColor:"#22c55e",fillOpacity:1}).addTo(routeLayer).bindTooltip(label,{permanent:true,direction:"top"}));}
 if(f1&&f2){L.polyline([[f1.lat,f1.lng],[f2.lat,f2.lng]],{color:"#ef4444",weight:6,opacity:1}).addTo(routeLayer).bindTooltip("CILJNA LINIJA");[[f1,"CILJ BOVA 1"],[f2,"CILJ BOVA 2"]].forEach(([p,label])=>L.circleMarker([p.lat,p.lng],{radius:8,color:"#fff",weight:2,fillColor:"#ef4444",fillOpacity:1}).addTo(routeLayer).bindTooltip(label,{permanent:true,direction:"top"}));}
 if(!pts.length){document.getElementById("leaderboardRows").innerHTML='<p class="muted">Ruta nema prepoznatljivih koordinata. Unesi GPS koordinate ili provjeri nazive lokacija.</p>';return;}
 pts.forEach((p,i)=>{
  const color=p.type==="start"?"#22c55e":p.type==="finish"?"#ef4444":"#eab308";
  const label=p.type==="start"?"START":p.type==="finish"?"CILJ":`BOVA ${i}`;
  const marker=L.circleMarker([p.lat??p.coords?.[0],p.lng??p.coords?.[1]],{radius:p.type==="start"||p.type==="finish"?10:9,color:"#ffffff",weight:2,fillColor:color,fillOpacity:1}).addTo(routeLayer);
  marker.bindTooltip(`${label} · ${esc(p.name)}`,{permanent:true,direction:"top",offset:[0,-10]});
 });
 if(pts.length>1)L.polyline(pts.map(p=>[p.lat??p.coords[0],p.lng??p.coords[1]]),{color:"#c6a878",weight:4,dashArray:"9 7",opacity:1}).addTo(courseLine);
 const bounds=L.latLngBounds(pts.map(p=>[p.lat??p.coords[0],p.lng??p.coords[1]]));
 map.setView([pts[0].lat??pts[0].coords[0],pts[0].lng??pts[0].coords[1]],14,{animate:true});
 setTimeout(()=>{if(map&&bounds.isValid())map.fitBounds(bounds,{padding:[55,55],maxZoom:13,animate:true});},900);
}
function formatElapsed(ms){
 const sec=Math.max(0,Math.floor(ms/1000)),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;
 return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":");
}
function cross(a,b,c,d){
 const orient=(p,q,r)=>(q.lng-p.lng)*(r.lat-p.lat)-(q.lat-p.lat)*(r.lng-p.lng);
 const on=(p,q,r)=>q.lng>=Math.min(p.lng,r.lng)-1e-10&&q.lng<=Math.max(p.lng,r.lng)+1e-10&&q.lat>=Math.min(p.lat,r.lat)-1e-10&&q.lat<=Math.max(p.lat,r.lat)+1e-10;
 const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
 if(Math.sign(o1)!==Math.sign(o2)&&Math.sign(o3)!==Math.sign(o4))return true;
 return (Math.abs(o1)<1e-10&&on(a,c,b))||(Math.abs(o2)<1e-10&&on(a,d,b))||(Math.abs(o3)<1e-10&&on(c,a,d))||(Math.abs(o4)<1e-10&&on(c,b,d));
}
function crossingTime(prev,current,p1,p2){
 if(!prev||!current||!p1||!p2||!cross(prev,current,p1,p2))return null;
 const x1=prev.lng,y1=prev.lat,x2=current.lng,y2=current.lat,x3=p1.lng,y3=p1.lat,x4=p2.lng,y4=p2.lat;
 const den=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4);if(Math.abs(den)<1e-12)return current.timestamp;
 const t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/den;
 return Math.round((prev.timestamp||current.timestamp)+Math.max(0,Math.min(1,t))*((current.timestamp||Date.now())-(prev.timestamp||current.timestamp)));
}
function officialStartTimestamp(race){
 if(!race?.date||!race?.startTime)return null;
 const value=new Date(`${race.date}T${race.startTime}:00`).getTime();
 return Number.isFinite(value)?value:null;
}
function processCrossings(positions){
 if(!activeRace)return;
 const s1=parsePair(activeRace.startBuoy1Coords),s2=parsePair(activeRace.startBuoy2Coords),f1=parsePair(activeRace.finishBuoy1Coords),f2=parsePair(activeRace.finishBuoy2Coords);
 for(const p of positions||[]){
  if(!p||!p.boatId||p.lat==null||p.lng==null)continue;
  const lat=Number(p.lat),lng=Number(p.lng);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)continue;
  const prev=previousPositions.get(p.boatId),current={lat,lng,timestamp:Number(p.timestamp)||Date.now()};
  if(prev){
   if(s1&&s2&&!activeRace.startCrossings?.[p.boatId]){
    const at=crossingTime(prev,current,s1,s2);
    const scheduledStart=officialStartTimestamp(activeRace);
    if(at&&(!scheduledStart||at>=scheduledStart)){activeRace.startCrossings={...(activeRace.startCrossings||{}),[p.boatId]:at};const boat=boats.find(b=>b.id===p.boatId);setStatus(`${boat?.boatName||"Brod"} prošao je startnu liniju · ${new Date(at).toLocaleTimeString("hr-HR")}`);finishSaveQueue=finishSaveQueue.then(()=>saveRace(activeRace)).catch(e=>{setStatus("Greška spremanja startnog prolaska: "+e.message,true);});}
   }
   const scheduledStart=officialStartTimestamp(activeRace);
   if(f1&&f2&&((activeRace.startCrossings?.[p.boatId]&&!scheduledStart)||(scheduledStart&&current.timestamp>=scheduledStart))&&!activeRace.finishCrossings?.[p.boatId]){
    const at=crossingTime(prev,current,f1,f2);
    if(at){
     const started=officialStartTimestamp(activeRace)||Number(activeRace.startCrossings?.[p.boatId]);
     const elapsed=started?Math.max(0,at-started):null;
     activeRace.finishCrossings={...(activeRace.finishCrossings||{}),[p.boatId]:at};
     if(elapsed!==null){activeRace.finishTimes={...(activeRace.finishTimes||{}),[p.boatId]:formatElapsed(elapsed)};activeRace.finishElapsedMs={...(activeRace.finishElapsedMs||{}),[p.boatId]:elapsed};}
     const boat=boats.find(b=>b.id===p.boatId);
     setStatus(`${boat?.boatName||"Brod"} prošao je cilj${elapsed!==null?` · ${formatElapsed(elapsed)}`:""}`);
     finishSaveQueue=finishSaveQueue.then(()=>saveRace(activeRace)).catch(e=>{setStatus("Greška spremanja prolaska kroz cilj: "+e.message,true);});
    }
   }
  }
  previousPositions.set(p.boatId,current);
 }
}
function bearingBetween(a,b){
 if(!a||!b)return null;const rad=x=>x*Math.PI/180,deg=x=>(x+360)%360;
 const p1=rad(a.lat),p2=rad(b.lat),dl=rad(b.lng-a.lng);
 const y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl);
 return deg(Math.atan2(y,x)*180/Math.PI);
}
function boatIcon(b,heading=0){
 const color=/^#[0-9a-f]{6}$/i.test(b?.color||"")?b.color:"#c6a878";
 const angle=Number.isFinite(Number(heading))?Number(heading):0;
 return L.divIcon({className:"boat-marker-wrap",html:`<div class="boat-marker" style="--boat-heading:${angle}deg"><svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 3 C22 13 15 28 15 39 C15 47 21 52 28 54 C35 52 41 47 41 39 C41 28 34 13 28 3Z" fill="${color}" stroke="#26323a" stroke-width="2.4" stroke-linejoin="round"/><path d="M27 10 L27 40 L10 35 C14 24 20 15 27 10Z" fill="#f5f7f8" stroke="#26323a" stroke-width="1.5"/><path d="M30 14 L30 40 L45 35 C41 25 36 18 30 14Z" fill="#dce6eb" stroke="#26323a" stroke-width="1.5"/><path d="M28 5 L28 47" stroke="#26323a" stroke-width="1.7"/><path d="M20 43 Q28 49 36 43" fill="none" stroke="#fff" stroke-width="1.4"/></svg></div>`,iconSize:[42,42],iconAnchor:[21,21]});
}
function distanceMeters(a,b){if(!a||!b||![a.lat,a.lng,b.lat,b.lng].every(Number.isFinite))return Infinity;const R=6371000,toRad=x=>x*Math.PI/180,dLat=toRad(b.lat-a.lat),dLon=toRad(b.lng-a.lng),x=Math.sin(dLat/2)**2+Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLon/2)**2;return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));}
function showBoatDetails(b,p){if(!b)return;const panel=document.getElementById("boatDetails"),content=document.getElementById("boatDetailsContent");content.innerHTML=`${b.photo?`<img class="detail-photo" src="${b.photo}" alt="Fotografija broda ${esc(b.boatName)}">`:'<div class="detail-photo-placeholder">NEMA FOTOGRAFIJE</div>'}<span class="eyebrow">PODACI O BRODU</span><h2>${esc(b.boatName)}</h2><p class="detail-model">${esc(b.model||b.boatClass||"Jedrilica")}</p><div class="detail-speed"><span>Trenutačna brzina</span><strong>${Number(p?.speed||0).toFixed(1)} kn</strong></div><dl class="detail-data"><div><dt>Kormilar</dt><dd>${esc(`${b.skipperFirst||""} ${b.skipperLast||""}`.trim()||"—")}</dd></div><div><dt>Duljina</dt><dd>${b.length?`${Number(b.length).toFixed(2)} m / ${(Number(b.length)*3.28084).toFixed(1)} ft`:"—"}</dd></div><div><dt>Broj jedra</dt><dd>${esc(b.sailNumber||"—")}</dd></div><div><dt>Klasa</dt><dd>${esc(b.boatClass||"—")}</dd></div><div><dt>Registracija</dt><dd>${esc(b.registration||"—")}</dd></div><div><dt>Klub</dt><dd>${esc(b.club||"—")}</dd></div><div><dt>Država</dt><dd>${esc(b.country||"—")}</dd></div><div class="detail-wide"><dt>Posada</dt><dd>${esc(b.crew||"—")}</dd></div><div><dt>E-mail</dt><dd>${esc(b.email||"—")}</dd></div><div><dt>Telefon</dt><dd>${esc(b.phone||"—")}</dd></div></dl>`;panel.classList.remove("hidden");}
document.getElementById("closeBoatDetails").addEventListener("click",()=>document.getElementById("boatDetails").classList.add("hidden"));
function updateBoatChoices(){const selectedRace=races.find(r=>r.id===shareRace.value);const allowed=new Set(selectedRace?.boatIds||[]);const list=boats.filter(b=>allowed.has(b.id)||(!selectedRace?.boatIds&&b.raceId===shareRace.value));shareBoat.innerHTML='<option value="">Odaberi svoj brod...</option>'+list.map(b=>`<option value="${esc(b.id)}">${esc(b.boatName)} — ${esc(b.skipperFirst)} ${esc(b.skipperLast)}</option>`).join("");}
shareRace.addEventListener("change",updateBoatChoices);
function drawPositions(positions){const valid=(positions||[]).filter(p=>p&&p.boatId&&p.lat!=null&&p.lng!=null&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng))&&Math.abs(Number(p.lat))<=90&&Math.abs(Number(p.lng))<=180);processCrossings(valid);const active=valid.filter(p=>Date.now()-(p.timestamp||0)<120000);currentPositions=active;document.getElementById("liveCount").textContent=active.length;document.getElementById("gpsBoatList").innerHTML=active.length?active.map(p=>{const b=boats.find(x=>x.id===p.boatId);return `<div class="gps-boat"><span><strong>${esc(b?.boatName||"Nepoznat brod")}</strong><br><small>${Number(p.speed||0).toFixed(1)} kn</small></span><small>${new Date(p.timestamp).toLocaleTimeString("hr-HR")}</small></div>`}).join(""):'<p class="muted">Trenutno nema aktivnih GPS odašiljača.</p>';
const finishCoords=activeRace?midpoint(parsePair(activeRace.finishBuoy1Coords),parsePair(activeRace.finishBuoy2Coords)):null;
const registered=activeRace?(activeRace.boatIds||[]).map(id=>boats.find(b=>b.id===id)).filter(Boolean):[];
const raceBoats=registered.length?registered:boats.filter(b=>b.raceId===activeRace?.id);
const scoring=activeRace?.scoringMethod||"time";
const durationSeconds=value=>{const match=String(value||"").trim().match(/^(\d{2,}):([0-5]\d):([0-5]\d)$/);return match?Number(match[1])*3600+Number(match[2])*60+Number(match[3]):null;};
const formatRaceDuration=seconds=>{if(!Number.isFinite(seconds)||seconds<0)return "—";const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.floor(seconds%60);return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":");};
const correctedFor=(boat,finishAt)=>{
 if(scoring==="time")return null;
 const has=(v)=>v!=null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>0;
 const rated=scoring==="tot"?has(boat.orcToT):scoring==="tod"?has(boat.orcToD):scoring==="custom"?has(boat.handicapFactor):false;
 if(!rated)return null;
 const official=officialStartTimestamp(activeRace);
 const manual=activeRace?.manualFinishTimes?.[boat.id]??activeRace?.finishTimes?.[boat.id];
 const elapsed=finishAt&&official?Math.max(0,(finishAt-official)/1000):durationSeconds(manual);
 if(elapsed==null)return null;
 if(scoring==="tot")return elapsed*Number(boat.orcToT);
 if(scoring==="tod")return elapsed-Number(boat.orcToD)*Number(activeRace.courseDistanceNm||0);
 return elapsed*Number(boat.handicapFactor);
};
const ranked=raceBoats.map(b=>{const p=active.find(x=>x.boatId===b.id)||null;const finishAt=Number(activeRace?.finishCrossings?.[b.id])||null;const startAt=officialStartTimestamp(activeRace)||Number(activeRace?.startCrossings?.[b.id])||null;const distance=p&&finishCoords?distanceMeters({lat:Number(p.lat),lng:Number(p.lng)},finishCoords):Infinity;const corrected=correctedFor(b,finishAt);return {p,b,finishAt,startAt,distance,corrected};}).sort((a,b)=>{
 if(scoring!=="time"){if(a.corrected!=null&&b.corrected!=null)return a.corrected-b.corrected;if(a.corrected!=null)return -1;if(b.corrected!=null)return 1;}
 if(a.finishAt&&b.finishAt)return a.finishAt-b.finishAt;if(a.finishAt)return -1;if(b.finishAt)return 1;if(a.p&&b.p&&Number.isFinite(a.distance)&&Number.isFinite(b.distance))return a.distance-b.distance;if(a.p)return -1;if(b.p)return 1;return 0;
});
document.getElementById("leaderboardRows").innerHTML=ranked.length?ranked.map(({p,b,finishAt,startAt,corrected},i)=>{const status=finishAt?"CILJ":startAt&&startAt<=Date.now()?"STARTAO":"NIJE STARTAO";const detail=corrected!=null?`PREMJER ${formatRaceDuration(corrected)}`:finishAt?new Date(finishAt).toLocaleTimeString("hr-HR"):p?`${Number(p.speed||0).toFixed(1)} kn`:"—";return `<button type="button" class="leader-row" data-boat="${esc(b.id)}"><span class="leader-rank">${i+1}</span><span class="leader-name">${esc(b.boatName)}<small>${status}</small></span><strong>${detail}</strong></button>`;}).join(""):'<p class="muted">Odabrana regata nema prijavljenih brodova.</p>';
document.querySelectorAll("#leaderboardRows .leader-row").forEach(el=>el.addEventListener("click",()=>{const entry=ranked.find(x=>x.b.id===el.dataset.boat);if(!entry)return;const marker=markers.get(entry.b.id);if(marker){map.setView(marker.getLatLng(),15,{animate:true});marker.openPopup();}if(entry.p)showBoatDetails(entry.b,entry.p);}));
ranked.forEach(({p,b})=>{if(!map||!p||p.lat==null||p.lng==null)return;const previous=markerPreviousPositions.get(b.id),currentPoint={lat:Number(p.lat),lng:Number(p.lng)};const measuredHeading=bearingBetween(previous,currentPoint);const heading=p.heading!=null&&Number.isFinite(Number(p.heading))?Number(p.heading):(measuredHeading!==null?measuredHeading:(markerHeadings.get(b.id)||0));markerPreviousPositions.set(b.id,currentPoint);markerHeadings.set(b.id,heading);let track=trackLayers.get(b.id);if(!track){track=L.polyline([[p.lat,p.lng]],{color:b.color||"#c6a878",weight:3,opacity:.8}).addTo(map);trackLayers.set(b.id,track);}else{const last=track.getLatLngs().slice(-1)[0];if(!last||last.lat!==p.lat||last.lng!==p.lng)track.addLatLng([p.lat,p.lng]);}let marker=markers.get(p.boatId);if(!marker){marker=L.marker([p.lat,p.lng],{icon:boatIcon(b,heading)}).addTo(map);markers.set(p.boatId,marker);marker.on("click",()=>showBoatDetails(b,currentPositions.find(x=>x.boatId===b.id)||p));}else{marker.setLatLng([p.lat,p.lng]);marker.setIcon(boatIcon(b,heading));}marker.bindTooltip(`${esc(b.boatName)} · ${Number(p.speed||0).toFixed(1)} kn`,{permanent:true,direction:"top",offset:[0,-15],className:"boat-label"});marker.bindPopup(`<b>${esc(b.boatName)}</b><br>${Number(p.speed||0).toFixed(1)} kn`);});}
async function drawSavedTracks(id){if(!map)return;trackLayers.forEach(layer=>map.removeLayer(layer));trackLayers.clear();try{const points=await getTrackPoints(id);const grouped=new Map();for(const point of points){if(!grouped.has(point.boatId))grouped.set(point.boatId,[]);grouped.get(point.boatId).push([point.lat,point.lng]);}for(const [boatId,coords] of grouped){const line=L.polyline(coords,{color:boats.find(b=>b.id===boatId)?.color||"#c6a878",weight:3,opacity:.8}).addTo(map);trackLayers.set(boatId,line);}}catch(e){console.warn("Tragovi nisu učitani",e);}}
function watchRace(id){if(unwatch)unwatch();markers.forEach(m=>map?.removeLayer(m));markers.clear();document.getElementById("boatDetails").classList.add("hidden");if(!id){routeLayer?.clearLayers();courseLine?.clearLayers();document.getElementById("gpsBoatList").innerHTML='<p class="muted">Odaberi regatu za prikaz brodova.</p>';document.getElementById("leaderboardRows").innerHTML='<p class="muted">Odaberi regatu.</p>';document.getElementById("liveCount").textContent="0";return;}const race=races.find(r=>r.id===id);activeRace=race||null;previousPositions.clear();markerPreviousPositions.clear();markerHeadings.clear();if(race)drawCourse(race);drawSavedTracks(id);unwatch=watchPositions(id,drawPositions);}
gpsRace.addEventListener("change",()=>watchRace(gpsRace.value));
const params=new URLSearchParams(location.search);if(params.get("race")&&races.some(r=>r.id===params.get("race"))){gpsRace.value=params.get("race");watchRace(gpsRace.value);}
async function sendGpsPosition(pos, session){const now=Date.now();if(now-lastPositionSave<2000)return;lastPositionSave=now;const p={raceId:session.raceId,boatId:session.boatId,lat:pos.coords.latitude,lng:pos.coords.longitude,speed:pos.coords.speed?pos.coords.speed*1.94384:0,heading:pos.coords.heading,timestamp:Date.now()};try{await savePosition(p);if(now-lastTrackSave>=5000){lastTrackSave=now;await saveTrackPoint(p);}const startButton=document.getElementById("startGps");if(startButton){startButton.textContent="✓ Dijeljenje aktivno";startButton.classList.remove("is-sharing-pending");startButton.classList.add("is-sharing");}setStatus(`LOKACIJA SE DIJELI · ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`,false,"active");}catch(e){setStatus("Greška slanja lokacije: "+e.message,true);}}
let screenWakeLock=null;
async function requestWakeLock(){
 try{if("wakeLock" in navigator&&document.visibilityState==="visible")screenWakeLock=await navigator.wakeLock.request("screen");}
 catch(error){console.info("Wake Lock nije dostupan:",error?.message||error);}
}
function releaseWakeLock(){if(screenWakeLock){screenWakeLock.release().catch(()=>{});screenWakeLock=null;}}
function startTracking(raceId,boatId){
 if(!raceId||!boatId){setStatus("Odaberi regatu i svoj brod.",true);return;}
 if(!navigator.geolocation){setStatus("Ovaj preglednik ne podržava GPS lokaciju.",true);return;}
 if(!window.isSecureContext){setStatus("GPS zahtijeva HTTPS vezu (ili localhost).",true);return;}
 const session={raceId,boatId,startedAt:Date.now()};localStorage.setItem("rt_gps_session",JSON.stringify(session));
 if(watchId!==null)navigator.geolocation.clearWatch(watchId);
 watchId=navigator.geolocation.watchPosition(pos=>sendGpsPosition(pos,session),err=>{const button=document.getElementById("startGps");if(button){button.textContent="⚠ GPS nije dostupan";button.classList.remove("is-sharing-pending");}setStatus("GPS greška: "+err.message,true);},{enableHighAccuracy:true,maximumAge:3000,timeout:20000});
 requestWakeLock();
 document.getElementById("startGps").disabled=true;document.getElementById("startGps").textContent="⏳ Tražim GPS signal";document.getElementById("startGps").classList.add("is-sharing-pending");document.getElementById("stopGps").disabled=false;
 setStatus("TRAŽIM GPS SIGNAL…",false,"pending");
}
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible"&&watchId!==null){
  requestWakeLock();
  const raw=localStorage.getItem("rt_gps_session");let session=null;try{session=JSON.parse(raw||"null")}catch{}
  if(session)navigator.geolocation.getCurrentPosition(pos=>sendGpsPosition(pos,session),()=>{}, {enableHighAccuracy:true,maximumAge:0,timeout:15000});
 }else if(document.visibilityState!=="visible")releaseWakeLock();
});
document.getElementById("startGps").disabled=false;document.getElementById("stopGps").disabled=true;setStatus("Odaberi regatu i brod pa pokreni dijeljenje lokacije.");
document.getElementById("startGps").addEventListener("click",()=>startTracking(shareRace.value,shareBoat.value));
document.getElementById("stopGps").addEventListener("click",()=>{if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;releaseWakeLock();localStorage.removeItem("rt_gps_session");document.getElementById("startGps").disabled=false;document.getElementById("startGps").textContent="▶ Pokreni dijeljenje lokacije";document.getElementById("startGps").classList.remove("is-sharing","is-sharing-pending");document.getElementById("stopGps").disabled=true;setStatus("GPS NIJE AKTIVAN");});
const restored=(()=>{try{return JSON.parse(localStorage.getItem("rt_gps_session")||"null")}catch{return null}})();if(restored){shareRace.value=restored.raceId;updateBoatChoices();shareBoat.value=restored.boatId;startTracking(restored.raceId,restored.boatId);}
function setStatus(msg,error=false,state=""){const el=document.getElementById("gpsStatus");if(!el)return;el.textContent=msg;el.classList.toggle("error",error);el.classList.toggle("is-active",state==="active");el.classList.toggle("is-pending",state==="pending");}
if(getStorageMode()==="local")setStatus("Lokalni način rada: podaci se spremaju samo na ovom uređaju. Za dijeljenje uživo provjeri Firebase/Firestore postavke."+ (getStorageMessage() ? " Detalj: "+getStorageMessage() : ""));
