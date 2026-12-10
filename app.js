import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import QRCode from "https://esm.sh/qrcode@1.5.4";
import confetti from "https://esm.sh/canvas-confetti@1.9.3";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
import { PHRASES } from "./phrases.js";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById("app");
const params = new URLSearchParams(location.search);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PALETTE = ["#ff4f1f", "#2445ff", "#1f9d55", "#e5243b", "#8a3ffc", "#ff9f1c", "#00a6a6", "#d4458f", "#5b4636", "#7a9a01"];
const colorFor = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973; return PALETTE[h % PALETTE.length]; };
const RACERS = ["🏎️", "🚀", "🐆", "🦖", "🛸", "🐎", "🦄", "🐢", "🛵", "🐉", "🦅", "🏄"];
const racerFor = (id) => { let h = 7; for (const c of String(id)) h = (h * 17 + c.charCodeAt(0)) % 9973; return RACERS[h % RACERS.length]; };
let audioCtx = null;
function beep(freq = 440, dur = 0.15, delay = 0, type = "square", vol = 0.08) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + delay;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, i === 3 ? 0.5 : 0.14, i * 0.14, "triangle", 0.12));
const REACTIONS = ["🔥", "👏", "😂", "😱", "💀", "🚀", "❤️", "🐢"];
function floatEmoji(emoji) {
  if (!REACTIONS.includes(emoji)) return;
  const el = document.createElement("div");
  el.className = "float-emoji";
  el.textContent = emoji;
  el.style.left = 5 + Math.random() * 90 + "vw";
  el.style.animationDuration = 2.5 + Math.random() * 1.5 + "s";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}
/* ---------- Cinemáticas (pantalla completa) ---------- */
function cinematic({ kind = "round", kicker = "", title = "", sub = "", ms = 2200 }) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = `cine cine-${kind}`;
    el.innerHTML = `
      <div class="cine-bar top"></div><div class="cine-bar bottom"></div>
      ${kind === "champion" ? '<div class="cine-rays"></div>' : ""}
      <div class="cine-content">
        ${kicker ? `<div class="cine-kicker">${kicker}</div>` : ""}
        <div class="cine-title" data-text="${esc(title)}">${esc(title)}</div>
        ${sub ? `<div class="cine-sub">${sub}</div>` : ""}
      </div>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add("out"), ms - 450);
    setTimeout(() => { el.remove(); resolve(); }, ms);
  });
}
function celebrate(big = false) {
  const end = Date.now() + (big ? 2500 : 900);
  const colors = ["#ff4f1f", "#2445ff", "#ffd23f", "#161412"];
  (function frame() {
    confetti({ particleCount: big ? 7 : 4, angle: 60, spread: 70, origin: { x: 0 }, colors });
    confetti({ particleCount: big ? 7 : 4, angle: 120, spread: 70, origin: { x: 1 }, colors });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

async function ensureUser() {
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user;
  const { data: d, error } = await sb.auth.signInAnonymously();
  if (error) throw new Error("No se pudo iniciar sesión anónima: " + error.message);
  return d.user;
}

function randomCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
}

function showError(e) {
  console.error(e);
  app.innerHTML = `<div class="card"><h2 class="err">Algo falló</h2><p>${esc(e.message || e)}</p><button onclick="location.href='/'">Volver</button></div>`;
}

/* ---------------- Landing ---------------- */
function renderLanding() {
  app.innerHTML = `
    <section class="hero">
      <div class="keys"><kbd>T</kbd><kbd>E</kbd><kbd>C</kbd><kbd>L</kbd><kbd>A</kbd></div>
      <h1>Duelo de <span>Teclas</span></h1>
      <p>Una frase. Toda la sala escribiendo al mismo tiempo. Gana quien llegue primero sin errores.</p>
      <p class="tag">Hecho en Santiago · Supabase Builder Day 2026</p>
    </section>
    <section class="choices">
      <div class="card stack">
        <h2>Pantalla grande</h2>
        <p>Crea una sala, proyecta el QR y deja que la gente se una desde el celular.</p>
        <button id="create">Crear sala</button>
      </div>
      <div class="card stack">
        <h2>Jugar</h2>
        <input id="code" placeholder="Código de sala" maxlength="4" autocapitalize="characters" />
        <button id="join" class="secondary">Unirme</button>
      </div>
    </section>
    <section class="card stack records" style="max-width:760px;margin:16px auto 0">
      <h2>Récords del evento</h2>
      <div class="podium" id="records"><p>Cargando…</p></div>
    </section>`;
  loadRecords();
  document.getElementById("create").onclick = createRoom;
  document.getElementById("join").onclick = () => {
    const c = document.getElementById("code").value.trim().toUpperCase();
    if (c.length === 4) location.href = `?sala=${c}`;
  };
}

async function loadRecords() {
  const el = document.getElementById("records");
  const { data, error } = await sb.from("results").select("name,wpm,ms").order("wpm", { ascending: false }).limit(5);
  if (!el) return;
  if (error || !data?.length) { el.innerHTML = "<p>Todavía no hay récords. El primero que termine se queda con el puesto.</p>"; return; }
  const medals = ["1º", "2º", "3º"];
  el.innerHTML = data.map((r, i) => `<div class="pos"><span>${medals[i] || i + 1 + "º"}</span><span>${esc(r.name)}</span><span>${r.wpm} ppm</span></div>`).join("");
}

async function createRoom() {
  try {
    const user = await ensureUser();
    for (let i = 0; i < 5; i++) {
      const code = randomCode();
      const { error } = await sb.from("rooms").insert({ code, host_id: user.id });
      if (!error) { location.href = `?host=${code}`; return; }
      if (error.code !== "23505") throw error;
    }
    throw new Error("No se pudo crear la sala, intenta de nuevo.");
  } catch (e) { showError(e); }
}

/* ---------------- Host (pantalla grande) ---------------- */
async function renderHost(code) {
  const user = await ensureUser();
  let { data: room, error } = await sb.from("rooms").select("*").eq("code", code).single();
  if (error) throw new Error("La sala " + code + " no existe.");
  if (room.host_id !== user.id) throw new Error("Esta pantalla solo la puede controlar quien creó la sala.");

  const players = new Map(); // id -> {name, progress, ms, wpm}
  let lastEliminated = [];
  let ghost = null;        // {name, ms, wpm, trace, total}
  let ghostRaf = null;
  let recordBroken = null; // {name, wpm, ms}
  function ghostProgress(elapsed) {
    if (!ghost) return 0;
    if (elapsed >= ghost.ms) return 1;
    let chars = 0;
    for (const [t, c] of ghost.trace) { if (t <= elapsed) chars = c; else break; }
    return Math.min(chars / ghost.total, 1);
  }
  function runGhost() {
    cancelAnimationFrame(ghostRaf);
    const lane = document.getElementById("ghostlane");
    if (!ghost || !lane) return;
    const t0 = performance.now();
    const bar = lane.querySelector(".bar"), racer = lane.querySelector(".racer"), stat = lane.querySelector(".stat");
    const step = () => {
      if (!document.body.contains(lane)) return;
      const el = performance.now() - t0;
      const pct = Math.round(ghostProgress(el) * 100) + "%";
      bar.style.width = pct; racer.style.left = pct;
      if (el >= ghost.ms) { stat.textContent = "🏁 " + ghost.wpm + " ppm"; lane.classList.add("done"); return; }
      stat.textContent = pct;
      ghostRaf = requestAnimationFrame(step);
    };
    step();
  }
  const ghostLaneHtml = () => ghost ? `
      <div class="lane ghost" id="ghostlane">
        <div class="name">Fantasma de ${esc(ghost.name)}</div>
        <div class="track"><div class="bar" style="width:0%"></div><span class="racer" style="left:0%">👻</span></div>
        <div class="stat">${ghost.wpm} ppm</div>
      </div>` : "";
  const isOut = (id) => room.mode === "eliminacion" && (room.eliminated || []).includes(id);
  const active = () => [...players.entries()].filter(([id]) => !isOut(id));
  const joinUrl = `${location.origin}${location.pathname}?sala=${code}`;
  let roundTimer = null;

  app.innerHTML = `
    <div class="host-grid">
      <aside class="card stack">
        <div class="qr"><canvas id="qr"></canvas></div>
        <div style="text-align:center">
          <p style="margin:0">Código de sala</p>
          <div class="code">${esc(code)}</div>
          <p class="url">${esc(joinUrl)}</p>
        </div>
        <div class="chips" id="count"></div>
        <button class="secondary" id="home">← Inicio</button>
      </aside>
      <section class="card stack" id="stage"></section>
    </div>`;
  QRCode.toCanvas(document.getElementById("qr"), joinUrl, { width: 520, margin: 1 });

  const stage = document.getElementById("stage");
  document.getElementById("home").onclick = () => {
    if (room.status === "playing" && !confirm("Hay una ronda en curso. ¿Salir al inicio?")) return;
    location.href = location.pathname;
  };

  async function loadPlayers() {
    const { data } = await sb.from("players").select("id,name").eq("room", code);
    for (const p of data || []) if (!players.has(p.id)) players.set(p.id, { name: p.name, progress: 0 });
  }
  await loadPlayers();

  let lastCount = -1;
  function drawCount() {
    if (players.size === lastCount) return;
    lastCount = players.size;
    document.getElementById("count").innerHTML = `<span class="chip">${players.size} ${players.size === 1 ? "jugador" : "jugadores"}</span>`;
  }

  function controlsHtml(label, showLobby = false) {
    const elim = room.mode === "eliminacion";
    return `
      <div class="controls">
        <input id="custom" maxlength="200" placeholder="Frase personalizada (opcional)" value="${esc(customPhrase)}" />
        <div class="row">
          <button id="start" ${active().length ? "" : "disabled"}>${label} →</button>
          <button class="secondary" id="mode">${elim ? "Eliminación: activada" : "Eliminación: desactivada"}</button>
          ${elim && (room.eliminated || []).length ? '<button class="secondary" id="reset">Revivir a todos</button>' : ""}
          ${showLobby ? '<button class="secondary" id="tolobby">← Volver al lobby</button>' : ""}
        </div>
      </div>`;
  }
  function bindControls() {
    const c = document.getElementById("custom");
    if (c) c.oninput = () => (customPhrase = c.value);
    document.getElementById("start").onclick = startRound;
    document.getElementById("mode").onclick = async () => {
      const mode = room.mode === "eliminacion" ? "normal" : "eliminacion";
      const { data } = await sb.from("rooms").update({ mode, eliminated: [] }).eq("code", code).select().single();
      if (data) room = data;
      room.status === "done" && room.round ? drawResults(false) : drawLobby();
    };
    const tl = document.getElementById("tolobby");
    if (tl) tl.onclick = () => drawLobby();
    const r = document.getElementById("reset");
    if (r) r.onclick = async () => {
      const { data } = await sb.from("rooms").update({ eliminated: [] }).eq("code", code).select().single();
      if (data) room = data;
      lastEliminated = [];
      drawLobby();
    };
  }
  let customPhrase = "";

  function drawLobby() {
    drawCount();
    const names = [...players.entries()].map(([id, p]) => `<span class="chip ${isOut(id) ? "out" : ""}">${esc(p.name)}</span>`).join("");
    stage.innerHTML = `
      <h2>${room.round === 0 ? "Esperando jugadores…" : "Ronda " + room.round + " terminada"}</h2>
      <div class="attract"><span id="attract"></span><span class="caret">▌</span></div>
      <p>Escanea el QR, escribe tu nombre y espera la cuenta regresiva. ${room.mode === "eliminacion" ? "<b>Modo eliminación:</b> el último de cada ronda queda fuera." : ""}</p>
      <div class="chips">${names || '<span class="chip">Nadie todavía</span>'}</div>
      ${controlsHtml("Empezar ronda " + (room.round + 1))}`;
    bindControls();
    startAttract();
  }

  function sortedPlayers() {
    return active().sort((a, b) => {
      const A = a[1], B = b[1];
      if (A.ms && B.ms) return A.ms - B.ms;
      if (A.ms) return -1;
      if (B.ms) return 1;
      return (B.progress || 0) - (A.progress || 0);
    });
  }
  const laneStat = (p) => (p.wpm ? p.wpm + " ppm" : p.live ? p.live + " ppm" : Math.round((p.progress || 0) * 100) + "%");
  function lanesHtml() {
    return sortedPlayers().map(([id, p]) => `
      <div class="lane ${p.ms ? "done" : ""}" data-id="${id}">
        <div class="name"><span class="dot" style="background:${colorFor(id)};color:${colorFor(id)}"></span>${esc(p.name)}</div>
        <div class="track"><div class="bar" style="--c:${colorFor(id)};width:${Math.round((p.progress || 0) * 100)}%"></div><span class="racer" style="left:${Math.round((p.progress || 0) * 100)}%">${racerFor(id)}</span></div>
        <div class="stat">${laneStat(p)}</div>
      </div>`).join("");
  }
  let laneKey = "";

  let raceDrawPending = false;
  function drawRace() {
    if (raceDrawPending) return;
    raceDrawPending = true;
    requestAnimationFrame(() => {
      raceDrawPending = false;
      if (room.status !== "playing") return;
      drawCount();
      const lanes = document.getElementById("lanes");
      if (!lanes) return;
      const list = sortedPlayers();
      const key = list.map(([id, p]) => id + (p.ms ? "!" : "")).join(",");
      if (key !== laneKey) { laneKey = key; lanes.innerHTML = lanesHtml(); return; }
      for (const [id, p] of list) {
        const el = lanes.querySelector(`[data-id="${id}"]`);
        if (!el) continue;
        el.querySelector(".bar").style.width = Math.round((p.progress || 0) * 100) + "%";
        el.querySelector(".racer").style.left = Math.round((p.progress || 0) * 100) + "%";
        el.querySelector(".stat").textContent = laneStat(p);
      }
    });
  }

  function drawResults(party = true) {
    drawCount();
    const elim = room.mode === "eliminacion";
    const alive = active();
    if (elim && alive.length === 1 && players.size > 1) {
      const [, champ] = alive[0];
      stage.innerHTML = `
        <div class="champion">
          <div class="crown">👑</div>
          <h2>¡${esc(champ.name)} es el campeón!</h2>
          <p>Sobrevivió a ${room.round} rondas de eliminación.</p>
        </div>
        ${controlsHtml("Nuevo torneo", true)}`;
      bindControls();
      document.getElementById("start").onclick = async () => {
        const { data } = await sb.from("rooms").update({ eliminated: [] }).eq("code", code).select().single();
        if (data) room = data;
        startRound();
      };
      if (party) { celebrate(true); fanfare(); setTimeout(fanfare, 700); }
      return;
    }
    const finished = [...players.values()].filter((p) => p.ms).sort((a, b) => a.ms - b.ms);
    const medals = ["1º", "2º", "3º"];
    const outNames = lastEliminated.map((id) => players.get(id)?.name).filter(Boolean);
    stage.innerHTML = `
      <h2>Resultados · ronda ${room.round}</h2>
      <p class="phrase-big" style="font-size:1.1rem;color:var(--muted)">“${esc(room.phrase)}”</p>
      <div class="podium">${finished.map((p, i) => `
        <div class="pos"><span>${medals[i] || i + 1 + "º"}</span><span>${esc(p.name)}</span><span>${p.wpm} ppm · ${(p.ms / 1000).toFixed(1)}s${p.acc != null ? " · " + p.acc + "% precisión" : ""}</span></div>`).join("") || "<p>Nadie alcanzó a terminar.</p>"}
      </div>
      ${ghost ? `<div class="ghost-note">${recordBroken
        ? `<b>${esc(recordBroken.name)}</b> rompió el récord. Ahora el fantasma es suyo.`
        : `Nadie le ganó al fantasma de <b>${esc(ghost.name)}</b> (${ghost.wpm} ppm).`}</div>` : ""}
      ${elim && outNames.length ? `<div class="eliminated">Eliminado: <b>${outNames.map(esc).join(", ")}</b> · quedan ${alive.length}</div>` : ""}
      <div id="tourney"></div>
      ${controlsHtml("Otra ronda", true)}`;
    bindControls();
    if (party && finished.length) { celebrate(true); fanfare(); }
    drawTourney();
  }

  async function resultsCinematics() {
    const winner = [...players.values()].filter((p) => p.ms).sort((a, b) => a.ms - b.ms)[0];
    const alive = active();
    const isChampion = room.mode === "eliminacion" && alive.length === 1 && players.size > 1;
    if (isChampion) {
      fanfare();
      await cinematic({ kind: "champion", kicker: "CAMPEÓN DEL TORNEO", title: alive[0][1].name, sub: `Sobrevivió a ${room.round} rondas`, ms: 3200 });
      return;
    }
    if (recordBroken) {
      fanfare();
      celebrate(true);
      await cinematic({ kind: "champion", kicker: "NUEVO RÉCORD", title: recordBroken.name,
        sub: `Le ganó al fantasma de ${esc(ghost.name)} · ${recordBroken.wpm} ppm vs ${ghost.wpm} ppm`, ms: 3000 });
    } else if (winner) {
      beep(988, 0.12); beep(1319, 0.3, 0.12);
      await cinematic({ kind: "winner", kicker: `GANADOR · RONDA ${room.round}`, title: winner.name, sub: `${winner.wpm} ppm · ${(winner.ms / 1000).toFixed(1)}s`, ms: 2000 });
    }
    const outNames = lastEliminated.map((id) => players.get(id)?.name).filter(Boolean);
    if (outNames.length) {
      beep(110, 0.6, 0, "sawtooth", 0.1); beep(82, 0.8, 0.2, "sawtooth", 0.1);
      await cinematic({ kind: "elim", kicker: "ELIMINADO", title: outNames.join(", "), sub: `Quedan ${alive.length}`, ms: 2300 });
    }
  }

  /* Modo espera: texto que se escribe solo en el lobby */
  let attractTimer = null;
  function stopAttract() { clearTimeout(attractTimer); attractTimer = null; }
  function startAttract() {
    stopAttract();
    const lines = ["escanea el QR", "escribe tu nombre", "espera la cuenta regresiva", "y escribe más rápido que el resto"];
    let li = 0, ci = 0, del = false;
    const tick = () => {
      const el = document.getElementById("attract");
      if (!el) return stopAttract();
      const line = [...lines[li]];
      ci += del ? -1 : 1;
      el.textContent = line.slice(0, ci).join("");
      let wait = del ? 25 : 70 + Math.random() * 60;
      if (!del && ci >= line.length) { del = true; wait = 1400; }
      if (del && ci <= 0) { del = false; li = (li + 1) % lines.length; wait = 300; }
      attractTimer = setTimeout(tick, wait);
    };
    tick();
  }

  async function drawTourney() {
    if (room.round < 2) return;
    const { data } = await sb.from("results").select("round,player_id,name,ms").eq("room", code);
    const el = document.getElementById("tourney");
    if (!el || !data?.length) return;
    const POINTS = [10, 8, 6, 4];
    const byRound = {};
    for (const r of data) (byRound[r.round] ||= []).push(r);
    const total = new Map();
    for (const list of Object.values(byRound)) {
      list.sort((a, b) => a.ms - b.ms).forEach((r, i) => {
        const t = total.get(r.player_id) || { name: r.name, pts: 0 };
        t.pts += POINTS[i] ?? 2;
        total.set(r.player_id, t);
      });
    }
    const top = [...total.values()].sort((a, b) => b.pts - a.pts).slice(0, 5);
    el.innerHTML = `<h2 style="margin-top:8px">Tabla del torneo · ${room.round} rondas</h2>
      <div class="chips">${top.map((t, i) => `<span class="chip">${i === 0 ? "★ " : ""}${esc(t.name)} · <b>${t.pts} pts</b></span>`).join("")}</div>`;
  }

  let starting = false;
  async function startRound() {
    if (starting) return;
    starting = true;
    try { await doStartRound(); } finally { starting = false; }
  }
  async function doStartRound() {
    for (const p of players.values()) { p.progress = 0; p.ms = null; p.wpm = null; p.live = null; p.acc = null; }
    let phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)];
    if (phrase === room.phrase) phrase = PHRASES[(PHRASES.indexOf(phrase) + 1) % PHRASES.length];
    const custom = customPhrase.trim().replace(/\s+/g, " ");
    if (custom.length >= 5) { phrase = custom; customPhrase = ""; }
    lastEliminated = [];
    recordBroken = null;
    ghost = null;
    {
      const { data: best } = await sb.from("results").select("name,ms,wpm,trace")
        .eq("phrase", phrase).not("trace", "is", null).order("ms", { ascending: true }).limit(1).maybeSingle();
      if (best && Array.isArray(best.trace) && best.trace.length) ghost = { ...best, total: phrase.length };
    }
    stopAttract();
    beep(220, 0.35, 0, "sawtooth", 0.06); beep(330, 0.5, 0.25, "sawtooth", 0.06);
    await cinematic({
      kind: "round",
      kicker: room.mode === "eliminacion" ? `MODO ELIMINACIÓN · QUEDAN ${active().length}` : "DUELO DE TECLAS",
      title: `RONDA ${room.round + 1}`,
      sub: ghost
        ? `Récord a vencer: <b>${esc(ghost.name)}</b> · ${ghost.wpm} ppm`
        : `${active().length} jugadores. Que gane el más rápido.`,
    });
    const { data, error } = await sb.from("rooms")
      .update({ status: "playing", round: room.round + 1, phrase, started_at: new Date().toISOString() })
      .eq("code", code).select().single();
    if (error) return showError(error);
    room = data;
    for (let n = 3; n > 0; n--) {
      stage.innerHTML = `<p class="countdown">${n}</p>`;
      beep(440, 0.18);
      await sleep(1000);
    }
    beep(880, 0.4);
    stage.innerHTML = `
      <div class="row" style="justify-content:space-between"><h2>Ronda ${room.round}</h2><span class="chip" id="timer">60 s</span></div>
      <p class="phrase-big">${esc(room.phrase)}</p>
      ${ghostLaneHtml()}
      <div id="lanes">${(laneKey = "", lanesHtml())}</div>
      <div class="row"><button class="secondary" id="end">Terminar ronda</button></div>`;
    document.getElementById("end").onclick = endRound;
    runGhost();
    let left = 60;
    clearInterval(roundTimer);
    roundTimer = setInterval(() => {
      left--;
      const t = document.getElementById("timer");
      if (t) t.textContent = left + " s";
      if (left <= 0) endRound();
    }, 1000);
  }

  async function endRound() {
    clearInterval(roundTimer);
    if (room.status !== "playing") return;
    room.status = "ending";
    cancelAnimationFrame(ghostRaf);
    const update = { status: "done" };
    if (room.mode === "eliminacion") {
      const alive = active();
      const notDone = alive.filter(([, p]) => !p.ms).map(([id]) => id);
      const slowest = alive.filter(([, p]) => p.ms).sort((a, b) => b[1].ms - a[1].ms)[0];
      let out = notDone.length ? notDone : slowest ? [slowest[0]] : [];
      if (out.length >= alive.length) out = []; // si nadie terminó, nadie queda fuera
      lastEliminated = out;
      update.eliminated = [...(room.eliminated || []), ...out];
    }
    const { data } = await sb.from("rooms").update(update).eq("code", code).select().single();
    if (data) room = data;
    await resultsCinematics();
    drawResults();
  }

  function maybeAllDone() {
    const alive = active();
    if (room.status === "playing" && alive.length && alive.every(([, p]) => p.ms)) {
      setTimeout(endRound, 1500);
    }
  }

  sb.channel(`db-${code}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "players", filter: `room=eq.${code}` }, ({ new: p }) => {
      if (!players.has(p.id)) players.set(p.id, { name: p.name, progress: 0 });
      room.status === "playing" ? drawRace() : room.status === "done" ? drawCount() : drawLobby();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "results", filter: `room=eq.${code}` }, ({ new: r }) => {
      if (r.round !== room.round) return;
      const p = players.get(r.player_id) || { name: r.name };
      Object.assign(p, { progress: 1, ms: r.ms, wpm: r.wpm, acc: r.accuracy });
      if (ghost && r.ms < ghost.ms && (!recordBroken || r.ms < recordBroken.ms)) recordBroken = { name: r.name, wpm: r.wpm, ms: r.ms };
      beep(1320, 0.12, 0, "sine", 0.1);
      players.set(r.player_id, p);
      drawRace();
      maybeAllDone();
    })
    .subscribe();

  sb.channel(`race-${code}`)
    .on("broadcast", { event: "progress" }, ({ payload }) => {
      const p = players.get(payload.id);
      if (!p || p.ms || payload.round !== room.round) return;
      p.progress = payload.p;
      if (payload.w) p.live = payload.w;
      drawRace();
    })
    .on("broadcast", { event: "react" }, ({ payload }) => floatEmoji(payload?.e))
    .subscribe();

  if (room.status === "playing") await endRound();
  else drawLobby();
}

/* ---------------- Player (celular) ---------------- */
async function renderPlayer(code) {
  const user = await ensureUser();
  const { data: roomData, error } = await sb.from("rooms").select("*").eq("code", code).single();
  if (error) throw new Error("La sala " + code + " no existe.");
  let room = roomData;

  let { data: me } = await sb.from("players").select("*").eq("id", user.id).eq("room", code).maybeSingle();

  if (!me) {
    const saved = localStorage.getItem("duelo-name") || "";
    app.innerHTML = `
      <div class="card stack" style="max-width:480px;margin:10vh auto">
        <h1 style="font-size:2rem">Duelo de <span>Teclas</span></h1>
        <p>Sala <b class="code" style="font-size:1.4rem">${esc(code)}</b></p>
        <input id="name" placeholder="Tu nombre" maxlength="20" value="${esc(saved)}" />
        <button id="go">Entrar</button>
        <a class="exit" href="${location.pathname}" style="text-align:center">← Volver al inicio</a>
        <p class="err" id="msg"></p>
      </div>`;
    await new Promise((resolve) => {
      document.getElementById("go").onclick = async () => {
        const name = document.getElementById("name").value.trim();
        if (!name) return;
        localStorage.setItem("duelo-name", name);
        const { data, error } = await sb.from("players").upsert({ id: user.id, room: code, name }).select().single();
        if (error) { document.getElementById("msg").textContent = error.message; return; }
        me = data;
        resolve();
      };
    });
  }

  const race = sb.channel(`race-${code}`);
  race.subscribe();
  let playedRound = 0;

  let lastReact = 0;
  function waiting(msg, extra = "") {
    app.innerHTML = `
      <div class="card stack" style="max-width:640px;margin:8vh auto;text-align:center">
        <div class="row" style="justify-content:space-between"><span>Jugando como <b>${esc(me.name)}</b> · sala ${esc(code)}</span><a class="exit" href="${location.pathname}">Salir</a></div>
        <p class="big-msg">${msg}</p>
        ${extra}
        <div class="react-bar">
          <p style="margin:0">Manda una reacción a la pantalla grande</p>
          <div class="row" style="justify-content:center">${REACTIONS.map((e) => `<button class="react" data-e="${e}">${e}</button>`).join("")}</div>
        </div>
      </div>`;
    app.querySelectorAll(".react").forEach((b) => (b.onclick = () => {
      const now = Date.now();
      if (now - lastReact < 350) return;
      lastReact = now;
      race.send({ type: "broadcast", event: "react", payload: { e: b.dataset.e } });
      floatEmoji(b.dataset.e);
    }));
  }
  const amOut = () => room.mode === "eliminacion" && (room.eliminated || []).includes(user.id);

  async function play() {
    playedRound = room.round;
    const round = room.round;
    const phrase = room.phrase;
    for (let n = 3; n > 0; n--) {
      waiting(`<span class="countdown" style="font-size:7rem">${n}</span>`);
      await sleep(1000);
    }
    app.innerHTML = `
      <div class="card stack" style="max-width:760px;margin:4vh auto">
        <div class="row" style="justify-content:space-between"><b><span class="dot" style="display:inline-block;background:${colorFor(user.id)};color:${colorFor(user.id)}"></span> ${esc(me.name)}</b><span class="combo" id="combo"></span><span class="chip" id="pct">0%</span></div>
        <div class="progress-mini"><div id="pbar"></div></div>
        <div class="typing" id="text"></div>
        <input id="in" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="¡Escribe aquí!" />
      </div>`;
    const textEl = document.getElementById("text");
    const input = document.getElementById("in");
    input.focus();
    input.addEventListener("paste", (e) => e.preventDefault());
    input.addEventListener("drop", (e) => e.preventDefault());
    const t0 = performance.now();
    let lastSent = 0;
    let finished = false;
    let prevLen = 0, streak = 0, keys = 0, errors = 0;
    const trace = [[0, 0]];
    let lastOk = 0;
    const card = textEl.parentElement;

    const draw = (typed) => {
      let ok = 0;
      while (ok < typed.length && typed[ok] === phrase[ok]) ok++;
      const html = [...phrase].map((ch, i) => {
        const c = esc(ch);
        if (i < ok) return `<span class="ok">${c}</span>`;
        if (i < typed.length) return `<span class="bad">${ch === " " ? "&nbsp;" : c}</span>`;
        if (i === typed.length) return `<span class="cur">${c}</span>`;
        return `<span class="todo">${c}</span>`;
      }).join("");
      textEl.innerHTML = html;
      return ok;
    };
    draw("");

    input.addEventListener("input", async () => {
      if (finished) return;
      if (room.round !== round || room.status !== "playing") return;
      const typed = input.value;
      const ok = draw(typed);
      const p = ok / phrase.length;
      document.getElementById("pct").textContent = Math.round(p * 100) + "%";
      document.getElementById("pbar").style.width = p * 100 + "%";
      if (typed.length > prevLen) {
        keys++;
        if (ok < typed.length) {
          errors++;
          streak = 0;
          card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
          if (navigator.vibrate) navigator.vibrate(40);
        } else streak++;
      }
      prevLen = typed.length;
      const combo = document.getElementById("combo");
      combo.textContent = streak >= 10 ? `🔥 x${streak}` : "";
      if (streak && streak % 10 === 0) { combo.classList.remove("hot"); void combo.offsetWidth; combo.classList.add("hot"); }
      const now = performance.now();
      if (ok !== lastOk && trace.length < 390) { trace.push([Math.round(now - t0), ok]); lastOk = ok; }
      if (now - lastSent > 200 || ok === phrase.length) {
        lastSent = now;
        const w = Math.round((ok / 5) / ((now - t0) / 60000)) || 0;
        race.send({ type: "broadcast", event: "progress", payload: { id: user.id, p, round, w: Math.min(w, 300) } });
      }
      if (ok === phrase.length) {
        finished = true;
        const ms = Math.round(now - t0);
        const wpm = Math.round((phrase.length / 5) / (ms / 60000));
        input.disabled = true;
        const accuracy = Math.max(0, Math.min(100, Math.round((100 * (keys - errors)) / Math.max(keys, 1))));
        const { error } = await sb.from("results").insert({ room: code, round, player_id: user.id, name: me.name, ms, wpm, accuracy, phrase, trace });
        if (error) { waiting(`<span class="err">No se guardó tu resultado: ${esc(error.message)}</span>`); return; }
        celebrate();
        waiting(`¡Terminaste!<br><b>${wpm} ppm</b> · ${(ms / 1000).toFixed(1)} s · ${accuracy}% precisión<br><small>Mira la pantalla grande</small>`,
          `<button class="secondary" id="share">Compartir mi resultado</button>`);
        document.getElementById("share").onclick = async () => {
          const text = `Escribí a ${wpm} ppm con ${accuracy}% de precisión en Duelo de Teclas. ¿Me ganas?`;
          const url = location.origin;
          try {
            if (navigator.share) await navigator.share({ title: "Duelo de Teclas", text, url });
            else { await navigator.clipboard.writeText(text + " " + url); document.getElementById("share").textContent = "Copiado"; }
          } catch {}
        };
      }
    });
  }

  function onRoom() {
    if (amOut()) {
      if (!document.querySelector(".spectator") || room.status === "playing") {
        playedRound = room.round;
        waiting(`<span class="spectator">Quedaste eliminado</span><br><small>Ahora eres público. Manda reacciones.</small>`);
      }
      return;
    }
    if (room.status === "playing" && room.round !== playedRound) {
      // Si entré a mitad de una ronda, espero la siguiente
      const age = Date.now() - new Date(room.started_at).getTime();
      if (age < 10000) play();
      else { playedRound = room.round; waiting("Hay una ronda en curso. Entras en la siguiente."); }
    } else if (room.status === "done" && room.round === playedRound) {
      // si seguía escribiendo, se acabó el tiempo; si terminó, se mantiene su resultado
      if (document.getElementById("in")) waiting("Se acabó el tiempo. Mira la pantalla grande.");
      else if (document.querySelector(".spectator")) waiting("Estás de vuelta. Espera la siguiente ronda.");
    } else if (room.status !== "playing") {
      waiting("Listo, estás dentro. Espera a que empiece la ronda.");
    }
  }

  sb.channel(`room-${code}-${user.id}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `code=eq.${code}` }, ({ new: r }) => {
      room = r;
      onRoom();
    })
    .subscribe();

  if (room.status === "playing") { playedRound = room.round; waiting("Hay una ronda en curso. Entras en la siguiente."); }
  else onRoom();
}

/* ---------------- Router ---------------- */
(async () => {
  try {
    if (params.get("host")) await renderHost(params.get("host").toUpperCase());
    else if (params.get("sala")) await renderPlayer(params.get("sala").toUpperCase());
    else renderLanding();
  } catch (e) { showError(e); }
})();
