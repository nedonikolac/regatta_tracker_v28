import {savePosition,saveTrackPoint} from "./data.js";
// Nastavlja dijeljenje tijekom navigacije između stranica iste web-aplikacije.
// Preglednik ne dopušta pouzdano GPS praćenje nakon zatvaranja aplikacije.
if(!location.pathname.endsWith("gps-karta.html")){
 let session=null,watchId=null,lastPosition=0,lastTrack=0;
 try{session=JSON.parse(localStorage.getItem("rt_gps_session")||"null")}catch{}
 const start=()=>{
  if(!session||!navigator.geolocation||!window.isSecureContext||watchId!==null)return;
  watchId=navigator.geolocation.watchPosition(async pos=>{
   const now=Date.now();if(now-lastPosition<2000)return;lastPosition=now;
   const point={raceId:session.raceId,boatId:session.boatId,lat:pos.coords.latitude,lng:pos.coords.longitude,speed:pos.coords.speed?pos.coords.speed*1.94384:0,heading:pos.coords.heading,timestamp:Date.now()};
   try{await savePosition(point);if(now-lastTrack>=5000){lastTrack=now;await saveTrackPoint(point)}}catch(e){console.warn("GPS sinkronizacija nije uspjela",e)}
  },e=>console.warn("GPS praćenje: "+e.message),{enableHighAccuracy:true,maximumAge:3000,timeout:20000});
 };
 const stop=()=>{if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;};
 start();
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){try{session=JSON.parse(localStorage.getItem("rt_gps_session")||"null")}catch{session=null}stop();start();}});
 window.addEventListener("pageshow",start);
 window.addEventListener("pagehide",stop);
}
