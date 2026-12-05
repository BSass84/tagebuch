/* App-Sperre: 4-stellige PIN beim Start (Feigenschutz, keine echte Sicherheit).
   Setzen/ändern in den Einstellungen. Nach 3 Fehlversuchen erscheint
   die hinterlegte Erinnerungshilfe. Die PIN liegt nur als Hash vor. */

const PIN_SALT = "tagebuch-pin-";

function pinHash(pinn) {
  let h = 5381;
  const text = PIN_SALT + pinn;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) + h) + text.charCodeAt(i);
  }
  return String(h);
}

function pinOverlayBauen() {
  const hintergrund = document.createElement("div");
  hintergrund.id = "pinSperre";
    hintergrund.style.cssText = "position:fixed;left:0;right:0;top:0;bottom:0;background:#f5f5f7;z-index:9999;display:flex;align-items:flex-end;justify-content:center;padding-bottom:15vh;";
  hintergrund.innerHTML =
    '<div style="text-align:center;max-width:320px;padding:24px;">' +
    '<h1>🔒 Mein Tagebuch</h1>' +
    '<p style="margin:8px 0;">PIN eingeben</p>' +
    '<input id="pinEingabe" inputmode="numeric" maxlength="4" autocomplete="off" ' +
    'style="font-size:28px;letter-spacing:12px;text-align:center;width:160px;padding:8px;border:1px solid #ccc;border-radius:10px;">' +
    '<div><button type="button" id="pinOk" class="speichern" style="width:auto;padding:10px 20px;margin-top:12px;">Öffnen</button></div>' +
    '<p class="hinweis" id="pinMeldung" style="margin-top:12px;"></p>' +
    '<p class="hinweis" id="pinHinweis" style="margin-top:8px;display:none;"></p>' +
    '</div>';
  document.body.appendChild(hintergrund);
  return hintergrund;
}

async function pinPruefen() {
  if (sessionStorage.getItem("pinAuf") === "1") return;
  const aktiv = (await holeEinstellung("pinAktiv")) === true;
  if (!aktiv) return;
  const hintergrund = pinOverlayBauen();
  const feld = document.getElementById("pinEingabe");
  const meldung = document.getElementById("pinMeldung");
  const hinweis = document.getElementById("pinHinweis");
  const ok = document.getElementById("pinOk");
  feld.focus();
  let versuche = 0;

  async function oeffnen() {
    const eingabe = feld.value.trim();
    const gespeichert = await holeEinstellung("pinHash");
    if (eingabe.length === 4 && pinHash(eingabe) === gespeichert) {
      sessionStorage.setItem("pinAuf", "1");
      hintergrund.remove();
      return;
    }
    versuche++;
    meldung.textContent = "Falsche PIN (Versuch " + versuche + " von 3).";
    feld.value = "";
    feld.focus();
    if (versuche >= 3) {
      const hilfe = (await holeEinstellung("pinHinweis")) || "";
      hinweis.textContent = hilfe ? "Erinnerungshilfe: " + hilfe : "Keine Erinnerungshilfe hinterlegt.";
      hinweis.style.display = "block";
    }
  }

  ok.addEventListener("click", oeffnen);
  feld.addEventListener("keydown", (e) => { if (e.key === "Enter") oeffnen(); });
}

pinPruefen();