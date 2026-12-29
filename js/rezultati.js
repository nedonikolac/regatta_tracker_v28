import {getRaces,getBoats,watchPositions,saveRace} from "./data.js";
import {esc} from "./ui.js";
document.getElementById("menuToggle")?.addEventListener("click",()=>document.getElementById("mainNav").classList.toggle("open"));
document.getElementById("year").textContent=new Date().getFullYear();
const [races,boats]=await Promise.all([getRaces(),getBoats()]);
const select=document.getElementById("resultRace"), rows=document.getElementById("resultsRows");
let stopWatching=null, currentRace=null, latest=[], finishTimes={};
const saveButton=document.getElementById("saveFinishTimes");
function readVisibleFinishInputs(){document.querySelectorAll(".finish-time").forEach(el=>{finishTimes[el.dataset.boat]=el.value;});}
function formatDuration(seconds){if(!Number.isFinite(seconds)||seconds<0)return "—";const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.floor(seconds%60);return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;}
function officialStartTimestamp(race){if(!race?.date||!race?.startTime)return null;const value=new Date(`${race.date}T${race.startTime}:00`).getTime();return Number.isFinite(value)?value:null;}
function hasRating(boat,scoring){if(scoring==="tot")return boat.orcToT!=null&&String(boat.orcToT).trim()!==""&&Number.isFinite(Number(boat.orcToT))&&Number(boat.orcToT)>0;if(scoring==="tod")return boat.orcToD!=null&&String(boat.orcToD).trim()!==""&&Number.isFinite(Number(boat.orcToD))&&Number(boat.orcToD)>0;if(scoring==="custom")return boat.handicapFactor!=null&&String(boat.handicapFactor).trim()!==""&&Number.isFinite(Number(boat.handicapFactor))&&Number(boat.handicapFactor)>0;return false;}
select.innerHTML='<option value="">Odaberi regatu...</option>'+races.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("");
function coords(value){if(!value)return null;const a=String(value).trim().replace(/[°NSEW]/gi,"").split(/[,\s;]+/).map(Number);return a.length>=2&&Number.isFinite(a[0])&&Number.isFinite(a[1])&&Math.abs(a[0])<=90&&Math.abs(a[1])<=180?{lat:a[0],lng:a[1]}:null;}
function distance(a,b){const rad=x=>x*Math.PI/180,R=6371000,d1=rad(b.lat-a.lat),d2=rad(b.lng-a.lng),q=Math.sin(d1/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(d2/2)**2;return 2*R*Math.atan2(Math.sqrt(q),Math.sqrt(1-q));}
function render(){
 const race=currentRace;if(!race)return;
 // GPS snapshoti i periodično osvježavanje ponovno crtaju tablicu. Sačuvaj
 // vrijednosti, fokus i kursor kako ručni unos ne bi prekidao tipkanje.
 readVisibleFinishInputs();
 const active=document.activeElement;
 const activeBoat=active?.classList?.contains("finish-time")?active.dataset.boat:null;
 const selection=activeBoat&&typeof active.selectionStart==="number"?{start:active.selectionStart,end:active.selectionEnd}:null;
 const eligible=boats.filter(b=>(race.boatIds||[]).includes(b.id)||b.raceId===race.id);
 const fresh=latest.filter(p=>p&&p.lat!=null&&p.lng!=null&&Date.now()-(p.timestamp||0)<120000);
 const finish=coords(race.finishCoords);
 const entries=eligible.map(b=>({b,p:fresh.find(p=>p.boatId===b.id)||null})).filter(x=>x.p||(race.finishTimes?.[x.b.id])||(race.manualFinishTimes?.[x.b.id])||(race.scoringMethod&&race.scoringMethod!=="time"));
 const scoring=race.scoringMethod||"time";
 const officialStart=officialStartTimestamp(race);
 const elapsedSeconds=t=>{if(!t||!/^\d{2,}:[0-5]\d:[0-5]\d$/.test(String(t).trim()))return null;const [h,m,s]=String(t).trim().split(":").map(Number);return h*3600+m*60+s;};
 const calc=(b,t)=>{const sec=elapsedSeconds(t);if(sec===null||!hasRating(b,scoring))return null;if(scoring==="tot")return sec*Number(b.orcToT);if(scoring==="tod")return sec-Number(b.orcToD)*Number(race.courseDistanceNm||0);if(scoring==="custom")return sec*Number(b.handicapFactor);return sec;};
 const hasHandicap=scoring!=="time";
 const startLabel=race.startTime?`${race.startTime}${race.date?` · ${race.date}`:""}`:"—";
 const hasAnyFinish=eligible.some(b=>Boolean(finishTimes[b.id]??race.manualFinishTimes?.[b.id]??race.finishTimes?.[b.id]));
 let scored=entries.map(({b,p})=>{const finishAt=Number(race.finishCrossings?.[b.id])||null;const automatic=finishAt&&officialStart?formatDuration(Math.max(0,(finishAt-officialStart)/1000)):"";const elapsed=finishTimes[b.id]??race.manualFinishTimes?.[b.id]??(automatic||race.finishTimes?.[b.id]||"");return {b,p,elapsed,corrected:calc(b,elapsed),rated:hasRating(b,scoring)};});
 if(hasHandicap)scored.sort((a,b)=>{if(a.rated!==b.rated)return a.rated?-1:1;return (a.corrected??Infinity)-(b.corrected??Infinity);});
 else if(scored.some(x=>x.elapsed))scored.sort((a,b)=>{const aa=elapsedSeconds(a.elapsed),bb=elapsedSeconds(b.elapsed);return (aa??Infinity)-(bb??Infinity);});
 else if(finish)scored.sort((a,b)=>distance(a.p||finish,finish)-distance(b.p||finish,finish));
 else scored.sort((a,b)=>(b.p.speed||0)-(a.p.speed||0));
 document.getElementById("raceHeading").textContent=race.name;
 document.getElementById("activeCount").textContent=fresh.length;
 document.getElementById("fleetCount").textContent=eligible.length;
 document.getElementById("finishStatus").textContent=finish?"Postavljen":"Nedostaje";
 document.getElementById("finishHint").textContent=hasHandicap?"Poredak po korigiranom vremenu":finish?"Poredak prema udaljenosti":"Unesi koordinate cilja";
 document.getElementById("rankingMode").textContent=hasHandicap?"KORIGIRANO VRIJEME · PREMJER":finish?"GPS PROCJENA DO CILJA":"BRZINA · BEZ PLASMANA";
 document.getElementById("resultMessage").textContent=hasHandicap?`Službeni start regate: ${startLabel}. Korigirani poredak računa se samo za brodove s upisanim ${scoring==="tot"?"ToT/TCC":scoring==="tod"?"ToD": "ručnim faktorom"}. Unesi trajanje od službenog starta do cilja (HH:MM:SS) ako nema automatskog vremena.`:finish?"Brodovi su poredani prema udaljenosti od unesene ciljne koordinate.":"Ciljna koordinata nije unesena. Prikaz je sortiran po brzini i nije plasman.";
 rows.innerHTML=scored.length?scored.map(({b,p,elapsed,corrected,rated},i)=>`<tr><td><strong>${hasHandicap?(!rated||corrected===null?"—":scored.slice(0,i+1).filter(x=>x.rated&&x.corrected!==null).length):hasAnyFinish?(elapsed?i+1:"—"):finish&&p?i+1:"—"}</strong></td><td><strong>${esc(b.boatName||"Nepoznat brod")}</strong><br><span class="muted">${esc(b.boatClass||"")}</span></td><td>${esc(b.sailNumber||"—")}</td><td>${esc([b.skipperFirst,b.skipperLast].filter(Boolean).join(" ")||"—")}</td><td>${esc(startLabel)}</td><td>${b.length?`${Number(b.length).toFixed(2)} m / ${(Number(b.length)*3.28084).toFixed(1)} ft`:"—"}</td><td>${p?Number(p.speed||0).toFixed(1):"—"} kn</td><td>${hasHandicap?`<input class="finish-time" data-boat="${esc(b.id)}" value="${esc(elapsed)}" placeholder="HH:MM:SS" style="width:105px">`:esc(elapsed||"—")}</td><td>${race.finishCrossings?.[b.id]?new Date(race.finishCrossings[b.id]).toLocaleString("hr-HR"):"—"}</td><td>${corrected===null?"—":formatDuration(corrected)}</td><td>${finish&&p?`${(distance(p,finish)/1852).toFixed(2)} NM`:race.finishCrossings?.[b.id]?"CILJ":"—"}</td><td>${p?new Date(p.timestamp).toLocaleTimeString("hr-HR"):"—"}</td></tr>`).join(""):'<tr><td colspan="12">Trenutno nema aktivnih GPS lokacija za ovu regatu.</td></tr>';
 document.getElementById("lastUpdate").textContent=`Zadnja provjera: ${new Date().toLocaleTimeString("hr-HR")}`;
 if(activeBoat){const restored=rows.querySelector(`.finish-time[data-boat="${CSS.escape(activeBoat)}"]`);if(restored){restored.focus({preventScroll:true});if(selection){try{restored.setSelectionRange(selection.start,selection.end);}catch{}}}}
}
// Ažuriraj lokalnu kopiju na svaki znak. Renderiranje iz GPS-a koristi ovu
// kopiju pa ne može vratiti staru vrijednost iz Firestorea.
rows.addEventListener("input",event=>{const el=event.target.closest(".finish-time");if(el)finishTimes[el.dataset.boat]=el.value;});
saveButton?.addEventListener("click",async()=>{
 if(!currentRace)return;
 readVisibleFinishInputs();
 const eligible=boats.filter(b=>(currentRace.boatIds||[]).includes(b.id)||b.raceId===currentRace.id);
 const invalid=eligible.filter(b=>{const value=String(finishTimes[b.id]??currentRace.finishTimes?.[b.id]??"").trim();return value!==""&&!/^\d{2,}:[0-5]\d:[0-5]\d$/.test(value);});
 if(invalid.length){document.getElementById("resultMessage").textContent=`Neispravan format vremena za: ${invalid.map(b=>b.boatName||"Brod").join(", ")}. Koristi HH:MM:SS (minute i sekunde 00–59).`;const first=rows.querySelector(`.finish-time[data-boat="${CSS.escape(invalid[0].id)}"]`);first?.focus();return;}
 const previous=saveButton.textContent;saveButton.disabled=true;saveButton.textContent="Spremam…";
 currentRace.manualFinishTimes={...(currentRace.manualFinishTimes||{}),...finishTimes};currentRace.finishTimes={...(currentRace.finishTimes||{}),...finishTimes};
 try{await saveRace(currentRace);document.getElementById("resultMessage").textContent="Vremena su spremljena i poredak je preračunat.";render();}
 catch(e){document.getElementById("resultMessage").textContent="Greška spremanja vremena: "+e.message;}
 finally{saveButton.disabled=false;saveButton.textContent=previous;}
});
function selectRace(id){if(stopWatching){stopWatching();stopWatching=null;}currentRace=races.find(r=>r.id===id)||null;latest=[];finishTimes={};if(!currentRace){rows.innerHTML='<tr><td colspan="8">Odaberi regatu.</td></tr>';document.getElementById("raceHeading").textContent="Odaberi regatu";return;}stopWatching=watchPositions(id,positions=>{latest=positions;render();});render();}
select.addEventListener("change",()=>selectRace(select.value));
document.getElementById("refreshResults").addEventListener("click",render);
const initial=new URLSearchParams(location.search).get("race");if(initial&&races.some(r=>r.id===initial)){select.value=initial;selectRace(initial);}
setInterval(async()=>{if(currentRace){try{const updated=await getRaces();const freshRace=updated.find(x=>x.id===currentRace.id);if(freshRace)currentRace=freshRace;}catch(e){console.warn("Osvježavanje rezultata nije uspjelo",e);}render();}},10000);
