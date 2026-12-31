/* Gemeinsame Basis für alle Modul-Seiten:
   Kopfzeile mit Zurück-Button und Helfer für Datum/Uhrzeit */

// Baut die Kopfzeile mit Zurück-Link und Titel.
// Wird von jeder Modul-Seite aufgerufen: baueKopf("Tagebuch", "📖")
function baueKopf(titel, icon) {
  const kopf = document.createElement("header");
  kopf.className = "kopf";
  kopf.innerHTML =
    '<a class="zurueck" href="../index.html">⌂</a>' +
    "<h1>" + (icon ? icon + " " : "") + titel + "</h1>";
  document.body.prepend(kopf);
}

// Aktuellen Zeitpunkt als ISO-Text speichern, z. B. "2026-10-26T21:45:00.000Z"
function jetztIso() {
  return new Date().toISOString();
}

// ISO-Zeit lesbar machen, z. B. "Mo., 26. Okt. 2026, 21:45"
function lesebaresDatum(iso) {
  const d = new Date(iso);
  return d.toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Heutiges Datum für Datums-Eingabefelder, z. B. "2026-10-26"
function heutigesDatumFeld() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const t = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + t;
}
// --- Wachhalten: Display bleibt an, solange der Cursor in einem Textfeld steht (Diktat) ---
var wakeLock = null;

function istTextfeld(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT' && ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'image'].indexOf(el.type) === -1) return true;
  return false;
}

async function wachhaltenAn() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', function() { wakeLock = null; });
    }
  } catch (e) { /* nicht unterstützt oder fehlgeschlagen: still ignorieren */ }
}

function wachhaltenAus() {
  if (wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
}

document.addEventListener('focusin', function(e) {
  if (istTextfeld(e.target)) wachhaltenAn();
});

document.addEventListener('focusout', function(e) {
  if (istTextfeld(e.target)) wachhaltenAus();
});

document.addEventListener('visibilitychange', function() {
  if (document.visibilityState === 'visible' && istTextfeld(document.activeElement)) {
    wachhaltenAn();
  } else {
    wachhaltenAus();
  }
});
// --- Abschluss-Button: einheitlicher "Speichern"-Knopf auf jedem Modul ---
document.addEventListener("DOMContentLoaded", function() {
  const form = document.querySelector("form");
  if (!form) return;
  let knopf = document.getElementById("neu");
  if (!knopf && typeof sichere === "function") {
    knopf = document.createElement("button");
    knopf.type = "button";
    knopf.className = "speichern";
    knopf.id = "neu";
    knopf.dataset.zentral = "ja";
    knopf.addEventListener("click", async function() {
      if (typeof sichere === "function") await sichere();
    });
    form.appendChild(knopf);
  }
  if (knopf) knopf.textContent = "Speichern";
});
// --- Auto-Speichern beim Verlassen: Modul wechseln, App schließen oder in den
//     Hintergrund - der aktuelle Stand wird sofort mit Zeitstempel gesichert. ---
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && typeof sichere === "function") {
    try { sichere(); } catch (e) {}
  }
});
window.addEventListener("pagehide", () => {
  if (typeof sichere === "function") {
    try { sichere(); } catch (e) {}
  }
});

// --- Fußzeile: „‹ Startseite ⌂" links, „↑ nach oben" rechts, immer sichtbar.
//     Wird auf allen Seiten mit Kopfzeile automatisch gebaut (nicht Startseite). ---
function baueFuss() {
  const kopf = document.querySelector(".kopf");
  const zurueck = document.querySelector(".kopf .zurueck");
  if (!kopf || !zurueck) return;

  // Zurück-Link aus der Kopfzeile in die Fußzeile verlagern
  const fuss = document.createElement("div");
  fuss.className = "fuss";
  fuss.style.cssText =
    "position:fixed;left:0;right:0;bottom:0;z-index:100;" +
    "background:var(--hintergrund);border-top:1px solid var(--rand);" +
    "display:flex;justify-content:space-between;align-items:center;" +
    "padding:10px 16px calc(10px + env(safe-area-inset-bottom));";
  zurueck.style.margin = "0";
  fuss.appendChild(zurueck);

  const hoch = document.createElement("a");
  hoch.href = "#";
  hoch.setAttribute("aria-label", "Nach oben");
  hoch.textContent = "↑";
  hoch.style.cssText =
    "text-decoration:none;color:var(--akzent);font-weight:600;" +
    "font-size:20px;line-height:1;padding:6px 10px;";
  hoch.addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  fuss.appendChild(hoch);
  document.body.appendChild(fuss);

  // Platz für die Fußzeile, damit kein Inhalt dahinter verschwindet
  document.body.style.paddingBottom = "calc(72px + env(safe-area-inset-bottom))";
  kopf.style.paddingBottom = "14px";
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", baueFuss);
} else {
  baueFuss();
}