import { BAR_NAMES, DR, OLD_DR, Q } from "./riddles.js";
import { fitOrder, isOrder, makeOrders, missingFor, shuffle } from "./schedule.js";

const MAX_BARS = Q.length;
const OLD_BARS = 5; // spel från tiden före barlistan
const MAX_SIZE = 20;
const MAX_TEAMS = 60;
const TTL_MS = 48 * 3600 * 1000; // rummet raderas 48 h efter att spelet skapades
const MAX_SOCKETS = 500;             // anslutningar per spel
const MAX_TEAMS_PER_PHONE = 5;
const MSG_BURST = 80, MSG_PER_SEC = 20; // meddelanden per anslutning
const MAX_MSG = 4096, MAX_HOST_MSG = 512 * 1024; // tecken per meddelande
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPH[b % ALPH.length]).join("");
const int = (v, lo, hi) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };

// Minsta antal alkoholdrycker som krävs för att nå en volym (läsk är fri).
const ALC = DR.filter((d) => d[2]), FREE = DR.findIndex((d) => !d[2] && !d[3]), FCL = DR[FREE][1];
const MAXV = 4000, INF = 1e9, minA = new Array(MAXV).fill(INF);
minA[0] = 0;
for (let v = 1; v < MAXV; v++) {
  let m = v >= FCL ? minA[v - FCL] : INF;
  for (const d of ALC) if (v >= d[1]) m = Math.min(m, minA[v - d[1]] + d[2]);
  minA[v] = m;
}
function combo(v) {
  const c = DR.map(() => 0);
  while (v > 0) {
    if (v >= FCL && minA[v - FCL] === minA[v]) { c[FREE]++; v -= FCL; continue; }
    let ok = false;
    for (let i = 0; i < DR.length; i++) {
      const d = DR[i];
      if (d[2] && v >= d[1] && minA[v - d[1]] + d[2] === minA[v]) { c[i]++; v -= d[1]; ok = true; break; }
    }
    if (!ok) break;
  }
  return c.map((n, i) => (n ? `${n} ${DR[i][0].toLowerCase()} ${DR[i][1]} cl` : "")).filter(Boolean).join(", ");
}
function draw(n, b) {
  const pool = Q[b].map((_, i) => i);
  for (let t = 0; t < 2000; t++) {
    const p = pool.slice();
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const pick = p.slice(0, n);
    if (minA[pick.reduce((s, i) => s + Q[b][i][1], 0)] <= n) return pick;
  }
  return Q[b].map((_, i) => i).slice(0, n);
}
function migrateCnt(c) {
  const map = Array.isArray(c) && OLD_DR[c.length];
  if (!map) return c;
  const n = DR.map(() => 0);
  c.forEach((v, i) => { n[map[i]] = v; });
  return n;
}
const seq = (n) => Array.from({ length: n }, (_, i) => i);
const oldNames = () => seq(OLD_BARS).map((i) => `Bar ${i + 1}`);
function migrate(g) {
  if (!g.names) {
    g.names = oldNames(); g.n = OLD_BARS; g.started = true;
    for (const t of g.teams) t.order = seq(OLD_BARS);
  }
  if (g.picked === undefined) g.picked = g.started ? seq(g.n) : null;
  // Sista baren där alla lag möts. Spel som redan hade startat före ändringen spelas utan.
  if (g.fin === undefined) { g.fin = !g.started; g.finalPick = null; }
  for (const t of g.teams) for (const B of t.bars) { B.cnt = migrateCnt(B.cnt); B.draft = migrateCnt(B.draft); }
}
// Namn på barer: 1–8 stycken, alla olika. Ger null om listan inte duger.
function cleanNames(list) {
  if (!Array.isArray(list) || !list.length || list.length > MAX_BARS) return null;
  const n = list.map((x) => (typeof x === "string" ? x.trim().slice(0, 30) : ""));
  return n.every(Boolean) && new Set(n.map((x) => x.toLowerCase())).size === n.length ? n : null;
}
const fits = new Map();
function missingMemo(T, N) {
  if (N < 1) return 0;
  const k = `${T}x${N}`;
  if (!fits.has(k)) fits.set(k, missingFor(T, N));
  return fits.get(k);
}
// Bygger om ett återställt spel från grunden. Bara kända fält av rätt typ följer med, allt annat kastas.
function cleanTeams(list, N, started, fin) {
  const bad = () => { throw new Error("Ogiltig säkerhetskopia"); };
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const counts = (c) => (Array.isArray(c) && c.length === DR.length && c.every((v) => isInt(v, 0, 60)) ? c.slice() : bad());
  if (!Array.isArray(list) || list.length > MAX_TEAMS) bad();
  const ids = new Set();
  const teams = list.map((t) => {
    if (!t || typeof t.id !== "string" || !/^[A-Z0-9]{8}$/.test(t.id) || ids.has(t.id)) bad();
    ids.add(t.id);
    const name = typeof t.name === "string" ? t.name.trim().slice(0, 30) : "";
    if (!name || !isInt(t.size, 1, MAX_SIZE) || !Array.isArray(t.bars) || t.bars.length !== N) bad();
    const old = Array.isArray(t.members) ? t.members : [];
    const members = Array.from({ length: t.size }, (_, i) => (typeof old[i] === "string" && old[i].trim().slice(0, 24)) || `Person ${i + 1}`);
    const bars = t.bars.map((B, b) => {
      if (!B || !isInt(B.n, 1, MAX_SIZE) || !Array.isArray(B.q) || B.q.length !== B.n) bad();
      if (!B.q.every((i) => isInt(i, 0, Q[b].length - 1)) || new Set(B.q).size !== B.n) bad();
      const ovr = B.ovr || 0;
      if (!isInt(ovr, -20, 20)) bad();
      const up = migrateCnt(B.draft);
      return { n: B.n, q: B.q.slice(), cnt: counts(migrateCnt(B.cnt)), draft: up ? counts(up) : null, done: B.done === true, kreativ: B.kreativ === true, ovr, shown: B.shown === true };
    });
    const order = !started ? null : isOrder(t.order, N) && (!fin || t.order[N - 1] === N - 1) ? t.order.slice() : t.order === undefined && !fin ? seq(N) : bad();
    return { id: t.id, name, size: t.size, members, bars, order };
  });
  return teams;
}
const newBar = (n, b) => ({ n, q: draw(n, b), cnt: DR.map(() => 0), done: false, kreativ: false, ovr: 0 });
const par = (B, b) => B.q.reduce((s, i) => s + Q[b][i][1], 0);
const tot = (B) => B.cnt.reduce((s, n, i) => s + n * DR[i][1], 0);
function slag(B, b) {
  if (!B.done) return null;
  const dev = Math.abs(tot(B) - par(B, b)) / B.n;
  let s = dev === 0 ? -1 : Math.ceil(dev / 5) - 1;
  if (B.kreativ) s -= 2;
  return s + (B.ovr || 0);
}
const total = (t) => t.bars.reduce((s, B, b) => s + (slag(B, b) ?? 0), 0);

// Gränser per besökare. Höga nog för att alla på en bar delar samma wifi-adress.
async function limited(rl, req) {
  if (!rl) return false;
  const { success } = await rl.limit({ key: req.headers.get("cf-connecting-ip") || "lokal" });
  return !success;
}
const tooMany = () => new Response("För många försök. Vänta en minut.", { status: 429, headers: { "Retry-After": "60" } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/create" && req.method === "POST") {
      if (await limited(env.CREATE_LIMIT, req)) return tooMany();
      for (let i = 0; i < 5; i++) {
        const code = rnd(6), key = rnd(20);
        const stub = env.GAME.get(env.GAME.idFromName(code));
        const r = await stub.fetch("https://do/init", { method: "POST", body: JSON.stringify({ code, key }) });
        if (r.ok) return Response.json({ code, key });
      }
      return new Response("Kunde inte skapa spel", { status: 500 });
    }
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{6})$/);
    if (m) {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Kräver WebSocket", { status: 426 });
      if (await limited(env.CONNECT_LIMIT, req)) return tooMany();
      return env.GAME.get(env.GAME.idFromName(m[1])).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

export class Game {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = null;
    this.rate = new WeakMap();
    ctx.blockConcurrencyWhile(async () => { this.g = (await ctx.storage.get("g")) || null; if (this.g) migrate(this.g); });
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/init") {
      if (this.g) return new Response("Finns redan", { status: 409 });
      const { code, key } = await req.json();
      this.g = { code, key, teams: [], reveal: false, created: Date.now(), names: BAR_NAMES.slice(), n: BAR_NAMES.length, started: false, picked: null, fin: true, finalPick: null };
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
      return new Response("ok");
    }
    const [client, server] = Object.values(new WebSocketPair());
    if (!this.g) { server.accept(); server.close(4404, "Spelet finns inte"); return new Response(null, { status: 101, webSocket: client }); }
    if (this.ctx.getWebSockets().filter((w) => w.readyState === 1).length >= MAX_SOCKETS) return new Response("Spelet är fullt", { status: 503 });
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: "guest", team: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
    this.g = null;
    for (const ws of this.ctx.getWebSockets()) try { ws.close(4404, "Spelet har avslutats"); } catch {}
  }

  // Facit som en gång visats för ett lag ligger kvar, även om nya lag tillkommer.
  markShown() {
    const ts = this.g.teams;
    if (!this.g.started) return;
    for (let b = 0; b < this.g.n; b++) if (ts.every((t) => t.bars[b].done)) for (const t of ts) t.bars[b].shown = true;
  }
  async save() { this.markShown(); await this.ctx.storage.put("g", this.g); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch {} }
  broadcast() { for (const ws of this.ctx.getWebSockets()) this.send(ws, this.view(ws.deserializeAttachment() || {})); }

  // Svara när telefonen stänger, så att gamla anslutningar inte ligger kvar.
  webSocketClose(ws) { try { ws.close(1000); } catch {} }

  // Sant om anslutningen skickar för mycket. Telefonen ansluter igen av sig själv.
  flooding(ws) {
    const now = Date.now(), r = this.rate.get(ws) || { n: MSG_BURST, at: now };
    r.n = Math.min(MSG_BURST, r.n + ((now - r.at) / 1000) * MSG_PER_SEC) - 1;
    r.at = now;
    this.rate.set(ws, r);
    return r.n < 0;
  }

  async webSocketMessage(ws, raw) {
    const host = (ws.deserializeAttachment() || {}).role === "host";
    if (typeof raw !== "string" || raw.length > (host ? MAX_HOST_MSG : MAX_MSG) || this.flooding(ws)) {
      try { ws.close(1008, "För många eller för stora meddelanden"); } catch {}
      return;
    }
    if (!this.g) { try { ws.close(4404, "Spelet finns inte"); } catch {} return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;
    const a = ws.deserializeAttachment() || { role: "guest", team: null };
    if (m.t === "hello") {
      if (m.key) { if (m.key !== this.g.key) return this.send(ws, { t: "err", msg: "Fel värdnyckel", fatal: true }); a.role = "host"; }
      if (m.team && this.team(m.team)) a.team = m.team;
      ws.serializeAttachment(a);
      return this.send(ws, this.view(a));
    }
    let r;
    try { r = a.role === "host" ? this.hostAct(m) : this.guestAct(m, a, ws); } catch (e) { r = { err: "Något gick fel" }; }
    if (r && r.err) return this.send(ws, { t: "err", msg: r.err });
    if (r && r.draft) { await this.save(); return this.sendDraft(r, m); }
    if (r) { await this.save(); this.broadcast(); }
  }

  // Påbörjad beställning skickas bara till lagets egna telefoner, inte till hela rummet.
  sendDraft(r, m) {
    const msg = { t: "draft", team: r.team, bar: r.bar, cnt: r.draft, id: String(m.id || "").slice(0, 16), s: int(m.s, 0, 1e9) };
    for (const x of this.ctx.getWebSockets()) {
      const xa = x.deserializeAttachment() || {};
      if (xa.role !== "host" && xa.team === r.team) this.send(x, msg);
    }
  }

  team(id) { return this.g.teams.find((t) => t.id === id); }

  cleanMembers(list) {
    if (!Array.isArray(list)) return null;
    const m = list.map((x) => String(x || "").trim().slice(0, 24)).filter(Boolean).slice(0, MAX_SIZE);
    return m.length ? m : null;
  }
  addTeam(name, members) {
    name = String(name || "").trim().slice(0, 30);
    if (!name) return { err: "Ange ett lagnamn" };
    if (this.g.teams.length >= MAX_TEAMS) return { err: "För många lag" };
    if (this.g.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return { err: "Lagnamnet är upptaget" };
    members = this.cleanMembers(members);
    if (!members) return { err: "Lägg till minst en person" };
    const size = members.length;
    const g = this.g;
    const rot = this.rot(), order = !g.started ? null : rot ? fitOrder(g.teams.map((x) => x.order.slice(0, rot)), rot) : [];
    if (order && g.fin) order.push(g.n - 1);
    const t = { id: rnd(8), name, size, members, bars: seq(g.n).map((b) => newBar(size, b)), order };
    this.g.teams.push(t);
    return t;
  }
  rot() { return this.g.fin ? this.g.n - 1 : this.g.n; } // barer där lagen roterar
  // Rundan laget är i (0 = första) och baren det är på. Är allt klart är båda lika med antalet barer.
  leg(t) { const i = t.order ? t.order.findIndex((b) => !t.bars[b].done) : 0; return i < 0 ? this.g.n : i; }
  cur(t) { if (!t.order) return -1; const i = this.leg(t); return i < this.g.n ? t.order[i] : this.g.n; }

  guestAct(m, a, ws) {
    if (m.t === "createTeam") {
      if ((a.made || 0) >= MAX_TEAMS_PER_PHONE) return { err: "Den här telefonen har skapat för många lag" };
      const t = this.addTeam(m.name, m.members);
      if (t.err) return t;
      a.made = (a.made || 0) + 1;
      a.team = t.id; ws.serializeAttachment(a);
      return true;
    }
    if (m.t === "join") {
      if (m.team != null && !this.team(m.team)) return { err: "Laget finns inte" };
      a.team = m.team; ws.serializeAttachment(a);
      this.send(ws, this.view(a));
      return false;
    }
    const t = this.team(a.team);
    if (!t) return { err: "Välj ett lag först" };
    if (m.t === "members") {
      const mem = this.cleanMembers(m.members);
      if (!mem || mem.length !== t.size) return { err: `Laget ska ha ${t.size} namn. Be arrangören ändra antalet.` };
      t.members = mem; return true;
    }
    if (!this.g.started) return { err: "Spelet har inte startat än" };
    const b = int(m.bar, 0, this.g.n - 1), B = t.bars[b];
    if (b !== this.cur(t)) return { err: B.done ? "Beställningen är redan lagd" : "Den baren är inte öppen" };
    if (m.t === "draft") {
      B.draft = B.draft || DR.map(() => 0);
      B.draft[int(m.i, 0, DR.length - 1)] = int(m.n, 0, 60);
      return { draft: B.draft, team: t.id, bar: b };
    }
    if (m.t === "order") {
      if (!Array.isArray(m.cnt) || m.cnt.length !== DR.length) return { err: "Ogiltig beställning" };
      const cnt = m.cnt.map((v) => int(v, 0, 60));
      const tmp = { cnt };
      if (tot(tmp) <= 0) return { err: "Beställningen är tom" };
      B.cnt = cnt; B.done = true; B.draft = null;
      return true;
    }
    return false;
  }

  hostAct(m) {
    const g = this.g;
    if (m.t === "createTeam") { const t = this.addTeam(m.name, m.members); return t.err ? t : true; }
    if (m.t === "reveal") { g.reveal = !!m.on; return true; }
    if (m.t === "restore") {
      const s = m.g;
      if (!s || !Array.isArray(s.teams)) return { err: "Ogiltig säkerhetskopia" };
      const old = s.names === undefined, names = old ? oldNames() : cleanNames(s.names);
      const n = old ? OLD_BARS : s.n, started = old || s.started === true;
      if (!names || !Number.isInteger(n) || n < 1 || n > names.length) return { err: "Ogiltig säkerhetskopia" };
      const fin = old ? false : s.fin === true, finalPick = s.finalPick ?? null;
      if (finalPick !== null && !(Number.isInteger(finalPick) && finalPick >= 0 && finalPick < names.length)) return { err: "Ogiltig säkerhetskopia" };
      const picked = !started ? null : s.picked === undefined ? seq(n) : s.picked;
      if (picked && !(Array.isArray(picked) && picked.length === n && new Set(picked).size === n && picked.every((i) => Number.isInteger(i) && i >= 0 && i < names.length))) return { err: "Ogiltig säkerhetskopia" };
      try { g.teams = cleanTeams(s.teams, n, started, fin); } catch { return { err: "Ogiltig säkerhetskopia" }; }
      Object.assign(g, { names, n, started, picked, fin, finalPick, reveal: s.reveal === true });
      return true;
    }
    // Återställer ett lag. Alla andra lag lämnas orörda.
    if (m.t === "restoreTeam") {
      let t;
      try { [t] = cleanTeams([m.g], g.n, g.started, g.fin); } catch { return { err: "Ogiltig säkerhetskopia" }; }
      const i = g.teams.findIndex((x) => x.id === t.id), others = g.teams.filter((x) => x.id !== t.id);
      if (i < 0 && g.teams.length >= MAX_TEAMS) return { err: "För många lag" };
      if (others.some((x) => x.name.toLowerCase() === t.name.toLowerCase())) t.name = `${t.name.slice(0, 17)} (återställt)`;
      t.bars.forEach((B, b) => { if (others.some((x) => x.bars[b].kreativ)) B.kreativ = false; }); // en per bar
      if (i < 0) g.teams.push(t); else g.teams[i] = t;
      return true;
    }
    const clear = (B) => { B.cnt = DR.map(() => 0); B.done = false; B.kreativ = false; B.ovr = 0; B.shown = false; B.draft = null; };
    if (m.t === "resetAll") { for (const x of g.teams) x.bars.forEach(clear); return true; }
    if (m.t === "clearTeams") { g.teams = []; g.started = false; g.picked = null; return true; }
    // Barlistan. Efter start går det bara att byta namn.
    if (m.t === "bars") {
      const names = cleanNames(m.names);
      if (!names) return { err: "Varje bar behöver ett eget namn" };
      if (g.started && names.length !== g.names.length) return { err: "Efter start går det bara att byta namn" };
      g.names = names;
      if (!g.started) {
        g.finalPick = m.final === null || m.final === undefined ? null : int(m.final, 0, names.length - 1);
        g.n = int(m.n, 1, names.length);
        for (const t of g.teams) t.bars = seq(g.n).map((b) => t.bars[b] || newBar(t.size, b));
      }
      return true;
    }
    if (m.t === "start") {
      if (g.started) return { err: "Spelet har redan startat" };
      if (!g.teams.length) return { err: "Det finns inga lag än" };
      // De första barerna slumpas ur listan och lagen roterar mellan dem. Sist möts alla lag på samma bar.
      const rot = this.rot(), fp = g.fin ? g.finalPick : null;
      const pool = shuffle(seq(g.names.length).filter((i) => i !== fp));
      g.picked = pool.slice(0, rot).sort((x, y) => x - y);
      if (g.fin) g.picked.push(fp ?? pool[rot]);
      const orders = makeOrders(g.teams.length, rot);
      g.teams.forEach((t, i) => { t.order = g.fin ? [...orders[i], g.n - 1] : orders[i]; t.bars.forEach(clear); });
      g.started = true;
      return true;
    }
    // Sista baren. Före start ett önskemål, efter start byts den direkt. En bar som redan ingår byter plats med den sista.
    if (m.t === "final") {
      if (!g.fin) return { err: "Det här spelet har ingen gemensam sista bar" };
      const i = m.bar === null ? null : int(m.bar, 0, g.names.length - 1);
      if (!g.started) { g.finalPick = i; return true; }
      if (i === null) return { err: "Välj en bar" };
      const j = g.picked.indexOf(i), last = g.n - 1;
      if (j >= 0) [g.picked[j], g.picked[last]] = [g.picked[last], g.picked[j]];
      else g.picked[last] = i;
      return true;
    }
    if (m.t === "unstart") {
      if (g.teams.some((t) => t.bars.some((B) => B.done))) return { err: "Ett lag har redan beställt" };
      for (const t of g.teams) { t.order = null; t.bars.forEach(clear); }
      g.started = false;
      g.picked = null;
      return true;
    }
    const t = this.team(m.team);
    if (!t) return { err: "Laget finns inte" };
    if (m.t === "resetTeam") { t.bars.forEach(clear); return true; }
    if (m.t === "delTeam") { g.teams = g.teams.filter((x) => x !== t); return true; }
    if (m.t === "rename") {
      const name = String(m.name || "").trim().slice(0, 30);
      if (!name) return { err: "Ange ett lagnamn" };
      t.name = name; return true;
    }
    if (m.t === "members") {
      const mem = this.cleanMembers(m.members);
      if (!mem) return { err: "Lägg till minst en person" };
      const resize = mem.length !== t.size;
      t.members = mem; t.size = mem.length;
      if (resize) t.bars = t.bars.map((B, b) => (B.done ? B : newBar(t.size, b)));
      return true;
    }
    if (m.t === "setSize") {
      t.size = int(m.size, 1, MAX_SIZE);
      const old = t.members || [];
      t.members = Array.from({ length: t.size }, (_, i) => old[i] || `Person ${i + 1}`);
      t.bars = t.bars.map((B, b) => (B.done ? B : newBar(t.size, b)));
      return true;
    }
    if (!g.started) return { err: "Starta spelet först" };
    const b = int(m.bar, 0, g.n - 1), B = t.bars[b];
    if (m.t === "redraw") { if (B.done) return { err: "Baren är redan klar" }; t.bars[b] = newBar(t.size, b); return true; }
    if (m.t === "reopen") { B.done = false; B.shown = false; return true; }
    if (m.t === "setDone") { if (tot(B) <= 0) return { err: "Beställningen är tom" }; B.done = true; B.draft = null; return true; }
    if (m.t === "resetBar") { clear(B); return true; }
    if (m.t === "ovrStep") { B.ovr = int((B.ovr || 0) + Number(m.d), -20, 20); return true; }
    if (m.t === "cnt") { const i = int(m.i, 0, DR.length - 1); B.cnt[i] = int(B.cnt[i] + Number(m.d), 0, 60); return true; }
    if (m.t === "kreativ") {
      for (const x of g.teams) if (m.on && x.bars[b]) x.bars[b].kreativ = false; // en per bar
      B.kreativ = !!m.on; return true;
    }
    if (m.t === "ovr") { B.ovr = int(m.v, -20, 20); return true; }
    return false;
  }

  view(a) {
    const g = this.g, host = a.role === "host";
    const teams = g.teams.map((t) => {
      const cur = this.cur(t), leg = this.leg(t), own = host || t.id === a.team;
      const members = t.members && t.members.length === t.size ? t.members : Array.from({ length: t.size }, (_, i) => `Person ${i + 1}`);
      const base = { id: t.id, name: t.name, size: t.size, members, cur, leg, order: t.order, total: total(t), slag: t.bars.map((B, b) => slag(B, b)) };
      if (!own) return base;
      base.bars = t.bars.map((B, b) => {
        const open = host || B.done || b === cur || (g.reveal && g.started);
        const show = host || (g.reveal && g.started) || (B.done && B.shown);
        const o = { n: B.n, done: B.done, cnt: B.cnt, total: tot(B), kreativ: B.kreativ, ovr: B.ovr, slag: slag(B, b) };
        if (b === cur) o.draft = B.draft || null;
        if (open) o.qs = B.q.map((i) => Q[b][i][0]);
        if (show) { o.facit = B.q.map((i) => Q[b][i][1]); o.par = par(B, b); }
        if (host) o.combo = combo(par(B, b));
        return o;
      });
      return base;
    });
    const v = { t: "state", role: a.role, team: a.team, code: g.code, reveal: g.reveal, started: g.started, bars: g.n, names: g.picked ? g.picked.map((i) => g.names[i]) : [], fin: g.fin, dr: DR, teams };
    if (host) {
      v.raw = { teams: g.teams, reveal: g.reveal, names: g.names, n: g.n, started: g.started, picked: g.picked, fin: g.fin, finalPick: g.finalPick };
      // Före start: hur många gånger ett lag skulle sakna ett nytt lag att möta, för varje antal barer.
      if (!g.started) v.miss = g.names.map((_, i) => missingMemo(g.teams.length, g.fin ? i : i + 1));
    }
    return v;
  }
}
