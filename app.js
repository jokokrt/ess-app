// supabase-js 2.45.4 liegt lokal in lib/ (wird in index.html geladen)
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

// --- Login ---
async function showRightScreen() {
  const { data } = await db.auth.getSession();
  $("login").hidden = !!data.session;
  $("app").hidden = !data.session;
  if (data.session) { ladeVorrat(); ladeExtras(); }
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
    $("add").hidden = $("scan").hidden = tab !== "vorrat";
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
  zeigeEinkauf();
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
  zeigeEinkauf();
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
  if (bearbeitet) {
    const { error } = await db.from("sachen").update(felder).eq("id", bearbeitet.id);
    if (error) alert("Speichern hat nicht geklappt: " + error.message);
  } else {
    const { data, error } = await db.from("sachen").insert(felder).select().single();
    if (error) alert("Speichern hat nicht geklappt: " + error.message);
    else if (offenerScan) await verknuepfe(data);
  }
  ladeVorrat();
  if (offenerScan) { offenerScan = null; starteScanner(); }
});

$("abbrechen").onclick = () => {
  $("sache-dialog").close();
  if (offenerScan) { offenerScan = null; starteScanner(); }
};
$("loeschen").onclick = async () => {
  if (!confirm(`„${bearbeitet.name}“ wirklich löschen?`)) return;
  $("sache-dialog").close();
  await db.from("sachen").delete().eq("id", bearbeitet.id);
  ladeVorrat();
};
$("add").onclick = () => oeffneDialog();

// --- Einkaufsliste ---
// Automatisch: alles unter Mindestbestand bzw. Ampel rot (oder gelb, wenn so eingestellt).
// Dazu Sachen, die man von Hand dazuschreibt (Tabelle einkauf_extra).
let extras = [];

function fehlt(s) {
  if (s.art === "stueck") return s.mindest > 0 && s.menge < s.mindest;
  return s.ampel === "rot" || (s.ab_gelb && s.ampel === "gelb");
}

async function ladeExtras() {
  const { data, error } = await db.from("einkauf_extra").select("*").order("created_at");
  if (error) return alert("Einkaufsliste laden hat nicht geklappt: " + error.message);
  extras = data;
  zeigeEinkauf();
}

function zeigeEinkauf() {
  const liste = $("einkauf-liste");
  const auto = sachen.filter(fehlt);
  liste.innerHTML = "";
  if (!auto.length && !extras.length) {
    liste.innerHTML = '<p class="empty">Alles da. Nichts zu kaufen 🎉</p>';
    return;
  }
  for (const s of auto) {
    const info = s.art === "stueck" ? `${s.mindest - s.menge} Stück` : AMPEL_ICON[s.ampel];
    // Abhaken = gekauft: Stück auf Mindestbestand auffüllen, Ampel auf grün.
    liste.append(einkaufZeile(s.name, info, () =>
      aendere(s, s.art === "stueck" ? { menge: s.mindest } : { ampel: "gruen" })));
  }
  for (const e of extras) {
    liste.append(einkaufZeile(e.text, "", async () => {
      extras = extras.filter((x) => x !== e);
      zeigeEinkauf();
      await db.from("einkauf_extra").delete().eq("id", e.id);
    }));
  }
}

function einkaufZeile(text, info, abhaken) {
  const div = document.createElement("div");
  div.className = "zeile einkauf";
  const kreis = knopf("", abhaken, "abhaken");
  kreis.setAttribute("aria-label", "Gekauft");
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = text;
  const extra = document.createElement("span");
  extra.className = "info";
  extra.textContent = info;
  div.append(kreis, name, extra);
  return div;
}

$("extra-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("extra-text").value.trim();
  if (!text) return;
  $("extra-text").value = "";
  const { error } = await db.from("einkauf_extra").insert({ text });
  if (error) alert("Speichern hat nicht geklappt: " + error.message);
  ladeExtras();
});

// --- Scannen (zum Einräumen) ---
// Bekannter Barcode: Sache +1 (Ampel: auf grün). Unbekannt: Name aus Open Food Facts holen
// und einmal fragen, zu welcher Sache er gehört. Der Scanner bleibt offen, bis man "Fertig" tippt.
ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (pfad, prefix) => (pfad.endsWith(".wasm") ? new URL("lib/zxing_reader.wasm", location.href).href : prefix + pfad) },
});

let stream = null;
let offenerScan = null; // { code, produktname } während der Zuordnung
let letzterCode = "", zuletztGesehen = 0;
const canvas = document.createElement("canvas");

async function starteScanner() {
  $("scanner").hidden = false;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
  } catch (e) {
    $("scanner").hidden = true;
    return alert("Kamera geht nicht: " + e.message);
  }
  $("scan-video").srcObject = stream;
  await $("scan-video").play();
  scanSchleife();
}

function stoppeScanner() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $("scanner").hidden = true;
}

async function scanSchleife() {
  const video = $("scan-video");
  while (stream) {
    if (video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0);
      const bild = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const [treffer] = await ZXingWASM.readBarcodes(bild, {
        formats: ["EAN-13", "EAN-8", "UPC-A", "UPC-E"], tryHarder: true, maxNumberOfSymbols: 1,
      });
      // Solange derselbe Barcode im Bild bleibt, zählt er nur einmal.
      // Erst wenn er 1,5 Sekunden weg war, zählt er wieder (z. B. die zweite gleiche Pizza).
      if (treffer?.isValid) {
        const neu = treffer.text !== letzterCode || Date.now() - zuletztGesehen > 1500;
        letzterCode = treffer.text;
        zuletztGesehen = Date.now();
        if (neu) await gescannt(treffer.text);
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function gescannt(code) {
  const { data: bc } = await db.from("barcodes").select("sache_id").eq("code", code).maybeSingle();
  const sache = bc && sachen.find((s) => s.id === bc.sache_id);
  if (sache) return einraeumen(sache);

  // Unbekannt: Scanner pausieren, Namen nachschlagen, zuordnen lassen.
  stoppeScanner();
  const produktname = await produktName(code);
  offenerScan = { code, produktname };
  $("zuordnen-produkt").textContent = produktname || `Unbekannt (Barcode ${code})`;
  const auswahl = $("zuordnen-sache");
  auswahl.innerHTML = '<option value="neu">➕ Neue Sache anlegen</option>';
  for (const s of sachen) auswahl.add(new Option(s.name, s.id));
  $("zuordnen-dialog").showModal();
}

async function produktName(code) {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands`);
    const { product } = await r.json();
    if (!product?.product_name) return "";
    const marke = product.brands?.split(",")[0].trim();
    return marke && !product.product_name.includes(marke) ? `${product.product_name} (${marke})` : product.product_name;
  } catch {
    return ""; // offline oder nicht gefunden: dann tippt man den Namen selbst
  }
}

async function verknuepfe(sache) {
  const { error } = await db.from("barcodes").insert({ code: offenerScan.code, sache_id: sache.id, produktname: offenerScan.produktname || null });
  if (error) return alert("Barcode speichern hat nicht geklappt: " + error.message);
  await einraeumen(sache);
  zuletztGesehen = Date.now(); // Produkt liegt evtl. noch vor der Kamera: nicht gleich nochmal zählen

}

async function einraeumen(sache) {
  await aendere(sache, sache.art === "stueck" ? { menge: sache.menge + 1 } : { ampel: "gruen" });
  zeigeToast(sache.art === "stueck" ? `${sache.name}: jetzt ${sache.menge}` : `${sache.name}: 🟢`);
}

function zeigeToast(text) {
  const t = $("scan-toast");
  t.textContent = "✓ " + text;
  t.hidden = false;
  clearTimeout(zeigeToast.timer);
  zeigeToast.timer = setTimeout(() => (t.hidden = true), 2000);
}

$("zuordnen-form").addEventListener("submit", async () => {
  const wahl = $("zuordnen-sache").value;
  if (wahl === "neu") {
    oeffneDialog();
    form.name.value = offenerScan.produktname;
    return;
  }
  await verknuepfe(sachen.find((s) => s.id === Number(wahl)));
  offenerScan = null;
  starteScanner();
});
$("zuordnen-abbrechen").onclick = () => {
  $("zuordnen-dialog").close();
  offenerScan = null;
  starteScanner();
};
$("scan").onclick = starteScanner;
$("scan-zu").onclick = stoppeScanner;
