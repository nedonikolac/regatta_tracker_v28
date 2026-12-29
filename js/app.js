import { getRaces, getBoats, getPositions, getTrackPoints, getStorageMode, watchPositions } from "./data.js";
import { statusForRace, raceCard, esc } from "./ui.js";

document.getElementById("menuToggle")?.addEventListener("click",()=>document.getElementById("mainNav").classList.toggle("open"));
document.getElementById("year").textContent=new Date().getFullYear();
const [races,boats]=await Promise.all([getRaces(),getBoats()]);
document.getElementById("statRaces").textContent=races.length;
document.getElementById("statBoats").textContent=boats.length;
let live=0; for(const r of races){try{live+=(await getPositions(r.id)).filter(p=>Date.now()-p.timestamp<120000).length;}catch{}}
document.getElementById("statLive").textContent=live;
const wrap=document.getElementById("homeRaces");
if(races.length){document.getElementById("homeEmpty").classList.add("hidden");wrap.innerHTML=races.slice().sort((a,b)=>(a.date||"").localeCompare(b.date||"")).slice(0,6).map(r=>raceCard(r,boats.filter(b=>(r.boatIds||[]).includes(b.id)||b.raceId===r.id).length)).join("");}

// Karta prikazuje regatu koja je danas aktivna prema datumu početka i završetka.
const today=new Date().toISOString().slice(0,10);
const activeRace=races.filter(r=>r.date && r.date<=today && (!r.endDate || r.endDate>=today)).sort((a,b)=>(b.date||"").localeCompare(a.date||""))[0];
const mapEl=document.getElementById("homeLiveMap"), message=document.getElementById("homeMapMessage");
if(mapEl && window.L){
  const map=L.map(mapEl,{scrollWheelZoom:true}).setView([43.05,17.45],9);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  const markers=new Map(), previousHomePositions=new Map(), homeTrackLayers=new Map(), homeTrackLast=new Map(); let stopWatching=null, homeCourseCoords=[]; const homeRows=document.getElementById("homeLeaderboardRows");
  const bearingBetween=(a,b)=>{if(!a||!b)return 0;const rad=x=>x*Math.PI/180,deg=x=>(x+360)%360,p1=rad(a.lat),p2=rad(b.lat),dl=rad(b.lng-a.lng),y=Math.sin(dl)*Math.cos(p2),x=Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl);return deg(Math.atan2(y,x)*180/Math.PI);};
  const boatIcon=(boat,heading=0)=>{const color=/^#[0-9a-f]{6}$/i.test(boat?.color||"")?boat.color:"#c6a878";return L.divIcon({className:"boat-marker-wrap",html:`<div class="boat-marker" style="--boat-heading:${Number(heading)||0}deg"><svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 3 C22 13 15 28 15 39 C15 47 21 52 28 54 C35 52 41 47 41 39 C41 28 34 13 28 3Z" fill="${color}" stroke="#26323a" stroke-width="2.4"/><path d="M27 10 L27 40 L10 35 C14 24 20 15 27 10Z" fill="#f5f7f8" stroke="#26323a" stroke-width="1.5"/><path d="M30 14 L30 40 L45 35 C41 25 36 18 30 14Z" fill="#dce6eb" stroke="#26323a" stroke-width="1.5"/><path d="M28 5 L28 47" stroke="#26323a" stroke-width="1.7"/></svg></div>`,iconSize:[42,42],iconAnchor:[21,21]});};
  const parseHomeCoords=value=>{if(!value)return null;const a=String(value).trim().replace(/[°NSEW]/gi,"").split(/[ ,;]+/).map(Number);return a.length>=2&&Number.isFinite(a[0])&&Number.isFinite(a[1])&&Math.abs(a[0])<=90&&Math.abs(a[1])<=180?{lat:a[0],lng:a[1]}:null;};
  const midpointHome=(a,b)=>a&&b?{lat:(a.lat+b.lat)/2,lng:(a.lng+b.lng)/2}:a||b||null;
  const resolveHomePoint=async(name,value)=>{
    const direct=parseHomeCoords(value);if(direct)return direct;if(!name)return null;
    try{const response=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(name)}`,{headers:{Accept:"application/json"}});if(!response.ok)return null;const rows=await response.json();return rows.length?{lat:Number(rows[0].lat),lng:Number(rows[0].lon)}:null;}catch(error){console.warn("Lokacija rute nije pronađena:",name,error);return null;}
  };
  const drawHomeCourse=async r=>{
    const s1=parseHomeCoords(r.startBuoy1Coords),s2=parseHomeCoords(r.startBuoy2Coords),f1=parseHomeCoords(r.finishBuoy1Coords),f2=parseHomeCoords(r.finishBuoy2Coords);
    const start=midpointHome(s1,s2)||await resolveHomePoint(r.startName,r.startCoords),finish=midpointHome(f1,f2)||await resolveHomePoint(r.finishName,r.finishCoords);
    const points=[];if(start)points.push({...start,label:r.startName||"START",type:"start"});
    for(let i=0;i<(r.waypoints||[]).length;i++){const w=r.waypoints[i],point=await resolveHomePoint(w.name,w.coords);if(point)points.push({...point,label:w.name||`BOVA ${i+1}`,type:"buoy"});}
    if(finish)points.push({...finish,label:r.finishName||"CILJ",type:"finish"});
    if(s1&&s2)L.polyline([[s1.lat,s1.lng],[s2.lat,s2.lng]],{color:"#22c55e",weight:5,opacity:.95}).addTo(map).bindTooltip("STARTNA LINIJA");
    if(f1&&f2)L.polyline([[f1.lat,f1.lng],[f2.lat,f2.lng]],{color:"#ef4444",weight:5,opacity:.95}).addTo(map).bindTooltip("CILJNA LINIJA");
    points.forEach(point=>{const color=point.type==="start"?"#22c55e":point.type==="finish"?"#ef4444":"#eab308";L.circleMarker([point.lat,point.lng],{radius:point.type==="buoy"?7:9,color:"#fff",weight:2,fillColor:color,fillOpacity:1}).addTo(map).bindTooltip(point.label,{permanent:true,direction:"top"});});
    homeCourseCoords=points.map(p=>[p.lat,p.lng]);
    if(s1)homeCourseCoords.push([s1.lat,s1.lng]);if(s2)homeCourseCoords.push([s2.lat,s2.lng]);if(f1)homeCourseCoords.push([f1.lat,f1.lng]);if(f2)homeCourseCoords.push([f2.lat,f2.lng]);
    if(points.length>1)L.polyline(points.map(p=>[p.lat,p.lng]),{color:"#c6a878",weight:4,dashArray:"9 7",opacity:.95}).addTo(map).bringToBack();
    if(homeCourseCoords.length){const bounds=L.latLngBounds(homeCourseCoords);if(bounds.isValid())map.fitBounds(bounds,{padding:[35,35],maxZoom:13});}
  };
  const loadHomeTracks=async raceId=>{
    try{
      const saved=await getTrackPoints(raceId);const grouped=new Map();
      for(const point of saved){if(!point||!point.boatId||!Number.isFinite(Number(point.lat))||!Number.isFinite(Number(point.lng)))continue;if(!grouped.has(point.boatId))grouped.set(point.boatId,[]);grouped.get(point.boatId).push([Number(point.lat),Number(point.lng)]);homeTrackLast.set(point.boatId,Number(point.timestamp)||0);}
      for(const [boatId,coords] of grouped){const boat=boats.find(b=>b.id===boatId);const layer=L.polyline(coords,{color:/^#[0-9a-f]{6}$/i.test(boat?.color||"")?boat.color:"#c6a878",weight:3,opacity:.85}).addTo(map);homeTrackLayers.set(boatId,layer);}
    }catch(error){console.warn("Tragovi brodova nisu učitani na početnoj karti:",error);}
  };
  if(activeRace){
    document.getElementById("homeLiveTitle").textContent=activeRace.name;
    document.getElementById("homeLiveSubtitle").textContent=`Aktivna regata · ${activeRace.date}${activeRace.endDate?` – ${activeRace.endDate}`:""}`;
    document.getElementById("homeLiveOpen").href=`gps-karta.html?race=${encodeURIComponent(activeRace.id)}`;
    message.textContent="Čekam GPS lokacije brodova...";
    await drawHomeCourse(activeRace);
    await loadHomeTracks(activeRace.id);
    const allowed=boats.filter(b=>(activeRace.boatIds||[]).includes(b.id)||b.raceId===activeRace.id);
    stopWatching=watchPositions(activeRace.id,positions=>{
      const fresh=positions.filter(p=>p.lat!=null&&p.lng!=null&&Date.now()-(p.timestamp||0)<120000);
      fresh.forEach(p=>{const boat=allowed.find(b=>b.id===p.boatId);if(!boat)return;const title=`${boat.boatName||"Brod"} · ${Number(p.speed||0).toFixed(1)} kn`,previous=previousHomePositions.get(p.boatId),current={lat:Number(p.lat),lng:Number(p.lng)};const heading=p.heading!=null&&Number.isFinite(Number(p.heading))?Number(p.heading):bearingBetween(previous,current);previousHomePositions.set(p.boatId,current);
        let track=homeTrackLayers.get(p.boatId);if(!track){track=L.polyline([[current.lat,current.lng]],{color:/^#[0-9a-f]{6}$/i.test(boat.color||"")?boat.color:"#c6a878",weight:3,opacity:.85}).addTo(map);homeTrackLayers.set(p.boatId,track);}else if(Number(p.timestamp||0)>Number(homeTrackLast.get(p.boatId)||0)){track.addLatLng([current.lat,current.lng]);}homeTrackLast.set(p.boatId,Math.max(Number(p.timestamp||0),Number(homeTrackLast.get(p.boatId)||0)));
        if(markers.has(p.boatId)){markers.get(p.boatId).setLatLng([p.lat,p.lng]).setIcon(boatIcon(boat,heading)).setTooltipContent(title);}
        else markers.set(p.boatId,L.marker([p.lat,p.lng],{icon:boatIcon(boat,heading)}).addTo(map).bindTooltip(title,{permanent:true,direction:"top"}));
      });
      const officialStart=activeRace.startTime&&activeRace.date?new Date(`${activeRace.date}T${activeRace.startTime}:00`).getTime():null;
      const finished=allowed.filter(b=>activeRace.finishCrossings?.[b.id]).sort((a,b)=>Number(activeRace.finishCrossings[a.id])-Number(activeRace.finishCrossings[b.id]));
      const active=allowed.filter(b=>!activeRace.finishCrossings?.[b.id] && fresh.some(p=>p.boatId===b.id));
      const waiting=allowed.filter(b=>!activeRace.finishCrossings?.[b.id] && !fresh.some(p=>p.boatId===b.id));
      const ordered=[...finished,...active,...waiting];
      if(homeRows) homeRows.innerHTML=ordered.length?ordered.map((b,i)=>{const pos=fresh.find(p=>p.boatId===b.id);const fin=Number(activeRace.finishCrossings?.[b.id])||0;const started=!!(officialStart&&Date.now()>=officialStart)||!!activeRace.startCrossings?.[b.id];const status=fin?"CILJ":started?"STARTAO":"NIJE STARTAO";const detail=fin?new Date(fin).toLocaleTimeString("hr-HR"):pos?`${Number(pos.speed||0).toFixed(1)} kn`:"—";return `<div class="leader-row home-leader-row"><span class="leader-rank">${i+1}</span><span class="leader-name">${b.boatName||"Brod"}<small>${status}</small></span><strong>${detail}</strong></div>`;}).join(""):'<p class="muted">Čekam GPS pozicije brodova.</p>';

      markers.forEach((marker,id)=>{if(!fresh.some(p=>p.boatId===id)){map.removeLayer(marker);markers.delete(id);}});
      if(fresh.length){message.textContent=`${fresh.length} brodova trenutno šalje GPS lokaciju.`;if(!map._homeFit){const bounds=L.latLngBounds([...homeCourseCoords,...fresh.map(p=>[Number(p.lat),Number(p.lng)])]);if(bounds.isValid())map.fitBounds(bounds,{padding:[35,35],maxZoom:14});map._homeFit=true;}}
      else message.textContent="Regata je aktivna, ali trenutačno nema aktivnih GPS odašiljača.";
    });
  }else{
    message.textContent="Trenutačno nema aktivne regate. Karta će se prikazati kada bude unesena regata s današnjim datumom.";
    document.getElementById("homeLiveOpen").href="regate.html";
  }
  document.getElementById("homeMapFullscreen")?.addEventListener("click",async()=>{
    const stage=document.getElementById("homeMapStage");
    try{if(!document.fullscreenElement)await stage.requestFullscreen();else await document.exitFullscreen();}catch(e){message.textContent="Prikaz preko cijelog zaslona nije podržan u ovom pregledniku.";}
    setTimeout(()=>map.invalidateSize(),150);
  });
  document.addEventListener("fullscreenchange",()=>setTimeout(()=>map.invalidateSize(),150));
  window.addEventListener("beforeunload",()=>stopWatching?.());
}
const mode=getStorageMode(); if(mode==="local") console.info("Regatta Tracker radi u lokalnom načinu pohrane.");
