import { firebaseConfig, firebaseReady } from "./firebase-config.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, setDoc, getDocs, deleteDoc, onSnapshot, query, where, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const KEY_RACES = "rt_races_v1", KEY_BOATS = "rt_boats_v1", KEY_POS = "rt_positions_v1", KEY_CLASSES = "rt_classes_v1";
const DEFAULT_CLASSES = ["Open", "ORC", "ORC/Open", "Melges 24"];
let db = null, auth = null, authModulePromise = null, authPromise = null, migrationPromise = null;
let cloudFailure = "";
const localPositionWatchers = new Set();
const read = key => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const errorText = error => {
  const code = error?.code ? ` (${error.code})` : "";
  return `${error?.message || String(error)}${code}`;
};
function showCloudError(error) {
  cloudFailure = errorText(error);
  console.error("Regatta Tracker Firebase greška:", error);
  if (typeof document === "undefined") return;
  let box = document.getElementById("firebaseErrorNotice");
  if (!box) {
    box = document.createElement("div");
    box.id = "firebaseErrorNotice";
    box.setAttribute("role", "alert");
    box.style.cssText = "position:sticky;top:0;z-index:99999;background:#7f1d1d;color:white;padding:12px 16px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 2px 8px #0005;";
    document.body.prepend(box);
  }
  box.textContent = `FIREBASE NIJE SPOJEN — podaci se nisu sinkronizirali. ${cloudFailure}`;
}
function readLocalPositions(raceId) { return read(KEY_POS).filter(x => x.raceId === raceId); }
function publishLocalPositions(raceId) {
  const rows = readLocalPositions(raceId);
  for (const watcher of localPositionWatchers) if (watcher.raceId === raceId) watcher.callback(rows);
}
function watchLocalPositions(raceId, callback) {
  const watcher = { raceId, callback };
  localPositionWatchers.add(watcher);
  callback(readLocalPositions(raceId));
  return () => localPositionWatchers.delete(watcher);
}
if (typeof window !== "undefined") window.addEventListener("storage", event => {
  if (event.key === KEY_POS) for (const raceId of new Set([...localPositionWatchers].map(w => w.raceId))) publishLocalPositions(raceId);
});

if (!firebaseReady) throw new Error("Firebase konfiguracija nije aktivirana u js/firebase-config.js.");
try {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  db = getFirestore(app);
} catch (error) {
  showCloudError(error);
  throw error;
}

export const isCloud = () => !!db;
export const getStorageMode = () => db ? "cloud" : "local";
export const getStorageMessage = () => cloudFailure;

export const ensureSignedIn = async () => {
  if (!db) throw new Error(cloudFailure || "Firebase/Firestore nije inicijaliziran.");
  if (!authModulePromise) {
    authModulePromise = import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js").then(module => {
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      auth = module.getAuth(app);
      return module;
    }).catch(error => { authModulePromise = null; showCloudError(error); throw error; });
  }
  const authModule = await authModulePromise;
  if (auth?.currentUser) return auth.currentUser;
  if (!authPromise) {
    authPromise = authModule.signInAnonymously(auth).then(result => result.user).catch(error => {
      authPromise = null;
      showCloudError(error);
      throw error;
    });
  }
  return authPromise;
};

// First-use migration: copy records previously saved only in this browser to Firestore.
// Existing cloud documents are never overwritten by this migration.
async function migrateLocalData() {
  if (migrationPromise) return migrationPromise;
  migrationPromise = (async () => {
    const jobs = [
      ["races", KEY_RACES], ["boats", KEY_BOATS], ["positions", KEY_POS]
    ];
    for (const [collectionName, key] of jobs) {
      const localRows = read(key).filter(row => row && (row.id || (collectionName === "positions" && row.raceId && row.boatId)));
      if (!localRows.length) continue;
      const cloudSnap = await getDocs(collection(db, collectionName));
      const existing = new Set(cloudSnap.docs.map(item => item.id));
      for (const row of localRows) {
        const documentId = String(row.id || `${row.raceId}_${row.boatId}`);
        if (!existing.has(documentId)) await setDoc(doc(db, collectionName, documentId), row);
      }
    }
    const localClasses = read(KEY_CLASSES).map(name => String(name || "").trim()).filter(Boolean);
    if (localClasses.length) {
      const cloudSnap = await getDocs(collection(db, "boatClasses"));
      const existing = new Set(cloudSnap.docs.map(item => item.id));
      for (const name of localClasses) {
        const id = name.toLocaleLowerCase("hr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `class-${Date.now()}`;
        if (!existing.has(id)) await setDoc(doc(db, "boatClasses", id), { name, createdAt: Date.now() });
      }
    }
  })().catch(error => { migrationPromise = null; showCloudError(error); throw error; });
  return migrationPromise;
}
async function ready() {
  await ensureSignedIn();
  await migrateLocalData();
}
async function cloudRead(operation) {
  try { await ready(); return await operation(); }
  catch (error) { showCloudError(error); throw error; }
}
async function cloudWrite(operation) {
  try { await ready(); const result = await operation(); cloudFailure = ""; return result; }
  catch (error) { showCloudError(error); throw error; }
}

export const getBoatClasses = async () => {
  const saved = await cloudRead(async () => (await getDocs(collection(db, "boatClasses"))).docs.map(d => d.data().name).filter(Boolean));
  return [...new Set([...DEFAULT_CLASSES, ...saved].map(x => String(x).trim()).filter(Boolean))].sort((a,b) => {
    const priority = ["Open", "ORC", "ORC/Open", "Melges 24"], ai = priority.indexOf(a), bi = priority.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.localeCompare(b, "hr");
  });
};
export const saveBoatClass = async name => {
  const clean = String(name || "").trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Upiši naziv klase.");
  const current = await getBoatClasses();
  const duplicate = current.find(x => x.toLocaleLowerCase("hr") === clean.toLocaleLowerCase("hr"));
  if (duplicate) return { name: duplicate, exists: true };
  const id = clean.toLocaleLowerCase("hr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `class-${Date.now()}`;
  await cloudWrite(() => setDoc(doc(db, "boatClasses", id), { name: clean, createdAt: Date.now() }));
  return { name: clean, exists: false };
};
export const getRaces = async () => cloudRead(async () => (await getDocs(collection(db, "races"))).docs.map(d => ({ id: d.id, ...d.data() })));
export const getBoats = async () => cloudRead(async () => (await getDocs(collection(db, "boats"))).docs.map(d => ({ id: d.id, ...d.data() })));
export const saveRace = async race => { await cloudWrite(() => setDoc(doc(db, "races", String(race.id)), race)); return race; };
export const saveBoat = async boat => { await cloudWrite(() => setDoc(doc(db, "boats", String(boat.id)), boat)); return boat; };
// Brisanje regate uklanja i njezine GPS zapise kako ne bi ostali siročići u bazi.
export const removeRace = async id => cloudWrite(async () => {
  const raceId = String(id);
  const [positions, tracks] = await Promise.all([
    getDocs(query(collection(db, "positions"), where("raceId", "==", raceId))),
    getDocs(query(collection(db, "trackPoints"), where("raceId", "==", raceId)))
  ]);
  const refs = [doc(db, "races", raceId), ...positions.docs.map(x => x.ref), ...tracks.docs.map(x => x.ref)];
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    refs.slice(i, i + 450).forEach(ref => batch.delete(ref));
    await batch.commit();
  }
  return true;
});
// Brisanje broda uklanja i njegove reference iz regata i spremljene rezultate.
export const removeBoat = async id => cloudWrite(async () => {
  const boatId = String(id);
  const races = await getDocs(collection(db, "races"));
  const affected = races.docs.filter(item => {
    const data = item.data();
    return (data.boatIds || []).includes(boatId) || Object.prototype.hasOwnProperty.call(data.finishTimes || {}, boatId);
  });
  for (let i = 0; i < affected.length; i += 450) {
    const batch = writeBatch(db);
    affected.slice(i, i + 450).forEach(item => {
      const data = item.data();
      const boatIds = (data.boatIds || []).filter(x => x !== boatId);
      const finishTimes = { ...(data.finishTimes || {}) };
      delete finishTimes[boatId];
      batch.set(item.ref, { ...data, boatIds, finishTimes });
    });
    await batch.commit();
  }
  const [positions, tracks] = await Promise.all([
    getDocs(query(collection(db, "positions"), where("boatId", "==", boatId))),
    getDocs(query(collection(db, "trackPoints"), where("boatId", "==", boatId)))
  ]);
  const refs = [doc(db, "boats", boatId), ...positions.docs.map(x => x.ref), ...tracks.docs.map(x => x.ref)];
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    refs.slice(i, i + 450).forEach(ref => batch.delete(ref));
    await batch.commit();
  }
  return true;
});
export const savePosition = async position => cloudWrite(() => setDoc(
  doc(db, "positions", `${position.raceId}_${position.boatId}`),
  { ...position, updatedAt: serverTimestamp() }
));
export const saveTrackPoint = async point => cloudWrite(() => setDoc(
  doc(db, "trackPoints", `${point.raceId}_${point.boatId}_${point.timestamp}`), point
));
export const getTrackPoints = async (raceId, boatId = "") => cloudRead(async () => {
  const q = query(collection(db, "trackPoints"), where("raceId", "==", raceId));
  const rows = (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
  return rows.filter(x => !boatId || x.boatId === boatId).sort((a,b) => a.timestamp-b.timestamp);
});
export const getPositions = async raceId => cloudRead(async () => {
  const q = query(collection(db, "positions"), where("raceId", "==", raceId));
  return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
});
export const watchPositions = (raceId, callback) => {
  let active = true, unsubscribe = null;
  ready().then(() => {
    if (!active) return;
    const q = query(collection(db, "positions"), where("raceId", "==", raceId));
    unsubscribe = onSnapshot(q, snap => {
      if (active) callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, error => { showCloudError(error); });
  }).catch(error => { if (active) showCloudError(error); });
  return () => { active = false; if (unsubscribe) unsubscribe(); };
};
