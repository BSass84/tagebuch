# Tagebuch-App – Architektur-Übersicht (zur Abnahme)

**Plattform:** Progressive Web App (PWA), entwickelt nur auf dem iPhone mit a-Shell/vim, kostenlos über GitHub Pages betrieben.
**Datenschutz:** Alle Daten bleiben standardmäßig auf dem Gerät (IndexedDB). Die Sync-Schnittstelle ist reserviert, aber in Phase 1–2 nicht aktiv.

---

## 1. Grundprinzip

- **Modulares System:** Eine Hauptseite (`index.html`) + genau **eine HTML-Datei pro Funktion** in `modules/`.
- **Selbststeuerung:** Die Hauptseite kann als Web-App keine Ordner durchsuchen. Deshalb liest sie die zentrale Datei `modules.json` und **erzeugt daraus automatisch die Buttons**. Damit genau deinem Konzept: Funktion hinzufügen → Datei + Eintrag in `modules.json` → Button erscheint. Entfernen → Eintrag löschen → Button verschwindet. Ändern → nur die eine Modul-Datei bearbeiten.
- **Lokal-first:** Alle Einträge, Bilder und Dateien liegen in der IndexedDB auf dem iPhone. Kein Server, kein Zwang zur Cloud, offline nutzbar (Service Worker).
- **Erweiterbar:** Der gesamte Datenzugriff läuft über eine einzige Speicherschicht (`js/db.js`). Dadurch kann später ein verschlüsselter Sync (z. B. privates GitHub-Repo) eingehängt werden, **ohne** dass Module oder Hauptseite umgebaut werden müssen.

---

## 2. Dateistruktur

```text
tagebuch/
├── index.html              Hauptseite: lädt modules.json, rendert Funktions-Buttons
├── modules.json            Das Funktionsinventar – Herzstück der Selbststeuerung
├── manifest.webmanifest    PWA-Manifest: Name + Icon → eigenständige App auf dem Home-Bildschirm
├── sw.js                   Service Worker: stellt alle Dateien offline bereit
├── style.css               Zentrales Design (dunkel/hell, große Touch-Flächen)
├── icons/
│   ├── icon-192.png        App-Icon (Home-Bildschirm)
│   └── icon-512.png
├── js/
│   ├── common.js           Gemeinsame Basis für alle Seiten: Titelzeile, Zurück-Button, Navigation
│   ├── db.js               Speicherschicht: IndexedDB (Einträge, Medien, Einstellungen)
│   └── sync.js             (reserviert) Sync-Schnittstelle – erst in Phase 4 aktiv
└── modules/
    ├── tagebuch.html       Haupttagebuch: längere Einträge mit Datum + Anhängen (Bilder/Dateien)
    ├── kurznotiz.html      Ein Feld, ein Tipp, fertig
    ├── verwalten.html      „Module verwalten“: ein-/ausblenden, umbenennen, Reihenfolge
    ├── stuhlgang.html      Bristol-Formskala + Uhrzeit
    └── essen.html          Mahlzeit + Uhrzeit (was gegessen wurde)
```

> Das Blutdruck-Modul ist **erstmal gestrichen** und liegt nur als Idee in der Schublade. Dank der modularen Architektur reicht später eine neue Datei + ein Eintrag in `modules.json` – nichts anderes muss angefasst werden.

---

## 3. Schema: modules.json

```json
{
  "modules": [
    {
      "id": "tagebuch",
      "titel": "Tagebuch",
      "icon": "📖",
      "datei": "modules/tagebuch.html",
      "beschreibung": "Längere Einträge mit Datum"
    },
    {
      "id": "kurznotiz",
      "titel": "Kurznotiz",
      "icon": "⚡",
      "datei": "modules/kurznotiz.html",
      "beschreibung": "Schnelle Notiz mit einem Feld"
    }
  ]
}
```

**Regeln:**
- **Hinzufügen:** Neue Datei in `modules/` + neuer Eintrag → Button erscheint automatisch beim nächsten Start.
- **Entfernen:** Eintrag aus `modules.json` löschen → Button verschwindet (Datei kann bleiben).
- **Ändern:** Nur die betreffende HTML-Datei in a-Shell/vim bearbeiten – keine andere Stelle berührt das Modul.

**Automatisiert seit Nov 2026:** `modules.json` wird nicht mehr von Hand gepflegt. Das Publishing-Skript (`publish.py`, siehe Abschnitt 6) erzeugt die Datei aus dem Ordner `modules/` (alle HTML-Dateien dort = Module) mit Ja/Nein-Bestätigung. Ein neues Modul braucht nur eine HTML-Datei im Ordner – Titel und Icon werden beim nächsten Publish erfragt und eingetragen.

**In-App-Verwaltung (`modules/verwalten.html`):** Der „Module verwalten"-Screen zeigt alle Einträge aus `modules.json`. Er steuert pro Modul:
- **ein-/ausblenden** (aktiv-Status),
- **Reihenfolge** auf der Hauptseite,
- **lokaler Anzeigename** (überschreibt den Titel aus `modules.json`).

Diese Einstellungen werden in der `meta`-Tabelle gespeichert und überlagern `modules.json` – die Hauptseite berücksichtigt sie beim Button-Aufbau. Das *Erstellen* neuer Funktionen bleibt ein Entwicklungsschritt (Datei + `modules.json`-Eintrag), weil eine Web-App ihre eigenen Dateien nicht erzeugen kann.

---

## 4. Datenmodell (IndexedDB, Datenbank „tagebuch")

| Speicher | Inhalt | Felder |
|---|---|---|
| `eintraege` | Alle Text-Einträge | `typ` („tagebuch", „kurznotiz", „blutdruck", …), `datum`, `payload` (typspezifisch), `erstelltAm` |
| `medien` | Bilder & Dateien | `id`, `eintragId` (verweist auf den zugehörigen Eintrag), `name`, `mimeType`, `blob` (Binärdaten) |
| `meta` | Einstellungen | `schluessel`, `wert` |

- Das Feld `typ` erlaubt **eine gemeinsame Datenbasis für alle Module** – jedes Modul liest/schreibt nur seine eigenen Typen.
- Bilder werden als Binärdaten (Blob) gespeichert; das Speicherbudget von ~500 MB reicht für sehr viele Fotos.
- Spätere Suche/Filter über alles läuft über `datum` und `typ`.

---

## 5. Ablauf beim Start (Datenfluss)

1. `index.html` öffnet `modules.json`.
2. Für jeden Eintrag erzeugt die Hauptseite einen Button (Icon + Titel).
3. Tipp auf Button → Modul-HTML lädt, bindet `common.js` + `db.js` ein.
4. Speichern → Eintrag/Bild wird in `eintraege` bzw. `medien` geschrieben.
5. `sw.js` hält alle Dateien im Cache → die App läuft komplett offline.

---

## 6. Entwicklungs- und Testablauf (nur iPhone)

1. **Bearbeiten in Runestone** (kostenloser Texteditor): Öffnen → Auf meinem iPhone → a-Shell → Documents → tagebuch. Runestone speichert **direkt am Original** im a-Shell-Ordner – es gibt nur eine einzige Arbeitskopie. vim in a-Shell bleibt als Notfall-Editor erhalten.
2. **Veröffentlichen mit einem Befehl:** In a-Shell `python3 publish.py` – das Publishing-Skript übernimmt die komplette Routine:
   - **Module-Scan:** `modules.json` wird automatisch aus dem Ordner `modules/` erzeugt (alle HTML-Dateien dort = Module). Neue Dateien → kurze Titel-/Icon-Abfrage; fehlende Dateien → Lösch-Kennzeichnung. Der Gesamtplan (bleibt / wird angelegt / wird gelöscht) wird angezeigt und muss mit Ja bestätigt werden (Nein = Abbruch ohne Änderung und ohne Push).
   - **sw.js-DATEIEN-Liste automatisch:** Das Skript erzeugt die `DATEIEN`-Liste in `sw.js` bei jedem Publish automatisch aus dem Projekt: die vier Stammdateien (`index.html`, `modules.json`, `style.css`, `manifest.webmanifest`) plus alle `.js` in `js/`, alle `.html` in `modules/`, alle `.png` in `icons/`. Hinzugekommene (+) und entfernte (−) Einträge werden angezeigt und automatisch übernommen – manuelle Listenpflege entfällt vollständig. (Hintergrund, 8. Nov. 2026: eine verwaiste `verwalten.html`-Zeile ließ Updates still scheitern, weil die Service-Worker-Installation abbricht, sobald eine gelistete Datei fehlt.)
   - **Version MAJOR.MINOR (vollautomatisch, beschlossen 8. Nov. 2026):** `sw.js` trägt künftig `tagebuch-vMAJOR.MINOR` (z. B. `tagebuch-v10.0`). Das Skript entscheidet selbst: **neues Modul entdeckt → große Versionsstufe** (MAJOR+1, MINOR auf 0, z. B. 9.4 → 10.0, Vermerk „große Erweiterung"); **sonst → kleine Stufe** (MINOR+1, z. B. 9.4 → 9.5). Die MAJOR-Ziffer markiert Erweiterungen (Kapitel der App-Geschichte: 9.x = Export-Ära, 10.x = Such-Ära), die MINOR-Ziffer zählt Veröffentlichungen innerhalb der Ära. Alte Ganzahl-Versionen (z. B. `tagebuch-v9`) werden automatisch übernommen – erster neuer Stand: 9.1 bzw. 10.0.
   - **Versionsbeschreibung:** klare Abfrage „Tippe die Versionsbeschreibung für Version N" – die Eingabe wird zur Commit-Nachricht („Version N: …").
   - **Push:** `lg2 add .` → `lg2 commit` → `lg2 push -u origin`, mit Ergebnis-Ausgabe (erfolgreich bzw. Abbruch mit klarer Fehlermeldung; niemals halbfertige Zustände). Hinweis: lg2 meldet nach jedem **erfolgreichen** Push eine harmlose Tracking-Meldung („No branch for destination …") und beendet sich mit Fehlercode – `publish.py` erkennt den Erfolg deshalb am Ausgabetext „pushed".
   - **Trockenlauf:** `python3 publish.py test` simuliert alles, ohne zu schreiben oder zu pushen.
3. Auf dem iPhone: installierte App schließen und neu öffnen → aktuelle Version.
4. Wartung = derselbe Kreislauf: in Runestone ändern, `python3 publish.py`, beim nächsten Start automatisch aktuell. Änderungen, die außerhalb (z. B. GitHub-App) entstehen, vorher mit `lg2 pull origin` in a-Shell abholen.

> **Zweitgerät iPad (seit 19. Nov. 2026):** Dasselbe Setup läuft auch auf dem iPad (a-Shell + Runestone + GitHub + Vibe) – dort wird nur **Code gearbeitet, keine Tagebuch-Einträge**. Einrichtung: a-Shell → `lg2 clone` der Repo-URL (einmalig Git-Name + Personal Access Token hinterlegen), Ordner in Runestone öffnen, `python3 publish.py` funktioniert dort genauso. **Regel: GitHub ist die Drehscheibe** – wer auf dem anderen Gerät weiterarbeitet, holt vorher mit `lg2 pull` ab; nie gleichzeitig auf zwei Geräten ungespeicherte Änderungen haben. Tagebuch-Daten bleiben pro Gerät in der lokalen IndexedDB: das iPad hätte eine leere Datenbank und wird absichtlich nicht zum Eintragen benutzt.

---

## 7. Ausbaustufen

| Phase | Inhalt | Status |
|---|---|---|
| **1** | Grundgerüst: `index.html`, `modules.json`, `db.js`, Module *tagebuch* (mit Anhang-Funktion) + *kurznotiz* + *verwalten* | als Nächstes |
| **2** | Tracking-Module: *stuhlgang*, *essen* | danach |
| **3** | Backup-Export: **Monatsweise Markdown-Dateien** (beschlossenes Design siehe 11.7) | **nächstes Vorhaben** |
| **4** | Sync iPhone ↔ iPad: verschlüsselt über ein privates GitHub-Repo (`sync.js`) | zurückgestellt – Schnittstelle ist reserviert |
| **5** | Einstellungs-Menü + „Ablauf"-Button (siehe Abschnitt 10) | Nachrüstung, Details gemeinsam ausarbeiten |
| **6** | Komfort & Schutz: globale Suche, Kopieren/KI-Austausch pro Eintrag, Tag-Vergabe (Idee), PIN-Schutz (siehe Abschnitt 11) | Nachrüstung, nach stabilisierter Testphase |

Zurückgestellt: **Blutdruck-Modul** (erstmal gar nicht – Nachrüstung jederzeit über Datei + `modules.json`-Eintrag möglich).

**Hinweis zum Wunsch „iPhone-Ordner mit iCloud-Ordner synchronisieren":** iOS sperrt Web-Apps von der iCloud aus – ein direkter Schreibzugriff in einen iCloud-Ordner ist für eine PWA nicht möglich. Der kostenlose Ersatz: manueller Export (Phase 3) und später der verschlüsselte Sync (Phase 4).

---

## 8. Getroffene Entscheidungen (abgenommen)

1. **Modul-Verwaltung:** Eigener „Module verwalten"-Screen in der App (ein-/ausblenden, umbenennen, Reihenfolge – gespeichert in der `meta`-Tabelle).
2. **Blutdruck:** Erstmal gar nicht. Nachrüstung später ohne Umbau möglich.
3. **Medien:** Bilder und Dateien hängen **direkt innerhalb eines Eintrags** (keine separate Galerie-Ansicht).
4. **Design:** Automatisch – folgt der System-Einstellung (`prefers-color-scheme`), hell im Tagesmodus, dunkel im Nachtmodus.

---

## 9. Ergänzte Anforderungen (nachträglich aufgenommen)

**Sofort wirksam (ab Phase 1):**

1. **Zeitstempel mit Datum UND Uhrzeit:** Jeder Eintrag – Tagebuch wie Kurznotiz – speichert automatisch Datum und Uhrzeit. **Kein Titel-Feld** in Kurznotizen und Tagebucheinträgen.
2. **Livespeicherung ohne Speicher-Button:** Jede Eingabe wird sofort automatisch gesichert (bei jeder Textänderung, kurze Verzögerung ~0,5 s). Ein Abbruch, ein Anruf, ein leerer Akku oder ein App-Wechsel verliert **niemals** Inhalt; beim Wiederöffnen ist der letzte Stand wiederhergestellt. Hintergrund: Einträge entstehen oft spätabends bei niedrigem Akkustand.

**Nachrüstung nach Stabilisierung (bewusst zurückgestellt, aber eingeplant):**

3. **Eintragsansicht mit Kopier-Button:** Zentrale Liste zum Durchlesen der Einträge; je Eintrag ein „Kopieren"-Button, um den Text zum Analysieren und Besprechen an eine KI zu übergeben.
4. **Export im Markdown-Format:** Etabliertes, portables Format; Bilder und Dokumente werden so eingebettet, dass ein Viewer sie anzeigt. Erst wenn alle Funktionen fertig und stabil getestet sind, wird hierauf umgeschaltet – der Nutzer nutzt bis dahin sein bisheriges System parallel.

---

## 10. Einstellungs-Menü und „Ablauf"-Funktion (für Phase 5 vorgemerkt)

**Einstellungs-Menü** (neues Modul `einstellungen.html`):
1. **Design-Umschaltung:** hell / dunkel / an die System-Einstellung gekoppelt (statt nur automatisch).
2. **Export-Verhalten:** wann ein Export passiert – beim Schließen der Web-App, zeitgesteuert oder alle X Tage. Die sinnvollste Variante klären wir gemeinsam aus, sobald der Export (Phase 3) existiert.
3. **Exportschutz:** Jeder Export schreibt **niemals über eine bestehende Datei** hinweg, sondern legt ein datiertes Backup an – nichts kann aus Versehen überschrieben werden.
4. **Modul-Sortierung:** Reihenfolge der Module festlegen – sie bestimmt zugleich die Button-Reihenfolge auf der Startseite (die bisherige Sortier-Logik in `verwalten` geht hierin auf).

> **Update 2. Nov. 2026:** Das Einstellungs-Modul ist als `modules/einstellungen.html` realisiert und nimmt gemäß 11.7 (v2) auch die komplette „Module verwalten"-Funktionalität auf – es gibt künftig genau eine Einstellungsseite.

**Selbststeuernd bleibt erhalten:** Neue oder entfernte Module erscheinen oder verschwinden automatisch im Einstellungs-Menü und auf der Startseite – ebenso wie in `modules.json`.

**„Ablauf"-Button** (Arbeitstitel, besserer Name gesucht):
- Ein Button ganz oben auf der Startseite, der die **unter den Einstellungen ausgewählten Module automatisch nacheinander öffnet** (z. B. als „Abendroutine": Kurznotiz → Tagebuch → …).
- Sinn: nicht jedes Modul einzeln anklicken und abschließen müssen, sondern ein Ablauf durchlaufen.
- Die Module-Auswahl und Reihenfolge für den Ablauf werden in den Einstellungen gepflegt und in `meta` gespeichert.

---

## 11. Gesammelte Verbesserungsideen (Backlog nach der stabilen Testphase)

### 11.1 Kopfzeilen-Fix (kleiner Layout-Fix, direkt nach Abschluss der Testrunde)
Im Vollbild der installierten App läuft der Titel „Mein Tagebuch" unter die Dynamic Island bzw. die Statusuhr. Grund: `viewport-fit=cover` nutzt den ganzen Bildschirm, aber der sichere Bereich oben ist im CSS noch nicht reserviert. Behebung: in `style.css` oben einen sicheren Abstand ergänzen (`body { padding-top: env(safe-area-inset-top); }` bzw. passend zur `.kopf`-Klasse).

### 11.2 Anzeigemodul (Zeitleiste) mit globalem Suchfeld auf der Startseite
**Erweitert am 22. Nov. 2026 (User-Wünsche zur Zeitleiste):**
- **Datums-Sprung als Kalender:** oben in der Zeitleiste ein Kalender, mit dem man direkt zu einem Datum springen kann (kein langes Scrollen).
- **Modul-Filter:** Module ein-/ausschalten, deren Einträge angezeigt werden (z. B. nur das Tagesgeschehen lesen).
- **Textsuche:** Freitext-Suche in allen eingetragenen Texten (z. B. „Geburtstag" für ein bestimmtes Ereignis) – textbasiert, durchsucht genau, was eingetragen wurde.
- Alle drei Funktionen wirken auf derselben chronologischen Kartenliste (Modul-Icon, Datum/Uhrzeit, Text) und gehören in eine Baustelle.

**Kernidee (User-Wunsch vom 22. Nov. 2026):** Ein **Anzeigemodul** – eine chronologische Ansicht, in der **alle Einträge aller Module untereinander nach zeitlichem Ablauf** erscheinen (Karten mit Modul-Icon, Datum/Uhrzeit und Text). Die **globale Suche gehört direkt hinein** als Filter über diese Zeitleiste – beides teilt dieselbe Datenquelle und Darstellung, daher sinnvoll als eine Baustelle umzusetzen.

Ursprünglicher Plan: Suchfeld auf der Hauptseite, das alle Einträge aller Module nach Stichworten durchsucht; Ergebnisliste mit Modul-Icon, Datum/Uhrzeit und Textvorschau; Antippen → Eintrag anzeigen. Umsetzung über eine neue Funktion in der zentralen Speicherschicht (`db.js`: `sucheEintraege(begriff)` plus eine chronologische Sammelabfrage) – dadurch funktioniert Zeitleiste und Suche automatisch auch für alle künftigen Module.

### 11.3 Kopieren & Einfügen externer Inhalte pro Eintrag
- **Kopieren-Button unter jedem Eintrag in jedem Modul:** legt Datum/Uhrzeit + Text in die Zwischenablage – als Vorbereitung zum Einfügen in eine KI-App.
- **Einfügen-Button unter jedem Eintrag:** fügt den Inhalt der Zwischenablage als eigenen Abschnitt zum Eintrag hinzu. Gespeichert als `payload.einfuegungen` (Text + Einfügezeitpunkt + Formatkennung).
- **Neutraler Marker statt „KI":** Eingefügtes stammt nicht nur von KIs, sondern auch aus Artikeln, Nachrichten usw. Deshalb bewusst: **kein 🤖-Icon, keine „KI"-Kennzeichnung**. Stattdessen trägt jeder eingefügte Block automatisch die kleine Überschrift **„Von außen eingefügt · <Datum, Uhrzeit>"** – neutral, beschreibt nur die Handlung, keine Herkunftsannahme. (Alternativ diskutiert: „Exzerpt" – der fachliche Begriff für aus einer Außenquelle übernommene Textstellen.)
- **Optik:** Eingefügte Blöcke erscheinen eingerückt und optisch abgesetzt (Rahmen/Hintergrund), damit eigene Gedanken und Außen-Texte klar unterscheidbar bleiben.
- **Formatierung erhalten – ja, weitgehend:** Beim Einfügen liest die App die Zwischenablage über die Clipboard-API auch als **HTML** aus (iOS/WebKit unterstützt das nach einmaliger Freigabe). Damit bleiben Struktur und Auszeichnungen erhalten: Überschriften, Fett/Kursiv, Listen, Code-Blöcke, Absätze, Links. Nicht übernommen wird das Aussehen der Quell-App (Farben/Schriftart) – der Block erhält stattdessen das eigene, einheitliche Tagebuch-Design. Speicheroption: bereinigtes HTML oder konvertiertes **Markdown** (synergetisch mit dem MD-Export, 11.5). Fallback, wenn kein HTML in der Zwischenablage liegt: Klartext mit erhaltenen Zeilenumbrüchen.
- **Kopier-Verhalten:** Der Kopieren-Button kopiert den kompletten Eintrag **inklusive** der eingefügten Blöcke, damit eine KI den vollen Kontext erhält.

### 11.4 Tag-Vergabe (Erweiterungsidee, noch zu konkretisieren)
Automatische oder manuelle Tags pro Eintrag (Themen, Stimmung, Symbole). Variante A: Regel-Tool in den Einstellungen (Schlüsselwortliste → Tag, wird beim Speichern automatisch vergeben). Variante B: manuelle Tag-Vergabe am Eintrag. Nutzen: Filtern und Verbinden mit der globalen Suche (11.2). Details klären wir gemeinsam aus, sobald die Basis stabil läuft.

### 11.5 Export-Format: Empfehlung Markdown (.md)Abwägung der Kandidaten:
- **Markdown (.md) – empfohlen:** für Menschen gut lesbar (Überschriften, Listen, eingebettete Bilder in Viewern wie Obsidian/Typora/GitHub), für Maschinen ideal (strukturierter Klartext, von KIs perfekt auswertbar), schlank, zukunftssicher, aus einer Web-App leicht erzeugbar.
- **PDF:** gut lesbar, aber maschinell schwer auswertbar (festes Layout). Als optionaler menschlicher Leseausdruck jederzeit über die Druckfunktion des Browsers möglich – ohne eigenes Format.
- **Word (.docx):** lesbar, aber schwer, proprietär, für Web-Apps ohne Zusatzbibliotheken unpraktisch.

**Vorentscheidung:** Markdown als Exportformat (bestätigt Punkt 9.4); PDF, falls gewünscht, über den Browser-Druckweg.

### 11.6 App-Schutz: Passwort und/oder Face ID
Wunsch: Öffnen der App nur für den Besitzer; kein Zugriff durch Dritte.

Technische Einordnung (ehrlich):
- Eine Web-App kann Face ID **nicht direkt** aufrufen. Über den **WebAuthn**-Standard (Passkeys) lässt sich auf dem iPhone beim App-Start aber ein Face-ID-Prompt auslösen.
- Stufenplan:
  1. **Schnellschutz (früh möglich):** PIN-/Passwort-Abfrage beim Start (in `meta` hinterlegt). Schützt vor neugierigen Mitmenschen – echter Verwahrschutz ist das nicht, solange die Daten unverschlüsselt in der IndexedDB liegen.
  2. **Echter Schutz (an Phase 4 gekoppelt):** Alle Einträge mit WebCrypto verschlüsseln, Schlüssel aus dem Passwort ableiten, Entsperren per Passwort oder Face ID (WebAuthn). Erst dann sind die Daten kryptographisch geschützt.

**Empfehlung:** Stufe 1 zeitnah als Komfortschutz; Stufe 2 gemeinsam mit dem verschlüsselten Sync (Phase 4) angehen.

### 11.7 Export-Design (beschlossen am 1. Nov. 2026)
- **Dateistruktur:** Eine Markdown-Datei **pro Monat**, alle Module zusammen, chronologisch; Name `tagebuch-JJJJ-MM.md` (z. B. `tagebuch-2026-11.md`). Einträge mit **Modulname** + Datum + Uhrzeit – bessere Zuordnung, z. B. um eine KI gezielt mit dem Kindersdienst-Eintrag zu füttern.
- **Medien:** Bilder/Dateien als separate Dateien mit Monatspräfix (z. B. `2026-11-bild-03.png`), im Markdown relativ verlinkt – lesbar in Viewern, auswertbar für KIs.
- **Auslösung:** Die App bereitet bei **jedem App-Start** automatisch den Export neuer/geänderter Monate vor und zeigt ein schmales Banner „Backup bereit – tippen zum Sichern". Ein Tap öffnet das iOS-Teilen-Menü → „In Dateien sichern" → Zielordner (z. B. iCloud Drive) frei wählbar. Hinweis: iOS verlangt für das Teilen-Menß einen Nutzertipp; ein stiller Schreibzugriff in iCloud-Ordner ist Web-Apps technisch verwehrt. Banner abschaltbar.
- **Zusätzlich:** „Jetzt exportieren"-Button im Einstellungs-Modul.
- **Überschreiben ist sicher:** Der Monats-Export ist immer vollständig (alle Einträge des Monats). Wird beim Sichern eine ältere Datei gleichen Namens ersetzt, geht nichts verloren – der neue Stand enthält alles.
- **Technik:** Export-Logik in `js/export.js` (Web Share API Level 2 für Dateien); UI im neuen Modul `einstellungen.html`, das zugleich das geplante Einstellungs-Menü (Abschnitt 10) aufnimmt; Intervall-Auswahl entfällt (Export-Vorbereitung bei jedem Start), letzter Export-Zeitpunkt in `meta`.
- **Backup-Historie (Generations-Rotation):** Die App speichert intern die **letzten drei** erzeugten Exporte komplett (inkl. Erstellungsdatum) in einer neuen IndexedDB-Tabelle `exporte`. Beim vierten Export wird der älteste automatisch gelöscht. Das Einstellungs-Modul zeigt die Historie mit Datum; jede Generation kann per „Erneut sichern" erneut über das Teilen-Menü ausgegeben werden. Schutz vor fehlerhaften/überschriebenen Exporten. Grenze: Die App kann Dateien in iCloud/iDateien nicht umbenennen oder löschen (iOS-Beschränkung) – die Historie lebt im App-Speicher und ersetzt nicht den iCloud-Export selbst.

- **Export-Design v2 (Überarbeitung am 2. Nov. 2026):**
  - **Auto-Snapshot:** Die App erstellt **einmal pro Tag beim ersten App-Start automatisch und unsichtbar** einen Export-Snapshot als Generation in der Historie (Rotation bleibt drei). Damit existieren immer: aktueller Stand + die letzten zwei Backups, ohne einen einzigen Nutzertipp. Umsetzung: Start-Logik in `index.html`, Meta-Schlüssel `letzterAutoExport` (Tagesdatum). **Zusätzlich beschlossen (2. Nov. 2026):** ein sanfter **Wochen-Banner, immer montags** (einmal pro Montag, im Einstellungs-Modul abschaltbar; Meta-Schlüssel `letzterBannerTag`), der zum Sichern anregt.
  - **Startseiten-Button „⤓ Sichern":** Ein Tap auf der Hauptseite öffnet das Teilen-Menü (Monatsdateien) → „In Dateien sichern" → iCloud-Ordner. Der einzige manuelle Schritt, den iOS erlaubt; die Sicherung außerhalb des Geräts bleibt bewusst manuell (Empfehlung: mindestens wöchentlich, später optional sanfte monatliche Erinnerung).
  - **iOS-Grenze (dokumentiert):** Eine Web-App kann keine Dateien still in Ordner schreiben (a-Shell-Ordner, iCloud) – weder direkt noch per Shortcut; das File-System-Zugriffs-API existiert auf iOS nicht. Dateien entstehen außerhalb der App ausschließlich über das Teilen-Menü. Die Shortcuts-Idee (MD-Dateien zwischen Ordnern kopieren) funktioniert daher erst **nach** dem manuellen Sichern, als Automatisierung innerhalb iClouds – als Nachrüstung möglich, vorerst zurückgestellt.
  - **Entkopplung von Suche und Export:** Die geplante globale Suche (11.2) liest direkt aus der IndexedDB (immer aktuell), nicht aus den MD-Dateien. Die Monats-MD-Dateien bleiben externer Sicherungs-/Übergabe-Bauplan (für Viewer, KI).
  - **Zentrale Einstellungsseite:** Die bisherige „Module verwalten"-Funktion (ein-/ausblenden, umbenennen, sortieren) wandert als Abschnitt **„Moduleinstellungen"** in das Einstellungs-Modul – einheitliche Namenssprache: immer „Einstellungen", nie „Verwaltung"; der `modules.json`-Eintrag `verwalten` wird entfernt. Damit gibt es genau eine Einstellungsseite.

### 11.8 Schönheitskorrekturen (Backlog, niedrige Priorität – nach den Funktionsrunden)
- **Startseite – Kopf-Button (umgesetzt 13. Nov. 2026):** Der Button saß bisher rechts **neben** dem ersten Modul-Button (Float-Fehler). Jetzt: sauber in der Kopfzeile rechts neben dem Titel (Flex), Modul-Buttons darunter über die gesamte Breite. **Er heißt „⤓ Exportieren"** (User-Entscheid): Er macht einen Backup-Export, kein Speichern – bewusst anders benannt als der Modul-„Speichern"-Knopf, damit die beiden nicht verwechselt werden. Nach User-Feedback etwas größer (Schrift + Padding), da zu klein geraten.
- **iOS-Dubletten beim Sichern:** Wird derselbe Monat erneut gesichert, legt iOS automatisch Kopien mit Suffix „ 2" an. Diese Dubletten sind gefahrlos löschbar; alternativ beim Sichern „Ersetzen" wählen (sicher, da der Monats-Export immer vollständig ist).
- **Versionsanzeige in Einstellungen:** Zeigt die installierte Version (aus `sw.js`, z. B. „tagebuch-v8") – erlaubt Sekunden-Diagnose, ob das iPhone auf dem aktuellen Stand ist. Sinnvoll kombinierbar mit einem „Update erzwingen"-Knopf (Cache leeren + frisch laden, ohne Datenverlust; niemals App-Icon löschen – iOS entfernt dabei den App-Speicher samt allen Einträgen).
- **Sperrbildschirm beim Diktieren verhindern (8. Nov. 2026 – VOR den drei Modulen umgesetzt):** Bei langen Diktaten in Freitext-Feldern ging der Sperrbildschirm nach ~1 Minute an und schnitt die Eingabe ab. Lösung: **Wake Lock, zentral in `js/common.js`** – sobald der Fokus in einem Textfeld steht (focusin), wird das Display wachgehalten (`navigator.wakeLock`, iOS-Safari ab 16.4); beim Verlassen (focusout) wieder freigegeben, bei App-Rückkehr mit offenem Feld neu angefordert (visibilitychange). Gilt damit **automatisch für alle Module**, auch die drei neuen und künftige – pro Modul ist nichts anzupassen.
- **Zeitstempel-Format in Einstellungen auswählbar (Merker, 8. Nov. 2026):** Standard = in allen Modulen dasselbe Zeitstempel-Format **Datum + Uhrzeit** (auch im Export). Denkbar: Format später in den Einstellungen wählbar machen (z. B. nur Datum). Bis dahin überall Datum + Uhrzeit.

### 11.9 Tagebuch-Module & Durchlauf (Beschluss vom 8. Nov. 2026)
Nach dem Vorbild des Kurzbefehls „Tagebucheintrag" (Apple Kurzbefehle-App, vollständig analysiert). Umsetzung in drei Teilen:

**Teil A – Drei neue Mini-Module** (gleiche Bauweise wie Kurznotiz: Livespeicherung, Datum+Uhrzeit automatisch):
- **Absprachen** (📝): ein Freitextfeld – tägliche Absprachen mit Jessica.
- **Gassigänge** (🐕): Ankreuzliste morgens / mittags / nachmittags / abends + Freitext-Feld „Auffälligkeiten bei Whiskey". **Haken = nur die Gassigänge, die man selbst gemacht hat** (Gänge durch andere werden nicht angehakt, ggf. im Auffälligkeiten-Text erwähnen). **Ausgabeformat** (Export/Zwischenablage): Modulname, **Datum + Uhrzeit** (gleiches Zeitstempel-Format in allen Modulen), dann nur die abgehakten Tageszeiten je in einer Zeile, dann „Auffälligkeiten:" + Text – nicht abgehakte Zeiten entfallen.
- **Kindersdienst** (🧒): Ankreuzliste der Standard-Kombinationen für den Bring-/Abholdienst (ich/Jess × gebracht/abgeholt/nachmittags). **Haken = nur die Dienste, die man selbst erledigt hat** (gleiche Logik wie Gassigänge). **Unterauswahl bei „Abgeholt"** (8. Nov. 2026): Wird der Haken gesetzt, blendet sich darunter automatisch eine Auswahl ein – **genau eine** Wahl: „von der Kita" / „von einer Verabredung" / „abends von einem Event" / „Sonstiges".
- Erster Publish danach = **Version 10.0** (neue Module → große Versionsstufe, Schema siehe 6). Die Push-Beschreibung fasst **alles der Runde zusammen** (Wake Lock + drei Module), nicht nur den letzten Schritt.
- **Umgesetzt & veröffentlicht am 13. Nov. 2026 (v10.0).** Beim Publish gewählte Titel/Icons: Absprachen ⚖️, Gassigänge 🐕, **Kinderdienst** 👱‍♀️ (so statt „Kindersdienst" benannt).

**Teil B – Zentrale Übergabe-Buttons** (Konkretisierung von 11.3): eine gemeinsame Datei `js/uebergabe.js` („Übergabe": nach außen kopieren + von außen übernehmen), von jedem Modul geladen:
- **Kopieren-Button** je Eintrag: formatierter Text (Datum, Modulname, Inhalt) in die Zwischenablage – für Übergabe an eine KI oder sonstige Weiterverarbeitung.
- **Einfügen-Button**: externen Text (z. B. KI-Antwort) mit Markierung **„Externe Ergänzung"** übernehmen.
- Einmal programmiert, zentral geändert – alle Module verhalten sich identisch.
- **Umsetzung (13. Nov. 2026):** `js/uebergabe.js` arbeitet vollautomatisch – MutationObserver hängt den Kopieren-Knopf an jede Eintrag-Karte in `#liste`, der Einfügen-Knopf wird unter das Textfeld gesetzt; Module brauchen nur eine Zeile `<script src="../js/uebergabe.js"></script>` (in den 5 Eintrags-Modulen, nicht in Einstellungen). **Veröffentlicht mit Version 10.1 (15. Nov. 2026) zusammen mit dem zentralen Speichern-Knopf und der Exportieren-Bereinigung.**

**Teil C – Der Durchlauf** (Konkretisierung des Ablauf-Buttons aus Abschnitt 10):
- **Start-Button** auf der Startseite, gestaltet wie ein Modul-Button („▶ Durchlauf"): Klick öffnet das erste Modul, dann der Reihe nach die weiteren.
- Je Modul zweite Checkbox in den Moduleinstellungen: „**im Durchlauf enthalten**" – entscheidet nur die **Mitgliedschaft**, nicht die Reihenfolge.
- **Reihenfolge = Startseiten-Ordnung**: genau von oben nach unten, wie die Modul-Buttons auf der Startseite angeordnet sind (dort bereits individuell verschiebbar). Standard: Tagebuch → Absprachen → Gassigänge → Kindersdienst.
- Im Durchlauf-Modus zeigt jedes Modul am Ende „**Weiter →**" zum nächsten Modul; alle Eingaben speichern sich automatisch mit Zeitstempel (Livespeicherung, identisch zum normalen Modul-Betrieb).
- **Unterbrechungs-Handling:** Wird ein Durchlauf abgebrochen (z. B. Telefonanruf, App zu), bekommt der Lauf den Marker „**Durchlauf abgebrochen**". Beim nächsten Klick auf „▶ Durchlauf" erscheint die Frage: **letzten Durchlauf fortsetzen oder neu starten?** – beides ist für den Nutzer in Ordnung.
- **Am Ende des Durchlaufs:** alle Tages-Einträge der Durchlauf-Module werden zu einem Text zusammengesetzt und in die Zwischenablage kopiert – **je Eintrag mit Modulname + Zeitstempel** – mit kurzem Hinweis „Alles liegt in der Zwischenablage zum Weiterverarbeiten".
- **Umsetzung (15. Nov. 2026):** zentrale Datei `js/durchlauf.js`, geladen von Startseite + Eintrags-Modulen. Lauf-Stand in localStorage (`{aktiv, liste, index}`); Reihenfolge = Startseiten-Ordnung, gefiltert auf den Haken „im Durchlauf enthalten". Auf der Startseite erscheint „▶ Durchlauf" als erster Knopf der Modulliste. Im laufenden Durchlauf wird der Speichern-Knopf des aktuellen Moduls zu „**Weiter →**" (sichert zuerst, dann Sprung). Ende: Tages-Einträge aller Lauf-Module (je mit Modulname + Datum + Uhrzeit; Gassigänge/Kinderdienst im vereinbarten Format) → Zwischenablage + Hinweis. Bei „neu starten" nach Abbruch: Marker „Vorheriger Durchlauf abgebrochen (Uhrzeit)" im Endtext desselben Tages. Rückfragen (fortsetzen/neu) vorerst per confirm/alert – schönere Dialoge später (Backlog).
- **Push (17.–22. Nov. 2026) als Version 10.2:** Erster Push-Versuch scheiterte – Beschreibung mit Zeilenumbrüchen landete im Terminal statt im Skript, danach Segfault von a-Shell-Python (Umgebungsproblem). **Regel: Push-Beschreibung immer als EINE Zeile einfügen.** Push erfolgreich am 22. Nov. 2026.
- **Fix 10.3 (22. Nov. 2026):** Der „▶ Durchlauf"-Knopf erschien nicht – die Startseite leert `#moduleListe` beim Laden von modules.json und löschte den vorher eingesetzten Knopf (Race-Condition). Fix wie bei uebergabe.js: MutationObserver auf `#moduleListe` setzt den Knopf nach jedem Listen-Aufbau wieder nach oben (Knopf-ID `durchlaufKnopf` verhindert Doppellungen).

**Teil D – Abschluss-Button auf allen Modulen (13. Nov. 2026):**
- Auf **jedem** Modul unten ein einheitlicher Abschluss-Button – Funktion wie der bisherige „+ Neuer Eintrag"/„+ Neue Notiz"-Knopf, aber einheitlich benannt und auf allen Modulen zu finden, egal ob Ankreuz- oder Textfelder. Zweck: **Gefühl von Abschluss**.
- In den Ankreuz-Modulen (Gassigänge, Kinderdienst): sichert und bestätigt („Gespeichert …" mit Datum + Uhrzeit).
- **Zukunftsmusik:** Im Durchlauf (Teil C) dient derselbe Button als Sprung zum nächsten Modul („Weiter →").
- Umsetzung möglichst **zentral in `common.js`**, damit alle Module (auch künftige) ihn automatisch bekommen.
- **Name (User-Entscheid): „Speichern".** Abgrenzung: Modul-„Speichern" = Eingabe sichern (in Textmodulen zusätzlich neues leeres Feld); Startseiten-„⤓ Exportieren" = Backup-Export – zwei verschiedene Dinge, bewusst verschieden benannt.

**Verworfen / zurückgestellt:**
- **Gefühlslage:** entfällt (ausdrücklich nicht gewünscht).
- **Health-Strecke (zufuß zurückgelegte km):** entfällt – Apple Health ist für Web-Apps technisch unzugänglich, und die Werte werden ohnehin nicht angeschaut; der Kurzbefehl behält diesen Baustein für sich.
- **Globale Suche:** zurückgestellt, wird nach den Tagebuch-Modeln umgesetzt.

### 11.11 Code-Review (ab 23. Nov. 2026, über Datei-Anhänge – Originaldateien statt Chat-Paste)
Befunde:
- **Bug A (wichtig):** Export rendert die Ankreuz-Module (gassigaenge, kindersdienst) **leer** – nur Überschrift, kein Inhalt; export.js formatiert nur Text-Payloads. Fix: Checkbox-Module im Export wie im Durchlauf-Endtext formatieren (Tageszeiten je Zeile, Auffälligkeiten:/Notiz:).
- **Bug B (kosmetisch):** Export-Überschriften nutzen interne IDs („gassigaenge", „absprachen") statt Titel – export.js hat eine veraltete feste Modulliste. Fix: Titel dynamisch (modules.json / gleiche Zuordnung wie Durchlauf).
- **Bug C (wichtig):** Durchlauf-Endtext filtert nur nach `erstelltAt` – heute in alte Einträge weitergeschriebene Texte (Tagebuch/Tagesgeschehen, Absprachen, Kurznotiz) fehlen. Fix möglich: `db.js` führt `geaendertAt` (beim Aktualisieren gesetzt) → Filter: heute, wenn erstelltAt ODER geaendertAt heute.
- **Bug D (entkräftet, 30. Nov. 2026):** Der Durchlauf lief exakt in der Reihenfolge der Moduleinstellungen (Tagebuch → Absprachen → Kinderdienst → Gassigänge); der frühere Widerspruch zwischen Startseiten- und Einstellungen-Screenshot war nur eine zwischenzeitliche Neuordnung. Startseite und Einstellungen nutzen dieselbe Sortierlogik.
- **Fixes angewendet & per Originaldatei verifiziert (30. Nov. 2026):** Bug A (exportInhalt in export.js), Bug B (Namensliste erweitert – künftig bei neuen Modulen dort ergänzen!), Bug F (Monats-Gruppierung nach geaendertAt || erstelltAt). Bug C (Durchlauf-Filter + Kopfzeit auf geaendertAt || erstelltAt) als Mikroschritt 6 ausgeliefert.
- Durchlauf-Logik, uebergabe.js, common.js, db.js, gassigaenge.html, kindersdienst.html im Original geprüft: sauber, 10.3-Fix korrekt enthalten.
- **Noch ausstehend im Review:** tagebuch.html, absprachen.html, einstellungen.html (aktueller Stand), index.html, style.css, publish.py. Kleine optionale Politur: Kartenlisten in tagebuch/kurznotiz könnten geaendertAt || erstelltAt anzeigen (weitergeführte Einträge zeigen sonst ihr altes Erstell-Datum).
- **2. Dez. 2026 – Test nach den Fixes:** Export (Nov v6 + Dez) zeigt noch IDs/leere Ankreuz-Module und der Endtext fehlt weiter Tagesgeschehen/Absprachen – **erwartet**, denn die Fixes liegen nur LOKAL; die Web-App läuft noch auf 10.3. Push als **10.4** bringt sie live. Positiv verifiziert: Die Durchlauf-Eingaben „Test 2" stecken korrekt in den alt datierten Einträgen (Tagebuch vom 4. Nov., Absprachen vom 15. Nov. – genau Bug-C-Fall), und **Medien-Export funktioniert** (Tchibo-Screenshot kam als `2026-11-bild-1.png` neben `!Anhang`-Marker an).
- **3. Dez. 2026 – Runde 10.4 live, Review-Erfolg komplett bestätigt:** Endtext enthält alle vier Durchlauf-Module mit echten Titeln, Inhalt und heutigen Zeiten (Tagebuch/Absprachen dank geaendertAt ✓). November-Backup: Gassigänge/Kinderdienst mit Inhalt + Titeln ✓. Dezember-Backup: heute weitergeführte Alt-Einträge (Tagebuch 4. Nov., Absprachen 15. Nov.) landen korrekt im Dezember-File (Bug-F-Fix wirkt) ✓. **Alle Review-Bugs A–F sind damit behoben und verifiziert.** Achtung bei Kontrollen: Eine über das Teilen-Menü gespeicherte „Text N.txt" enthält nur den Share-Titel („Tagebuch-Backup"), nicht die Zwischenablage – den Endtext besser direkt aus der App kopieren.
- Kleinigkeit/Backlog: Der Abbruch-Marker („Vorheriger Durchlauf abgebrochen (Uhrzeit)") erscheint auch, wenn ein Lauf sekundenweise nach einem Abbruch neu gestartet wird – evtl. später nur zeigen, wenn der alte Lauf schon Inhalt hatte oder älter als wenige Minuten war.
- **Fix G (Wunsch vom 3. Dez. 2026, Runde 10.5):** Im Durchlauf soll „Weiter →" in den **Text-Modulen** die Funktion des Speichern-Knopfs übernehmen: sichern **und Feld leeren** (neuer leerer Entwurf), wie bei „Speichern" üblich. Umsetzung: common.js markiert den zentral erzeugten Knopf mit `dataset.zentral`; der Durchlauf-Klick-Handler lässt bei Text-Modulen den eigenen Modul-Handler laufen (sichern + leeren) und springt nach 700 ms weiter; in Ankreuz-Modulen bleibt das reine Sichern (Leeren würde die Tages-Haken löschen). Zusätzlich überspringt der Endtext **leere Einträge** (z. B. den frisch geleerten Entwurf), damit keine Kopfbuchstaben ohne Inhalt entstehen. **Priorisierung (3. Dez. 2026): 10.5 = Fix G → 11.0 = Anzeigemodul (Zeitleiste + Suche) → danach PIN.**
Methode: Originaldateien als Chat-Anhänge (Upload aus a-Shell/Documents) statt `cat`-Einfügen – verhindert Abschneiden und Anführungszeichen-Verzerrung. `tail -n +1 … > review.txt` als Alternative für lange Ausgaben.

### 11.10 PIN-Sperre beim App-Start (Beschluss vom 3. Dez. 2026 – Umsetzung nach dem Anzeigemodul)
- 4-stellige PIN beim App-Start; in den Einstellungen an-/abwählbar und änderbar.
- **Beschluss:** PIN wird nur als **unumkehrbarer Prüfwert (Hash, mit Salt)** gespeichert, nie im Klartext. Automatischer Mail-Versand entfällt (in einer PWA nicht möglich/unsicher) – stattdessen **Erinnerungshilfe**: frei formulierter Hinweis, der nach 3 Fehlversuchen erscheint.
- Niveau: **Feigenschutz** (gegen versehentliche Blicke), keine echte Sicherheit – eine PWA kann das technisch nicht leisten; datenseitig ändert die PIN nichts.
- Umsetzung: `js/pin.js` – baut beim Start (wenn `pinAktiv` true) ein Vollbild-Overlay mit PIN-Feld; Einstellungen-Abschnitt „App-Sperre" (einschalten/ändern/ausschalten + Erinnerungshilfe). pin.js wird von `index.html` und `einstellungen.html` geladen; die App startet im Standalone-Modus immer auf der Startseite, damit greift die Sperre bei jedem Start. **Sitzungs-Ausnahme:** Nach erfolgreichem Freischalten merkt sich `sessionStorage` die Freigabe – innerhalb derselben App-Sitzung wird nicht erneut gefragt, erst nach komplett Schließen und Neustart. Beim Ausschalten wird der Sitzungs-Merker entfernt.
- **Verifiziert (4. Dez. 2026):** pin.js komplett und korrekt (Sitzungssperre, Hash-Vergleich, 3 Versuche, Erinnerungshilfe), index.html und einstellungen.html korrekt verdrahtet, App-Sperre-Abschnitt sitzt vor „Moduleinstellungen", Durchlauf-Haken-Code unberührt. **10.5-Push freigegeben** (enthält Fix G + PIN). Push erfolgreich, Sperre funktioniert (Screenshots 4. Dez.).
- **PIN-Feinschliff (4. Dez. 2026, als 10.6):** Einstellungen: die beiden PIN-Knöpfe stapeln sich in voller Breite (vorher inline-block-Überlappung). Sperre: Eingabefeld von der Mitte in die **Daumenzone** (unten am Bildschirm, `align-items:flex-end` + unterer Puffer) – die Tastatur schiebt es beim Erscheinen automatisch nach oben.
- Danach (eigene Runde, neues Modul → **11.0**): Anzeigemodul-Zeitleiste mit Kalender-Sprung, Modul-Filter und Textsuche (11.2).

### 11.12 Politur- und Design-Plan (Wünsche vom 8./9. Dez. 2026, Reihenfolge vorgeschlagen)
**11.0 ist gepusht und läuft** (Zeitleiste live; Startseiten-Screenshot 8. Dez. mit neuem Button bestätigt).

- **Schritt 1 – Reparaturen + PIN-Politur (10.6):** (a) PIN-Eingabe als Punkte (`type="password"`), mittig; (b) Sperre positioniert Eingabefeld + Öffen-Knopf zusammen direkt über der Tastatur via `visualViewport`-Resize (iOS-Quirk bei fixed Overlays in Standalone-PWAs, per Recherche bestätigt); (c) Kopfzeilen-Abstände fixen (Modultitel wird leicht angeschnitten/geblendet – Bug); (d) publish.py erkennt fehlgeschlagene Pushes und meldet „Commit fertig, aber Push fehlgeschlagen – bitte wiederholen" (Fehler 408 am 8. Dez. wurde fälschlich als Erfolg gemeldet).
- **Schritt 2 – Zeitleisten-Politur (10.7):** Datumsfeld + Los-Knopf kleiner; Steuerleiste (Suche/Datum/Filter) kompakt und sticky; Modul-Filter als Dropdown mit Häkchen statt Chips; Suchtreffer in den Karten hervorheben (Markierung).
- **Schritt 3 – Fußzeile (Design-Runde, 10.8):** Alle Seiten bekommen eine Fußzeile in der Daumenzone („‹ Startseite" + Platz für künftige Knöpfe); Empfehlung: Zurück-Link wandert nach unten, Kopfzeile zeigt nur den Titel; „Zurück zum Neuesten" in der Zeitleiste wird schwebender Knopf, der erst beim Herunterscrollen erscheint.
- **Schritt 4 – Zeitstempel/Entwürfe (nach User-Beschluss, dann 11.1):** Problem: (α) letzter Eintrag ist nach dem Speichern nicht mehr änderbar; (β) alter Entwurf im Feld erzeugt nach Tagen den falschen Zeitstempel. Vorschläge: (1) **3-Stunden-Regel** – beim Öffnen eines Text-Moduls lädt die App den letzten Eintrag nur, wenn die letzte Livespeicherung innerhalb des Zeitfensters liegt; danach leeres Feld, alter Eintrag bleibt unangetastet (`geaendertAt` macht die Zeitstempel ohnehin korrekt); (2) **letzten Eintrag antippbar machen** (Bearbeiten-Modus über die oberste Karte, Speichern aktualisiert). Beide kombinierbar. **Beschluss (9. Dez. 2026): BEIDE Lösungen werden umgesetzt** (3-Stunden-Regel + letzten Eintrag antippbar); Zeitspanne noch offen (Vorschlag 3 h, einstellbar). Die Reihenfolge der Politur-Schritte wird erst festgezurrt, wenn der User weitere „Packs" (weitere Wünsche) benannt hat – dann gemeinsame Neupriorisierung.

### 11.13 Neue Befunde und Wünsche (9. Dez. 2026, Screenshots)
- **PIN-Sperre im Dunkelmodus kaputt (Bug, dringend):** pin.js malt den Overlay-Hintergrund fest hell (#f5f5f7), aber Titel/Hinweis erben die Dunkelmodus-Textfarbe (hell auf hell = unsichtbar), das Eingabefeld erbt die dunkle Kartenfarbe (dunkle Kachel auf hellem Grund). Fix: Overlay benutzt die Themenvariablen (`--hintergrund`, `--karte`, `--text`, `--rand`) und passt sich so Hell/Dunkel an. Zusätzlich: Eingabefeld verschwindet manchmal hinter/bei der Tastatur (iOS-Quirk bei fixed Overlays) → Positionierung von Feld + Öffen-Knopf über `visualViewport`-Resize direkt über der Tastatur; Maskierung der Ziffern als Punkte (`type="password"`, mittig).
- **User-Präferenzen zur Zeitstempel-Lösung:** Lieber ein zweiter Eintrag am selben Tag mit fast gleichem Zeitstempel als ein komplett falscher. Gewünscht zusätzlich: **Auto-Speichern beim Verlassen** (Modulwechsel, App schließen/Background → sofortiger Save mit Zeitstempel; zentral für alle Module) und **„Ändern"-Knopf** an den Karten (neben „Kopieren") für die **letzten 3 Einträge je Modul** → lädt den Eintrag ins Formular zurück, Speichern aktualisiert ihn. Beispiel (Kurznotiz-Karte): Eintrag vom So. 06. Dez., 11:09 wurde erst Mi. 09. Dez., 16:45 abgeschickt.
- **Vorgeschlagene neue Reihenfolge (wartet auf Bestätigung):** 10.6 = PIN-Sperre reparieren + polieren (Theme-Farben, Punkte, Tastatur-Verankerung) + publish.py-Push-Erkennung → 10.7 = Zeitstempel-Paket (3-Stunden-Regel, Auto-Speichern beim Verlassen, Ändern-Knopf für letzte 3 Einträge) → 10.8 = Kopfzeilen-Abstände + Fußzeile mit Zurück → 10.9 = Zeitleisten-Politur (kompakte sticky Steuerleiste, Dropdown-Filter mit Häkchen, Treffer-Markierung, schwebender „Neueste"-Knopf).
- **Bestätigte Reihenfolge (10. Dez. 2026, letzter Push war 11.0):** **11.1 = Zeitstempel-Paket** (3-Stunden-Regel, Auto-Speichern beim Verlassen, Ändern-Knopf für die letzten 3 Einträge) → **11.2 = Design-Runde** (Kopfzeilen-Abstände, Fußzeile mit Zurück, Zeitleisten-Politur mit kompakter Steuerleiste/Dropdown-Filter/Treffer-Markierung/schwebendem „Neueste"-Knopf) → **11.3 = PIN-Sperre reparieren** (Theme-Farben, Punkt-Maskierung, Tastatur-Verankerung) + publish.py-Push-Erkennung. Umsetzung in Mikroschritten wie gewohnt.
- **18. Dez. 2026 – zwei neue Fehler/Wünsche (User ist mit 11.1 noch nicht fertig, nur fürs Protokoll):**
  1. **Speicherstrategie präzisieren:** Die 3-Stunden-Regel bleibt wie geplant. Zusätzlich soll sich das Eingabefeld beim **aktiven Verlassen leeren** – beim Schließen der App, beim Rausgehen aus dem Modul – und das gilt **auch für Ankreuz-Module** (Kinderdienst-Haken, Gassigänge „war ich mit Whiskey draußen" etc.), nicht nur für Textfelder. (Hinweis für die Umsetzung: Bei den Ankreuz-Modulen wird der Tages-Eintrag beim Öffnen aus dem Speicher geladen – das Leeren des Formulars beim Verlassen darf die gespeicherten Tages-Daten nicht löschen, es ändert nur die Anzeige beim nächsten Öffnen. Klärung nötig, ob gewünscht ist: nächstes Öffnen startet mit leerem Formular statt mit dem Tagesstand. Zudem bleibt der Auto-Save beim Verlassen bestehen – Speichern UND Leeren.)
  2. **Layout Ankreuz-Module:** Haken und zugehöriger beschreibender Text stehen aktuell über-/untereinander unklar zugeordnet – Häkchen und Text sollen **nebeneinander** stehen (klare Zuordnung Zeile für Zeile).
  3. **Zeitspanne einstellbar:** Die Zeit für die Entwurfs-Regel (wann ein Textfeld gespeichert und geleert wird, Standard 3 h) soll in den **Einstellungen** wählbar sein (Umsetzung: Einstellung `entwurfStunden`, `ladeLetztenEntwurf` liest sie).