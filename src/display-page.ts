/**
 * Selve infoskjermen (/skjerm): én HTML-side med inline CSS og JavaScript.
 *
 * Oppsett (bred skjerm):
 *   venstre  – bakgrunnsbilde (fyret) med klokke, lysknapper og lys/mørk-knapp,
 *              værvarsel og strømpris nederst
 *   høyre    – ukekalender øverst, og under den notater (venstre) og buss (høyre)
 *
 * Alt er skrevet i rem og skaleres med skjermstørrelsen, så sammensetningen er lik
 * på 1280×720 og 1920×1080. Skrevet uten byggesteg og med JavaScript som også virker
 * i eldre Safari (ingen optional chaining, ingen flex-gap), slik at et gammelt iPad
 * kan brukes som infoskjerm.
 */

const DARK_VARS = `--bg: #000; --panel: #0e0f11; --text: #eceff1; --muted: #9aa1a8; --line: #2a2d31;
    --accent: #f08a5d; --note: #2a2618; --note-line: #3d3720; --today: #17130f;`;

const CSS = `
:root {
  --bg: #f4f1ea; --panel: #ffffff; --text: #1f2328; --muted: #6b6f76; --line: #e3ded3;
  --accent: #b5532a; --note: #fff6d6; --note-line: #f0e2a8; --today: #fbeee6;
}
:root[data-theme="dark"] { ${DARK_VARS} }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${DARK_VARS} } }
* { box-sizing: border-box; }
html { font-size: min(1.25vw, 2.2vh); }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif;
  -webkit-text-size-adjust: 100%; -webkit-user-select: none; user-select: none; }
button { font-family: inherit; }
.wrap { display: flex; height: 100vh; padding: max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left)); }

/* ---------- Venstre: bilde, klokke, vær, strøm ---------- */
.left { position: relative; flex: 0 0 27%; min-width: 0; border-radius: 1.2rem; overflow: hidden; color: #fff;
  background: #2b3a40 url(/skjerm/bakgrunn.jpg) 50% 45% / cover no-repeat;
  display: flex; flex-direction: column; justify-content: space-between; padding: 1.3rem 1.2rem 1.2rem; }
.shade { position: absolute; top: 0; right: 0; bottom: 0; left: 0; pointer-events: none;
  background: linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.05) 34%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.6) 100%); }
.lt, .lb { position: relative; z-index: 1; }
.clock { font-size: 5.6rem; font-weight: 600; line-height: 1; letter-spacing: -0.1rem; font-variant-numeric: tabular-nums;
  text-shadow: 0 0.1rem 0.7rem rgba(0,0,0,0.55); }
.date { font-size: 1.5rem; margin-top: 0.3rem; white-space: nowrap; text-shadow: 0 0.1rem 0.5rem rgba(0,0,0,0.6); }
.ctl { display: flex; align-items: center; margin-top: 1rem; }
.theme { flex: none; margin-left: auto; width: 2.5rem; height: 2.5rem; padding: 0.55rem; border: 0; border-radius: 50%;
  color: #fff; background: rgba(255,255,255,0.22); cursor: pointer; -webkit-appearance: none;
  -webkit-tap-highlight-color: transparent; box-shadow: 0 0.1rem 0.3rem rgba(0,0,0,0.3); }
.theme:active { background: rgba(255,255,255,0.4); }

.glass { background: rgba(8,12,16,0.42); -webkit-backdrop-filter: blur(0.8rem); backdrop-filter: blur(0.8rem);
  border-radius: 1rem; padding: 0.7rem 0.9rem; color: #fff; }
.weather { display: flex; padding: 0.55rem 0.4rem; }
.weather .wd { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; text-align: center;
  padding: 0.3rem 0 0.25rem; border-radius: 0.65rem; font-variant-numeric: tabular-nums; }
.weather .wd.today { background: rgba(255,255,255,0.18); }
.weather .n { font-size: 0.8rem; font-weight: 600; opacity: 0.9; }
.weather .i { font-size: 1.5rem; line-height: 1.35; }
.weather .t { font-size: 1rem; font-weight: 600; white-space: nowrap; }
.weather .t i { display: block; font-style: normal; font-size: 0.8rem; font-weight: 400; opacity: 0.65; }
.weather .p { font-size: 0.68rem; color: #93d3ff; min-height: 0.95rem; white-space: nowrap; }
.power { margin-top: 0.7rem; }
.power .row1 { display: flex; align-items: baseline; flex-wrap: wrap; }
.power .lbl { font-size: 1.1rem; opacity: 0.8; margin-right: 0.5rem; }
.power .now { font-size: 2.5rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.power .now.low { color: #7ee08f; } .power .now.high { color: #ff8a80; }
.power .unit { font-size: 1rem; opacity: 0.75; margin-left: 0.4rem; }
.power .pct { font-size: 0.85rem; font-weight: 600; color: #fff; border-radius: 0.8rem; padding: 0.15rem 0.55rem;
  margin-left: 0.7rem; align-self: center; font-variant-numeric: tabular-nums; }
.power .pct.down { background: #1b7f3b; } .power .pct.up { background: #c62828; }
.power .row2 { font-size: 0.85rem; opacity: 0.95; margin-top: 0.3rem; font-variant-numeric: tabular-nums; }
.power .row2 span { display: inline-block; margin-right: 0.8rem; white-space: nowrap; }
.power .row2 b { font-weight: 700; }
.power .hi { color: #ff9a92; } .power .lo { color: #8be79c; }

/* ---------- Lysknapper (grønn / gul / rød) ---------- */
.signals { display: flex; }
.sig { width: 3.7rem; height: 2.1rem; border: 0; border-radius: 0.75rem; cursor: pointer; -webkit-appearance: none;
  -webkit-tap-highlight-color: transparent; transition: transform 0.1s, box-shadow 0.3s, opacity 0.3s, filter 0.3s;
  box-shadow: inset 0 -0.15rem 0.3rem rgba(0,0,0,0.18), 0 0.1rem 0.25rem rgba(0,0,0,0.25); }
.sig + .sig { margin-left: 0.5rem; }
.sig:active { transform: scale(0.97); }
.sig.green { background: #2e9d4f; } .sig.yellow { background: #e9b520; } .sig.red { background: #d23b3b; }
/* Når én lampe er tent, ser de andre slukket ut. */
.signals.lit .sig { opacity: 0.4; filter: saturate(0.6); }
.signals.lit .sig.on { opacity: 1; filter: none; }
.sig.on.green { background: radial-gradient(ellipse at 50% 50%, #b9ffd0 0%, #4be37a 35%, #2fbf5a 100%);
  box-shadow: 0 0 0.7rem 0.2rem rgba(60,220,110,0.75), 0 0 1.7rem 0.5rem rgba(60,220,110,0.35), inset 0 0 0.4rem rgba(255,255,255,0.6); }
.sig.on.yellow { background: radial-gradient(ellipse at 50% 50%, #fff6c2 0%, #ffd84a 35%, #f6c21c 100%);
  box-shadow: 0 0 0.7rem 0.2rem rgba(255,210,60,0.8), 0 0 1.7rem 0.5rem rgba(255,210,60,0.4), inset 0 0 0.4rem rgba(255,255,255,0.6); }
.sig.on.red { background: radial-gradient(ellipse at 50% 50%, #ffc4c4 0%, #ff5252 35%, #e53535 100%);
  box-shadow: 0 0 0.7rem 0.2rem rgba(255,70,70,0.75), 0 0 1.7rem 0.5rem rgba(255,70,70,0.35), inset 0 0 0.4rem rgba(255,255,255,0.6); }
/* Glødende kant rundt hele skjermen. Holder seg i margen, så innholdet ikke dekkes. */
.frame { position: fixed; top: 0; right: 0; bottom: 0; left: 0; pointer-events: none; z-index: 10;
  transition: box-shadow 0.4s; box-shadow: none; }
.frame.green { box-shadow: inset 0 0 0 10px rgba(60,220,110,0.95), inset 0 0 22px 12px rgba(60,220,110,0.55); }
.frame.yellow { box-shadow: inset 0 0 0 10px rgba(255,210,60,0.95), inset 0 0 22px 12px rgba(255,210,60,0.6); }
.frame.red { box-shadow: inset 0 0 0 10px rgba(255,70,70,0.95), inset 0 0 22px 12px rgba(255,70,70,0.55); }

/* ---------- Høyre: ukekalender, notater og buss ---------- */
.right { flex: 1; min-width: 0; display: flex; flex-direction: column; margin-left: 1rem; }
.panel { background: var(--panel); border-radius: 1.2rem; padding: 0.9rem 1.1rem; min-height: 0; min-width: 0; overflow: hidden; }
h2 { margin: 0; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.1rem; color: var(--muted); font-weight: 600; }
.cal { flex: 3 1 0; display: flex; flex-direction: column; }
.calhead { display: flex; align-items: baseline; margin-bottom: 0.4rem; }
.legend { margin-left: auto; font-size: 0.95rem; color: var(--muted); white-space: nowrap; }
.legend span { display: inline-block; margin-left: 1rem; }
.dot { display: inline-block; width: 0.75rem; height: 0.75rem; border-radius: 0.4rem; margin-right: 0.35rem; vertical-align: -0.05rem; }
.status { font-size: 0.8rem; color: var(--muted); margin-left: 1rem; }
.status.err { color: #d50000; }
.week { flex: 1; display: flex; min-height: 0; }
.col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; min-height: 0;
  border-left: 1px solid var(--line); padding: 0 0.5rem; }
.col:first-child { border-left: 0; padding-left: 0.2rem; }
.col.today { background: var(--today); border-radius: 0.8rem; border-left-color: transparent; }
.col.today + .col { border-left-color: transparent; }
.dh { padding: 0.25rem 0 0.5rem; white-space: nowrap; }
.dw { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.08rem; color: var(--muted); font-weight: 600; }
.dn { display: inline-block; font-size: 1.5rem; font-weight: 700; line-height: 2.1rem; min-width: 2.1rem; margin-top: 0.1rem; }
.dn.is { background: var(--accent); color: #fff; border-radius: 1.05rem; text-align: center; }
.dm { font-size: 0.85rem; color: var(--muted); margin-left: 0.3rem; }
.evs { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
.evs::-webkit-scrollbar { display: none; }
.pastday .ad, .pastday .tev { opacity: 0.45; }
.ad { border-radius: 0.4rem; padding: 0.2rem 0.45rem; margin-bottom: 0.3rem; font-size: 0.95rem; font-weight: 600; line-height: 1.2;
  overflow-wrap: break-word; word-wrap: break-word; }
.tev { margin-bottom: 0.5rem; font-size: 0.95rem; line-height: 1.22; overflow-wrap: break-word; word-wrap: break-word; }
.tev.past { opacity: 0.4; }
.tt { display: block; font-size: 0.8rem; opacity: 0.8; font-variant-numeric: tabular-nums; }
.tn { font-weight: 600; }
.tl { display: block; font-size: 0.8rem; opacity: 0.7; }
.empty { color: var(--muted); font-size: 1rem; padding: 0.2rem 0; }

.bottom { flex: 2 1 0; min-height: 0; display: flex; margin-top: 1rem; }
.notes { flex: 1 1 0; display: flex; flex-direction: column; }
.noteshead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
button.add { background: var(--accent); color: #fff; border: 0; border-radius: 1.2rem; font-size: 1rem;
  padding: 0.45rem 1rem; font-weight: 600; -webkit-appearance: none; cursor: pointer; }
#notes { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
#notes::-webkit-scrollbar, .bus::-webkit-scrollbar { display: none; }
.note { background: var(--note); border: 1px solid var(--note-line); border-radius: 0.7rem; padding: 0.55rem 0.75rem;
  margin-bottom: 0.5rem; font-size: 1.15rem; line-height: 1.3; white-space: pre-wrap; word-wrap: break-word; cursor: pointer; }
.note small { display: block; font-size: 0.75rem; color: var(--muted); margin-top: 0.2rem; }
.hint { font-size: 0.75rem; color: var(--muted); padding-top: 0.4rem; }
.bus { flex: 1 1 0; margin-left: 1rem; }
.bushead { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.2rem; }
.busstop { font-size: 0.8rem; color: var(--muted); }
.dep { display: flex; align-items: center; padding: 0.3rem 0; font-size: 1.15rem; border-top: 1px solid var(--line); }
.dep:first-of-type { border-top: 0; }
.dep .line { flex: none; min-width: 2.7rem; text-align: center; background: #e4002b; color: #fff; font-weight: 700;
  font-size: 1.05rem; border-radius: 0.45rem; padding: 0.1rem 0.35rem; margin-right: 0.7rem; }
.dep .dest { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dep .when { flex: none; margin-left: 0.6rem; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
.dep .when small { display: block; font-size: 0.75rem; font-weight: 400; color: var(--muted); }
.dep .when .late { color: #c62828; }
.dep.cancelled .dest, .dep.cancelled .when { text-decoration: line-through; opacity: 0.5; }
.dep .live { display: inline-block; width: 0.5rem; height: 0.5rem; border-radius: 0.25rem; background: #2e9d4f; margin-right: 0.4rem; }

/* ---------- Høy/smal skjerm: alt stables, og uka blir en liste ---------- */
@media (orientation: portrait), (max-width: 900px) {
  html { font-size: 16px; }
  html, body { height: auto; overflow: auto; }
  .wrap { display: block; height: auto; padding: max(0.8rem, env(safe-area-inset-top)) 0.8rem 0.8rem; }
  .left { min-height: 34rem; margin-bottom: 1rem; }
  .right { display: block; margin-left: 0; }
  .panel { margin-bottom: 1rem; }
  .week { display: block; }
  .col { border-left: 0; border-top: 1px solid var(--line); padding: 0.4rem 0.3rem; }
  .col:first-child { border-top: 0; }
  .dh { display: flex; align-items: baseline; padding: 0.1rem 0 0.3rem; }
  .dw { margin-right: 0.6rem; min-width: 2.5rem; }
  .dn { line-height: 1.8rem; min-width: 1.8rem; font-size: 1.2rem; }
  .dn.is { border-radius: 0.9rem; }
  .evs { overflow: visible; }
  .bottom { display: block; margin-top: 0; }
  .bus { margin-left: 0; }
  .calhead { flex-wrap: wrap; }
}
`;

const SUN =
  '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/></svg>';
const MOON =
  '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';

export const DISPLAY_HTML = `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Familien">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex">
<title>Familien</title>
<script>
// Velg tema før siden tegnes: lagret valg, ellers enhetens innstilling.
(function () {
  var t = null;
  try { t = localStorage.getItem("familie-tema"); } catch (e) {}
  if (t !== "dark" && t !== "light") {
    t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", t);
})();
</script>
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <aside class="left">
    <div class="shade"></div>
    <div class="lt">
      <div class="clock" id="clock">--:--</div>
      <div class="date" id="date"></div>
      <div class="ctl">
        <div class="signals" id="signals">
          <button class="sig green" data-color="green" aria-label="Grønn"></button>
          <button class="sig yellow" data-color="yellow" aria-label="Gul"></button>
          <button class="sig red" data-color="red" aria-label="Rød"></button>
        </div>
        <button class="theme" id="theme" aria-label="Bytt mellom lys og mørk modus"></button>
      </div>
    </div>
    <div class="lb">
      <div class="glass weather" id="weather" style="display:none"></div>
      <div class="glass power" id="power" style="display:none"></div>
    </div>
  </aside>
  <main class="right">
    <section class="panel cal">
      <div class="calhead">
        <h2 id="weeklbl">Uke</h2>
        <div class="legend" id="legend"></div>
        <div class="status" id="status"></div>
      </div>
      <div class="week" id="week"><div class="empty">Laster kalenderen …</div></div>
    </section>
    <div class="bottom">
      <section class="panel notes">
        <div class="noteshead"><h2>Husk</h2><button class="add" id="add">+ Notat</button></div>
        <div id="notes"></div>
        <div class="hint">Trykk på et notat for å fjerne det. Fra Telegram: /notat tekst</div>
      </section>
      <section class="panel bus" id="bus" style="display:none"></section>
    </div>
  </main>
</div>
<div class="frame" id="frame"></div>
<script>
(function () {
  var KEY = new URLSearchParams(location.search).get("key") || "";
  var REFRESH_MS = 2 * 60 * 1000;
  var RELOAD_MS = 6 * 60 * 60 * 1000;
  var BUS_MAX = 8;
  var THEME_KEY = "familie-tema";
  var SUN = '${SUN}';
  var MOON = '${MOON}';
  var WEEKDAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
  var SHORT = ["Søn", "Man", "Tir", "Ons", "Tor", "Fre", "Lør"];
  var MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
  var MONTHS_SHORT = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];
  var lastOk = null;
  var lastToday = null;
  var lastData = null;
  var calendarErrors = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function api(path, body) {
    var opts = body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {};
    return fetch(path + "?key=" + encodeURIComponent(KEY), opts).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.error || ("HTTP " + r.status));
        return j;
      });
    });
  }

  // ---------- Tema (lys / mørk) ----------
  function isDark() { return document.documentElement.getAttribute("data-theme") === "dark"; }
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var b = $("theme");
    // Knappen viser modusen du bytter TIL.
    b.innerHTML = t === "dark" ? SUN : MOON;
    b.setAttribute("aria-label", t === "dark" ? "Bytt til lys modus" : "Bytt til mørk modus");
    b.setAttribute("title", t === "dark" ? "Lys modus" : "Mørk modus");
    if (lastData) renderWeek(lastData);
  }
  $("theme").addEventListener("click", function () {
    var next = isDark() ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
  });

  // Trykk på klokka: fullskjerm av/på (skjuler Safari-menyene der nettleseren støtter det).
  $("clock").addEventListener("click", function () {
    try {
      var el = document.documentElement;
      var inFs = document.fullscreenElement || document.webkitFullscreenElement;
      if (inFs) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
      else { (el.requestFullscreen || el.webkitRequestFullscreen).call(el); }
    } catch (e) {}
  });

  // ---------- Klokke ----------
  function tick() {
    var d = new Date();
    $("clock").textContent = pad(d.getHours()) + ":" + pad(d.getMinutes());
    var w = WEEKDAYS[d.getDay()];
    $("date").textContent = w.charAt(0).toUpperCase() + w.slice(1) + " " + d.getDate() + ". " + MONTHS[d.getMonth()];
    updateStatus();
    renderBus();
  }

  function updateStatus() {
    var el = $("status");
    if (!lastOk) return;
    var mins = Math.round((Date.now() - lastOk) / 60000);
    if (mins >= 10) {
      el.className = "status err";
      el.textContent = "Ikke oppdatert på " + mins + " min";
    } else if (calendarErrors) {
      el.className = "status err";
      el.textContent = "Klarte ikke å lese " + calendarErrors + (calendarErrors === 1 ? " kalender" : " kalendere");
    } else {
      el.className = "status";
      el.textContent = "";
    }
  }

  // ---------- Ukekalender ----------
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(hex, target, amount) {
    var c = rgb(hex);
    return "rgb(" + Math.round(c[0] + (target - c[0]) * amount) + "," + Math.round(c[1] + (target - c[1]) * amount) + "," +
      Math.round(c[2] + (target - c[2]) * amount) + ")";
  }
  // Tekstfarge som er lett å lese: lysere i mørk modus, litt mørkere i lys modus.
  function tone(hex, dark) { return dark ? mix(hex, 255, 0.4) : mix(hex, 0, 0.18); }
  function textOn(hex) { var c = rgb(hex); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.62 ? "#1b1b1b" : "#ffffff"; }
  function startTime(t) { return String(t).replace("fra ", ""); }

  function renderWeek(data) {
    var dark = isDark();
    var now = Date.now();
    $("weeklbl").textContent = "Uke " + data.weekNumber;
    var html = "";
    for (var i = 0; i < data.days.length; i++) {
      var day = data.days[i];
      var p = day.date.split("-");
      var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
      var isToday = day.date === data.today;
      var isPast = day.date < data.today;
      var showMonth = i === 0 || +p[2] === 1;
      html += '<div class="col' + (isToday ? " today" : "") + (isPast ? " pastday" : "") + '">' +
        '<div class="dh"><div class="dw">' + SHORT[dt.getUTCDay()] + '</div><span class="dn' + (isToday ? " is" : "") + '">' + (+p[2]) + "</span>" +
        (showMonth ? '<span class="dm">' + MONTHS_SHORT[+p[1] - 1] + "</span>" : "") + '</div><div class="evs">';
      for (var j = 0; j < day.events.length; j++) {
        var ev = day.events[j];
        if (!ev.time) {
          html += '<div class="ad" style="background:' + esc(ev.color) + ";color:" + textOn(ev.color) + '">' + esc(ev.title) + "</div>";
        } else {
          var past = ev.endsAt && new Date(ev.endsAt).getTime() < now;
          html += '<div class="tev' + (past ? " past" : "") + '" style="color:' + tone(ev.color, dark) + '">' +
            '<span class="tt">' + esc(ev.time) + '</span><span class="tn">' + esc(ev.title) + "</span>" +
            (ev.location ? '<span class="tl">' + esc(ev.location) + "</span>" : "") + "</div>";
        }
      }
      html += "</div></div>";
    }
    $("week").innerHTML = html;
    var legend = "";
    for (var k = 0; k < data.legend.length; k++) {
      legend += '<span><i class="dot" style="background:' + esc(data.legend[k].color) + '"></i>' + esc(data.legend[k].name) + "</span>";
    }
    $("legend").innerHTML = legend;
  }

  // ---------- Vær ----------
  // Yr-symbolkoder → emoji. Koden kan ha _day/_night/_polartwilight til slutt.
  var ICONS = [
    ["thunder", "⛈️"], ["snow", "❄️"], ["sleet", "🌨️"], ["rainshowers", "🌦️"], ["rain", "🌧️"],
    ["fog", "🌫️"], ["partlycloudy", "⛅"], ["cloudy", "☁️"], ["fair", "🌤️"], ["clearsky", "☀️"]
  ];
  function icon(code) {
    if (!code) return "";
    if (code.indexOf("clearsky_night") === 0) return "🌙";
    for (var i = 0; i < ICONS.length; i++) if (code.indexOf(ICONS[i][0]) !== -1) return ICONS[i][1];
    return "";
  }
  function renderWeather(days, today) {
    var el = $("weather");
    if (!days || !days.length) { el.style.display = "none"; return; }
    var html = "";
    for (var i = 0; i < days.length && i < 7; i++) {
      var w = days[i];
      var p = w.date.split("-");
      var name = w.date === today ? "I dag" : SHORT[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()];
      html += '<div class="wd' + (w.date === today ? " today" : "") + '"><span class="n">' + name + '</span><span class="i">' + icon(w.symbol) + "</span>" +
        '<span class="t">' + (w.max === null ? "" : w.max + "°") + (w.min === null ? "" : "<i>" + w.min + "°</i>") + "</span>" +
        '<span class="p">' + (w.precipitation >= 0.5 ? String(w.precipitation).replace(".", ",") + " mm" : "") + "</span></div>";
    }
    el.innerHTML = html;
    el.style.display = "";
  }

  // ---------- Strømpris ----------
  function kr(n) { return n.toFixed(2).replace(".", ","); }
  function span(h) { return (h < 10 ? "0" : "") + h + "-" + (h + 1 < 10 ? "0" : "") + ((h + 1) % 24 || 24); }
  function renderPower(p) {
    var el = $("power");
    if (!p || !p.today || !p.today.length) { el.style.display = "none"; return; }
    var level = p.now === null ? "" : p.now <= p.avg * 0.95 ? " low" : p.now >= p.avg * 1.05 ? " high" : "";
    var pct = "";
    if (p.changePct !== null && p.changePct !== undefined) {
      pct = '<span class="pct ' + (p.changePct <= 0 ? "down" : "up") + '" title="Mot samme time i går">' +
        (p.changePct > 0 ? "+" : "") + String(p.changePct.toFixed(1)).replace(".", ",") + " %</span>";
    }
    el.innerHTML =
      '<div class="row1"><span class="lbl">Nå</span><span class="now' + level + '">' + (p.now === null ? "–" : kr(p.now)) + "</span>" +
      '<span class="unit">kr/kWh</span>' + pct + "</div>" +
      '<div class="row2">' +
      '<span class="hi">↑ <b>' + kr(p.max.kr) + " kr</b> kl " + span(p.max.hour) + "</span>" +
      '<span class="lo">↓ <b>' + kr(p.min.kr) + " kr</b> kl " + span(p.min.hour) + "</span>" +
      "<span><b>" + kr(p.avg) + " kr</b> snitt</span></div>";
    el.title = "Spotpris " + (p.area === "NO1" ? "Oslo" : p.area) + (p.vatIncluded ? " inkl. mva" : "") + ", uten nettleie";
    el.style.display = "";
  }

  // ---------- Buss ----------
  var busData = null;
  function hhmm(iso) { var d = new Date(iso); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function renderBus() {
    var el = $("bus");
    var b = busData;
    if (!b) { el.style.display = "none"; return; }
    var now = Date.now();
    var rows = "";
    var shown = 0;
    for (var i = 0; i < b.departures.length && shown < BUS_MAX; i++) {
      var d = b.departures[i];
      var exp = new Date(d.expected).getTime();
      if (exp < now - 30000) continue;
      shown++;
      var mins = Math.floor((exp - now) / 60000);
      var delay = Math.round((exp - new Date(d.aimed).getTime()) / 60000);
      var when, sub = "";
      if (d.cancelled) { when = "Innstilt"; }
      else {
        when = mins < 1 ? "nå" : mins <= 15 ? mins + " min" : hhmm(d.expected);
        if (delay >= 2) sub = '<small class="late">plan ' + hhmm(d.aimed) + "</small>";
        else if (mins <= 15 && mins >= 1) sub = "<small>" + hhmm(d.expected) + "</small>";
      }
      rows += '<div class="dep' + (d.cancelled ? " cancelled" : "") + '"><span class="line">' + esc(d.line) + "</span>" +
        '<span class="dest">' + (d.realtime && !d.cancelled ? '<i class="live" title="Sanntid"></i>' : "") + esc(d.destination) + "</span>" +
        '<span class="when">' + esc(when) + sub + "</span></div>";
    }
    if (!rows) rows = '<div class="empty">Ingen avganger de neste timene.</div>';
    el.innerHTML = '<div class="bushead"><h2>Buss</h2><span class="busstop">' + esc(b.stopName) + "</span></div>" + rows;
    el.style.display = "";
    // Vis bare de radene som får plass.
    var deps = el.getElementsByClassName("dep");
    while (deps.length > 1 && el.scrollHeight > el.clientHeight + 1) el.removeChild(deps[deps.length - 1]);
  }

  // ---------- Notater ----------
  function renderNotes(notes) {
    var html = "";
    if (!notes.length) html = '<div class="empty">Ingen notater.</div>';
    for (var i = notes.length - 1; i >= 0; i--) {
      var n = notes[i];
      var d = new Date(n.createdAt);
      html += '<div class="note" data-id="' + esc(n.id) + '">' + esc(n.text) +
        "<small>" + d.getDate() + "." + (d.getMonth() + 1) + "</small></div>";
    }
    $("notes").innerHTML = html;
  }

  function refresh() {
    return api("/skjerm/data").then(function (data) {
      lastOk = Date.now();
      // Ny dag: last siden på nytt (henter også eventuelle nye versjoner av siden).
      if (lastToday && data.today !== lastToday) { location.reload(); return; }
      lastToday = data.today;
      lastData = data;
      calendarErrors = data.calendarErrors || 0;
      renderWeek(data);
      renderNotes(data.notes);
      renderWeather(data.weather, data.today);
      renderPower(data.power);
      renderSignal(data.signal);
      busData = data.bus;
      renderBus();
      updateStatus();
    }).catch(function (err) {
      var el = $("status");
      el.className = "status err";
      el.textContent = "Feil: " + err.message;
    });
  }

  // ---------- Lysknapper ----------
  var signal = null;
  function renderSignal(color) {
    signal = color || null;
    $("frame").className = "frame" + (signal ? " " + signal : "");
    $("signals").className = "signals" + (signal ? " lit" : "");
    var btns = $("signals").getElementsByTagName("button");
    for (var i = 0; i < btns.length; i++) {
      btns[i].className = "sig " + btns[i].getAttribute("data-color") + (btns[i].getAttribute("data-color") === signal ? " on" : "");
    }
  }
  $("signals").addEventListener("click", function (e) {
    var color = e.target && e.target.getAttribute ? e.target.getAttribute("data-color") : null;
    if (!color) return;
    var next = color === signal ? "" : color; // trykk på aktiv knapp igjen = av
    var before = signal;
    renderSignal(next);
    api("/skjerm/signal", { color: next }).catch(function (err) {
      renderSignal(before);
      alert("Kunne ikke lagre: " + err.message);
    });
  });

  $("add").addEventListener("click", function () {
    var text = window.prompt("Nytt notat:");
    if (!text || !text.trim()) return;
    api("/skjerm/notater", { text: text.trim() }).then(function (r) { renderNotes(r.notes); })
      .catch(function (err) { alert("Kunne ikke lagre: " + err.message); });
  });

  $("notes").addEventListener("click", function (e) {
    var el = e.target;
    while (el && el !== this && !el.getAttribute("data-id")) el = el.parentNode;
    if (!el || el === this) return;
    if (!window.confirm("Fjerne dette notatet?")) return;
    api("/skjerm/notater/slett", { id: el.getAttribute("data-id") }).then(function (r) { renderNotes(r.notes); })
      .catch(function (err) { alert("Kunne ikke fjerne: " + err.message); });
  });

  // Hold skjermen våken der nettleseren støtter det (Safari 16.4+).
  function wake() {
    if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request("screen").catch(function () {});
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") { wake(); refresh(); }
  });

  window.addEventListener("resize", function () { renderBus(); });
  applyTheme(isDark() ? "dark" : "light");
  tick();
  setInterval(tick, 10 * 1000);
  refresh();
  setInterval(refresh, REFRESH_MS);
  setTimeout(function () { location.reload(); }, RELOAD_MS);
  wake();
})();
</script>
</body>
</html>
`;
