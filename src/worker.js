import { DR, OLD_DR, Q } from "./riddles.js";

const BARS = 5;
const MAX_SIZE = 20;
const MAX_TEAMS = 60;
const TTL_MS = 48 * 3600 * 1000; // rummet raderas 48 h efter att spelet skapades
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
function migrate(teams) {
  const up = (c) => {
    const map = Array.isArray(c) && OLD_DR[c.length];
    if (!map) return c;
    const n = DR.map(() => 0);
    c.forEach((v, i) => { n[map[i]] = v; });
    return n;
  };
  for (const t of teams) for (const B of t.bars) { B.cnt = up(B.cnt); B.draft = up(B.draft); }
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/create" && req.method === "POST") {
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
      return env.GAME.get(env.GAME.idFromName(m[1])).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};

export class Game {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = null;
    ctx.blockConcurrencyWhile(async () => { this.g = (await ctx.storage.get("g")) || null; if (this.g) migrate(this.g.teams); });
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/init") {
      if (this.g) return new Response("Finns redan", { status: 409 });
      const { code, key } = await req.json();
      this.g = { code, key, teams: [], reveal: false, created: Date.now() };
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + TTL_MS);
      return new Response("ok");
    }
    const [client, server] = Object.values(new WebSocketPair());
    if (!this.g) { server.accept(); server.close(4404, "Spelet finns inte"); return new Response(null, { status: 101, webSocket: client }); }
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
    for (let b = 0; b < BARS; b++) if (ts.every((t) => t.bars[b].done)) for (const t of ts) t.bars[b].shown = true;
  }
  async save() { this.markShown(); await this.ctx.storage.put("g", this.g); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch {} }
  broadcast() { for (const ws of this.ctx.getWebSockets()) this.send(ws, this.view(ws.deserializeAttachment() || {})); }

  async webSocketMessage(ws, raw) {
    if (!this.g) { try { ws.close(4404, "Spelet finns inte"); } catch {} return; }
    let m; try { m = JSON.parse(raw); } catch { return; }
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
    const t = { id: rnd(8), name, size, members, bars: Array.from({ length: BARS }, (_, b) => newBar(size, b)) };
    this.g.teams.push(t);
    return t;
  }
  cur(t) { const i = t.bars.findIndex((B) => !B.done); return i < 0 ? BARS : i; }

  guestAct(m, a, ws) {
    if (m.t === "createTeam") {
      const t = this.addTeam(m.name, m.members);
      if (t.err) return t;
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
    const b = int(m.bar, 0, BARS - 1), B = t.bars[b];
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
      g.teams = migrate(s.teams); g.reveal = !!s.reveal;
      return true;
    }
    const clear = (B) => { B.cnt = DR.map(() => 0); B.done = false; B.kreativ = false; B.ovr = 0; B.shown = false; B.draft = null; };
    if (m.t === "resetAll") { for (const x of g.teams) x.bars.forEach(clear); return true; }
    if (m.t === "clearTeams") { g.teams = []; return true; }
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
    const b = int(m.bar, 0, BARS - 1), B = t.bars[b];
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
      const cur = this.cur(t), own = host || t.id === a.team;
      const members = t.members && t.members.length === t.size ? t.members : Array.from({ length: t.size }, (_, i) => `Person ${i + 1}`);
      const base = { id: t.id, name: t.name, size: t.size, members, cur, total: total(t), slag: t.bars.map((B, b) => slag(B, b)) };
      if (!own) return base;
      base.bars = t.bars.map((B, b) => {
        const open = host || b <= cur || g.reveal;
        const show = host || g.reveal || (B.done && B.shown);
        const o = { n: B.n, done: B.done, cnt: B.cnt, total: tot(B), kreativ: B.kreativ, ovr: B.ovr, slag: slag(B, b) };
        if (b === cur) o.draft = B.draft || null;
        if (open) o.qs = B.q.map((i) => Q[b][i][0]);
        if (show) { o.facit = B.q.map((i) => Q[b][i][1]); o.par = par(B, b); }
        if (host) o.combo = combo(par(B, b));
        return o;
      });
      return base;
    });
    const v = { t: "state", role: a.role, team: a.team, code: g.code, reveal: g.reveal, bars: BARS, dr: DR, teams };
    if (host) v.raw = { teams: g.teams, reveal: g.reveal };
    return v;
  }
}
