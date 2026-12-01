// supabase-js 2.45.4 liegt lokal in lib/ (wird in index.html geladen)
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

// --- Login ---
async function showRightScreen() {
  const { data } = await db.auth.getSession();
  $("login").hidden = !!data.session;
  $("app").hidden = !data.session;
  if (data.session) ladeVorrat();
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-error").textContent = "";
  const { error } = await db.auth.signInWithPassword({
    email: $("email").value,
    password: $("password").value,
  });
  if (error) $("login-error").textContent = "Login hat nicht geklappt: " + error.message;
  showRightScreen();
});

// --- Tabs ---
const titles = { vorrat: "Vorrat", einkauf: "Einkaufsliste", check: "Wochen-Check" };
document.querySelectorAll("nav button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab").forEach((s) => (s.hidden = s.id !== "tab-" + tab));
    $("title").textContent = titles[tab];
  });
});

showRightScreen();

// --- Vorrat ---
const ORTE = ["Kühlschrank", "Tiefkühler", "Schrank"];
const AMPEL_NAECHSTE = { gruen: "gelb", gelb: "rot", rot: "gruen" };
const AMPEL_ICON = { gruen: "🟢", gelb: "🟡", rot: "🔴" };
let sachen = [];

async function ladeVorrat() {
  const { data, error } = await db.from("sachen").select("*").order("name");
  if (error) return alert("Laden hat nicht geklappt: " + error.message);
  sachen = data;
  zeigeVorrat();
}

function zeigeVorrat() {
  const liste = $("vorrat-liste");
  if (!sachen.length) {
    liste.innerHTML = '<p class="empty">Noch nichts im Vorrat.<br>Tipp oben rechts auf ＋</p>';
    return;
  }
  const orte = [...ORTE, ...new Set(sachen.map((s) => s.ort).filter((o) => !ORTE.includes(o)))];
  liste.innerHTML = "";
  for (const ort of orte) {
    const imOrt = sachen.filter((s) => s.ort === ort);
    if (!imOrt.length) continue;
    const h = document.createElement("h2");
    h.textContent = ort;
    liste.append(h);
    for (const s of imOrt) liste.append(zeile(s));
  }
}

function zeile(s) {
  const div = document.createElement("div");
  div.className = "zeile";
  const name = document.createElement("button");
  name.className = "name";
  name.textContent = s.name;
  name.onclick = () => oeffneDialog(s);
  div.append(name);

  if (s.art === "stueck") {
    const menge = document.createElement("span");
    menge.className = "menge" + (s.mindest && s.menge < s.mindest ? " knapp" : "");
    menge.textContent = s.menge;
    div.append(knopf("−", () => aendere(s, { menge: Math.max(0, s.menge - 1) })), menge,
               knopf("+", () => aendere(s, { menge: s.menge + 1 })));
  } else {
    div.append(knopf(AMPEL_ICON[s.ampel], () => aendere(s, { ampel: AMPEL_NAECHSTE[s.ampel] }), "ampel"));
  }
  return div;
}

function knopf(text, onclick, extraKlasse = "") {
  const b = document.createElement("button");
  b.className = "knopf " + extraKlasse;
  b.textContent = text;
  b.onclick = onclick;
  return b;
}

// Sofort anzeigen, dann speichern (fühlt sich schneller an).
async function aendere(s, felder) {
  Object.assign(s, felder);
  zeigeVorrat();
  const { error } = await db.from("sachen").update(felder).eq("id", s.id);
  if (error) { alert("Speichern hat nicht geklappt: " + error.message); ladeVorrat(); }
}

// --- Dialog: Sache anlegen / bearbeiten ---
const form = $("sache-form");
let bearbeitet = null;

function oeffneDialog(s = null) {
  bearbeitet = s;
  form.reset();
  $("dialog-titel").textContent = s ? "Sache bearbeiten" : "Neue Sache";
  $("loeschen").hidden = !s;
  if (s) {
    form.name.value = s.name;
    form.ort.value = s.ort;
    form.art.value = s.art;
    form.mindest.value = s.mindest;
    form.ab_gelb.checked = s.ab_gelb;
  }
  zeigeArtFelder();
  $("sache-dialog").showModal();
}

function zeigeArtFelder() {
  form.querySelector(".nur-stueck").hidden = form.art.value !== "stueck";
  form.querySelector(".nur-ampel").hidden = form.art.value !== "ampel";
}
form.querySelectorAll('input[name="art"]').forEach((r) => (r.onchange = zeigeArtFelder));

form.addEventListener("submit", async () => {
  const felder = {
    name: form.name.value.trim(),
    ort: form.ort.value,
    art: form.art.value,
    mindest: Number(form.mindest.value) || 0,
    ab_gelb: form.ab_gelb.checked,
  };
  const { error } = bearbeitet
    ? await db.from("sachen").update(felder).eq("id", bearbeitet.id)
    : await db.from("sachen").insert(felder);
  if (error) alert("Speichern hat nicht geklappt: " + error.message);
  ladeVorrat();
});

$("abbrechen").onclick = () => $("sache-dialog").close();
$("loeschen").onclick = async () => {
  if (!confirm(`„${bearbeitet.name}“ wirklich löschen?`)) return;
  $("sache-dialog").close();
  await db.from("sachen").delete().eq("id", bearbeitet.id);
  ladeVorrat();
};
$("add").onclick = () => oeffneDialog();
