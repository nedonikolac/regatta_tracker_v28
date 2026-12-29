import {saveRace,getBoats,getRaces,getBoatClasses,saveBoatClass,getStorageMode,getStorageMessage} from "./data.js";
import {showNotice} from "./ui.js";
document.getElementById("menuToggle")?.addEventListener("click",()=>document.getElementById("mainNav").classList.toggle("open"));
document.getElementById("year").textContent=new Date().getFullYear();
const form=document.getElementById("raceForm"),waypoints=document.getElementById("waypoints");
const boatSelect=document.getElementById("raceBoats"),raceClassSelect=document.getElementById("raceClass");
const params=new URLSearchParams(location.search),editId=params.get("id");
const [boats,races,classes]=await Promise.all([getBoats(),getRaces(),getBoatClasses()]);
if(getStorageMode()==="local") showNotice(document.getElementById("formMessage"),"Lokalni način rada: regata će se spremiti u ovaj preglednik, ali neće biti vidljiva drugim uređajima."+(getStorageMessage()?" Firestore: "+getStorageMessage():""),true);
raceClassSelect.innerHTML='<option value="">Odaberi vrstu / klasu</option>'+classes.map(c=>`<option value="${c.replaceAll('&','&amp;').replaceAll('"','&quot;')}">${c}</option>`).join("");
document.getElementById("addRaceClass")?.addEventListener("click",async()=>{const input=document.getElementById("newRaceClass"),name=input.value.trim();try{const result=await saveBoatClass(name);const updated=await getBoatClasses();const current=raceClassSelect.value;raceClassSelect.innerHTML=updated.map(c=>`<option value="${c.replaceAll('&','&amp;').replaceAll('"','&quot;')}">${c}</option>`).join("");raceClassSelect.value=result.name;input.value="";showNotice(document.getElementById("formMessage"),result.exists?`Klasa „${result.name}” već postoji.`:`Klasa „${result.name}” dodana je u popis.`);}catch(err){showNotice(document.getElementById("formMessage"),err.message,true);}});
const scoringSelect=document.getElementById("scoringMethod"),distanceWrap=document.getElementById("courseDistanceWrap"); scoringSelect?.addEventListener("change",()=>{distanceWrap.style.display=scoringSelect.value==="tod"?"block":"none";});
boatSelect.innerHTML=boats.length?boats.map(b=>`<option value="${String(b.id).replaceAll('&','&amp;').replaceAll('"','&quot;')}">${[b.boatName,b.sailNumber].filter(Boolean).join(" · ")}</option>`).join(""):'<option disabled>Nema registriranih brodova — prvo ih dodaj u registar.</option>';
function addWaypoint(name="",coords=""){
  const row=document.createElement("div");row.className="waypoint-row";
  row.innerHTML='<input name="waypointName" aria-label="Naziv bove" placeholder="Naziv bove / lokacije"><input name="waypointCoords" aria-label="Koordinate bove" placeholder="Koordinate (odaberi na karti)"><button type="button" class="remove-waypoint">Ukloni</button>';
  row.querySelector('[name="waypointName"]').value=name||"";row.querySelector('[name="waypointCoords"]').value=coords||"";
  row.querySelector("button").onclick=()=>{row.remove();drawRouteMarkers();};
  row.querySelectorAll("input").forEach(input=>input.addEventListener("input",drawRouteMarkers));
  waypoints.append(row);drawRouteMarkers();return row;
}
document.getElementById("addWaypoint").addEventListener("click",()=>addWaypoint());

// Interaktivna karta za postavljanje starta, cilja i bova.
let routeMap=null, routeMarkers=[], routeMode="start1", activeWaypoint=null;
const routeHint=document.getElementById("routeMapHint");
const parseCoords=value=>{const m=String(value||"").trim().match(/^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/);if(!m)return null;const lat=Number(m[1]),lng=Number(m[2]);return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?[lat,lng]:null;};
function midpoint(a,b){return a&&b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a||b||null;}
function routePoints(){
  const out=[];
  const s1=parseCoords(form.elements.startBuoy1Coords.value),s2=parseCoords(form.elements.startBuoy2Coords.value);
  const f1=parseCoords(form.elements.finishBuoy1Coords.value),f2=parseCoords(form.elements.finishBuoy2Coords.value);
  const sm=midpoint(s1,s2)||parseCoords(form.elements.startCoords.value);
  const fm=midpoint(f1,f2)||parseCoords(form.elements.finishCoords.value);
  if(sm)out.push({type:"start",name:form.elements.startName.value||"Start",coords:sm});
  waypoints.querySelectorAll(".waypoint-row").forEach((row,i)=>{const c=parseCoords(row.querySelector('[name="waypointCoords"]').value);if(c)out.push({type:"buoy",name:row.querySelector('[name="waypointName"]').value||`Bova ${i+1}`,coords:c});});
  if(fm)out.push({type:"finish",name:form.elements.finishName.value||"Cilj",coords:fm});
  return {out,s1,s2,f1,f2};
}
function drawRouteMarkers(){
 if(!routeMap||!window.L)return;
 routeMarkers.forEach(m=>routeMap.removeLayer(m));routeMarkers=[];
 const {out,s1,s2,f1,f2}=routePoints();
 const addLine=(a,b,color,label)=>{if(a&&b){const line=L.polyline([a,b],{color,weight:5,opacity:.95}).addTo(routeMap);line.bindTooltip(label);routeMarkers.push(line);}};
 addLine(s1,s2,"#22c55e","START LINIJA");
 addLine(f1,f2,"#ef4444","CILJNA LINIJA");
 [[s1,"START BOVA 1","#22c55e"],[s2,"START BOVA 2","#22c55e"],[f1,"CILJ BOVA 1","#ef4444"],[f2,"CILJ BOVA 2","#ef4444"]].forEach(([point,label,color])=>{if(point){const m=L.circleMarker(point,{radius:8,color:"#fff",weight:2,fillColor:color,fillOpacity:1}).addTo(routeMap);m.bindTooltip(label,{permanent:true,direction:"top"});routeMarkers.push(m);}});
 out.forEach(p=>{
   const color=p.type==="start"?"#22c55e":p.type==="finish"?"#ef4444":"#d5a62e";
   const marker=L.circleMarker(p.coords,{radius:9,color:"#fff",weight:2,fillColor:color,fillOpacity:1}).addTo(routeMap);
   marker.bindTooltip(`${p.type==="start"?"START":p.type==="finish"?"CILJ":"BOVA"} · ${p.name}`,{direction:"top"});routeMarkers.push(marker);
 });
 if(out.length>1){const line=L.polyline(out.map(p=>p.coords),{color:"#c6a878",weight:3,dashArray:"7 7"}).addTo(routeMap);routeMarkers.push(line);}
 const pairs=[["startBuoy1Coords","startBuoy2Coords"],["finishBuoy1Coords","finishBuoy2Coords"]];
 for(const [a,b] of pairs){const mid=midpoint(parseCoords(form.elements[a].value),parseCoords(form.elements[b].value));if(mid){const target=a.startsWith("start")?"startCoords":"finishCoords";form.elements[target].value=`${mid[0].toFixed(6)}, ${mid[1].toFixed(6)}`;}}
}
function setRouteMode(mode){
 routeMode=mode;document.querySelectorAll(".route-mode").forEach(b=>b.classList.toggle("active",b.dataset.routeMode===mode));
 const labels={start1:"Klikni na kartu za prvu bovu startne linije.",start2:"Klikni na kartu za drugu bovu startne linije.",finish1:"Klikni na kartu za prvu bovu ciljne linije.",finish2:"Klikni na kartu za drugu bovu ciljne linije.",buoy:"Klikni na kartu za položaj međubove; zatim upiši njezino ime."};
 routeHint.textContent=labels[mode]||"Klikni na kartu.";
}
document.querySelectorAll(".route-mode").forEach(b=>b.addEventListener("click",()=>setRouteMode(b.dataset.routeMode)));
document.getElementById("mapAddBuoy").addEventListener("click",()=>{activeWaypoint=addWaypoint();setRouteMode("buoy");activeWaypoint.querySelector('[name="waypointName"]').focus();});
function applyRoutePoint(latlng){
 const coords=`${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`;
 const field={start1:"startBuoy1Coords",start2:"startBuoy2Coords",finish1:"finishBuoy1Coords",finish2:"finishBuoy2Coords"}[routeMode];
 if(field)form.elements[field].value=coords;
 else if(routeMode==="buoy"){if(!activeWaypoint||!waypoints.contains(activeWaypoint))activeWaypoint=addWaypoint();activeWaypoint.querySelector('[name="waypointCoords"]').value=coords;if(!activeWaypoint.querySelector('[name="waypointName"]').value.trim())activeWaypoint.querySelector('[name="waypointName"]').value=`Bova ${waypoints.querySelectorAll('.waypoint-row').length}`;}
 drawRouteMarkers();
}
document.getElementById("mapMyLocation").addEventListener("click",()=>{if(!navigator.geolocation){showNotice(document.getElementById("formMessage"),"Uređaj ne podržava GPS lokaciju.",true);return;}if(!window.isSecureContext){showNotice(document.getElementById("formMessage"),"GPS lokacija zahtijeva HTTPS vezu.",true);return;}if(!routeMap){routeHint.textContent="Karta se nije učitala. Osvježi stranicu i pokušaj ponovno.";return;}routeHint.textContent="Dohvaćam tvoju GPS lokaciju…";navigator.geolocation.getCurrentPosition(pos=>{const point={lat:pos.coords.latitude,lng:pos.coords.longitude};applyRoutePoint(point);routeMap.setView([point.lat,point.lng],16);routeHint.textContent="Tvoja lokacija je postavljena. Za bovu upiši ime u polje ispod karte.";},err=>{routeHint.textContent="Nije moguće dohvatiti lokaciju: "+err.message;},{enableHighAccuracy:true,timeout:15000,maximumAge:5000});});
for(const key of ["startName","startCoords","finishName","finishCoords","startBuoy1Coords","startBuoy2Coords","finishBuoy1Coords","finishBuoy2Coords"])form.elements[key].addEventListener("input",drawRouteMarkers);
if(window.L){routeMap=L.map("routeMap").setView([43.055,17.432],11);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap"}).addTo(routeMap);routeMap.on("click",e=>applyRoutePoint(e.latlng));setTimeout(()=>routeMap.invalidateSize(),150);}

const existing=races.find(r=>r.id===editId);
if(editId&&!existing){showNotice(document.getElementById("formMessage"),"Tražena regata nije pronađena.",true);}
if(existing){
  document.querySelector("h1").textContent="Uredi regatu";
  document.querySelector(".page-title p").textContent="Promijeni podatke, prijavljene brodove ili navigacijsku rutu.";
  form.querySelector('button[type="submit"]').textContent="Spremi promjene";
  for(const [key,value] of Object.entries(existing)){const field=form.elements.namedItem(key);if(field&&!['boatIds','waypoints'].includes(key)&&!field.length)field.value=(key==="className"&&value==="Open / ORC")?"ORC / Open":(value??"");}
  const selected=new Set([...(existing.boatIds||[]),...boats.filter(b=>b.raceId===existing.id).map(b=>b.id)]);for(const option of boatSelect.options)option.selected=selected.has(option.value);
  (existing.waypoints||[]).forEach(w=>addWaypoint(w.name,w.coords));drawRouteMarkers();
}
drawRouteMarkers();
form.addEventListener("submit",async e=>{e.preventDefault();const d=new FormData(form);const names=d.getAll("waypointName"),coords=d.getAll("waypointCoords");const race={id:existing?.id||(window.crypto&&crypto.randomUUID?crypto.randomUUID():`race-${Date.now()}-${Math.random().toString(16).slice(2)}`),name:d.get("name").trim(),club:d.get("club").trim(),className:d.get("className"),scoringMethod:d.get("scoringMethod")||"time",courseDistanceNm:Number(d.get("courseDistanceNm")||0),finishTimes:existing?.finishTimes||{},date:d.get("date"),startTime:d.get("startTime"),endDate:d.get("endDate"),contact:d.get("contact"),description:d.get("description"),startName:d.get("startName"),startCoords:d.get("startCoords"),startBuoy1Coords:d.get("startBuoy1Coords"),startBuoy2Coords:d.get("startBuoy2Coords"),finishName:d.get("finishName"),finishCoords:d.get("finishCoords"),finishBuoy1Coords:d.get("finishBuoy1Coords"),finishBuoy2Coords:d.get("finishBuoy2Coords"),startCrossings:existing?.startCrossings||{},finishCrossings:existing?.finishCrossings||{},boatIds:Array.from(boatSelect.selectedOptions).map(o=>o.value),waypoints:names.map((name,i)=>({name,coords:coords[i]||""})).filter(x=>x.name||x.coords),createdAt:existing?.createdAt||Date.now()};try{await saveRace(race);showNotice(document.getElementById("formMessage"),existing?"Promjene regate su spremljene. Otvaram popis regata...":"Regata je spremljena. Otvaram popis regata...");setTimeout(()=>location.href="regate.html",900);}catch(err){showNotice(document.getElementById("formMessage"),"Greška pri spremanju: "+err.message,true);}});
