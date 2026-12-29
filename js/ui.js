export function statusForRace(r){
 const today=new Date().toISOString().slice(0,10);
 if(r.endDate && r.endDate<today || (!r.endDate && r.date<today)) return ["Završena","finished"];
 if(r.date===today) return ["Aktivna","active"];
 return ["Najavljena",""];
}
export function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
export function raceCard(r,count=0){
 const [label,cls]=statusForRace(r);
 return `<article class="race-card"><div class="race-card-top"><span class="tag">${esc(r.className||"Regata")}</span><span class="tag ${cls}">${label}</span></div><h3>${esc(r.name)}</h3><div class="race-meta">▦ ${esc(r.date||"Datum nije unesen")} ${r.startTime?"· "+esc(r.startTime):""}<br>⚓ ${esc(r.club||"Organizator nije naveden")}<br>♧ ${count} prijavljenih brodova</div><div class="race-route"><span class="route-dot"></span>${esc(r.startName||"Start")}<span class="route-line"></span><span class="route-dot"></span>${esc(r.finishName||"Cilj")}</div><div class="race-card-actions"><a class="card-link" href="gps-karta.html?race=${encodeURIComponent(r.id)}">Otvori GPS praćenje →</a><a class="btn btn-small btn-outline-dark" href="nova-regata.html?id=${encodeURIComponent(r.id)}">Uredi regatu</a></div></article>`;
}
export function showNotice(el,msg,isError=false){el.textContent=msg;el.classList.remove("hidden");if(isError){el.style.background="#fff0ef";el.style.color="#a33";}else{el.style.background="#e8f5ee";el.style.color="#176b47";}}