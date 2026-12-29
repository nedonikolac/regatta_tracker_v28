import { getRaces, getBoats, removeRace, removeBoat } from "./data.js";
import { esc } from "./ui.js";

const menuToggle = document.getElementById("menuToggle");
menuToggle?.addEventListener("click", () => {
  const nav = document.getElementById("mainNav");
  nav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(nav.classList.contains("open")));
});
document.getElementById("year").textContent = new Date().getFullYear();

const status = document.getElementById("adminActionMessage");
function message(text, error = false) {
  if (!status) return;
  status.textContent = text;
  status.classList.remove("hidden");
  status.style.background = error ? "#fff0ef" : "#e8f5ee";
  status.style.color = error ? "#a33" : "#176b47";
}

async function render() {
  const [races, boats] = await Promise.all([getRaces(), getBoats()]);
  document.getElementById("adminRaces").innerHTML = races.map(r => `
    <tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.date || "—")}</td><td>${esc(r.club || "—")}</td>
    <td>${boats.filter(b => (r.boatIds || []).includes(b.id) || b.raceId === r.id).length}</td>
    <td><a class="btn btn-small btn-outline-dark" href="nova-regata.html?id=${encodeURIComponent(r.id)}">Uredi</a>
    <button class="table-action" type="button" data-race="${esc(r.id)}">Obriši</button></td></tr>`).join("");
  document.getElementById("adminBoats").innerHTML = boats.map(b => {
    const linked = races.filter(x => (x.boatIds || []).includes(b.id) || x.id === b.raceId).map(x => x.name).join(", ");
    return `<tr><td><strong>${esc(b.boatName || "Brod")}</strong></td><td>${esc([b.skipperFirst, b.skipperLast].filter(Boolean).join(" "))}</td>
    <td>${esc(linked || "—")}</td><td>${esc(b.email || b.phone || "—")}</td>
    <td><a class="btn btn-small btn-outline-dark" href="prijava-broda.html?id=${encodeURIComponent(b.id)}">Uredi</a>
    <button class="table-action" type="button" data-boat="${esc(b.id)}">Obriši</button></td></tr>`;
  }).join("");
  document.getElementById("adminEmpty").classList.toggle("hidden", races.length + boats.length > 0);

  document.querySelectorAll("[data-race]").forEach(button => button.addEventListener("click", async () => {
    if (!confirm("Obrisati ovu regatu? Izbrisat će se i njezini GPS zapisi i Replay snimka.")) return;
    button.disabled = true;
    try {
      await removeRace(button.dataset.race);
      message("Regata i njezini GPS zapisi uspješno su obrisani.");
      await render();
    } catch (error) {
      console.error(error);
      message(`Brisanje regate nije uspjelo: ${error.message || error}. Provjeri Firebase prijavu i Firestore pravila.`, true);
      button.disabled = false;
    }
  }));
  document.querySelectorAll("[data-boat]").forEach(button => button.addEventListener("click", async () => {
    if (!confirm("Obrisati ovaj brod? Uklonit će se i njegove GPS snimke te rezultati iz regata.")) return;
    button.disabled = true;
    try {
      await removeBoat(button.dataset.boat);
      message("Brod i povezani GPS zapisi uspješno su obrisani.");
      await render();
    } catch (error) {
      console.error(error);
      message(`Brisanje broda nije uspjelo: ${error.message || error}. Provjeri Firebase prijavu i Firestore pravila.`, true);
      button.disabled = false;
    }
  }));
}

render().catch(error => {
  console.error(error);
  message(`Podaci se ne mogu učitati: ${error.message || error}`, true);
});
