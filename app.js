// supabase-js 2.45.4 liegt lokal in lib/ (wird in index.html geladen)
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

// --- Login ---
async function showRightScreen() {
  const { data } = await db.auth.getSession();
  $("login").hidden = !!data.session;
  $("app").hidden = !data.session;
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
