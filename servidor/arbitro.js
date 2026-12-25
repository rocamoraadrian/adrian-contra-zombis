"use strict";
/* COPIA de src/81_arbitro.js hecha por tools/build.js: no se edita aquí. */
/* =====================================================================
   ÁRBITRO DEL DUELO: vidas, marcador, tiempo y apariciones
   No dibuja nada ni toca la página: el mismo archivo funciona dentro del
   juego (contra el bot o con el móvil de anfitrión) y en el servidor Node.
   tools/build.js lo copia a servidor/arbitro.js: se edita SOLO aquí.
   ===================================================================== */
// Mismo orden que ARMAS. d: daño al cuerpo · cab: multiplica en la cabeza · cad: segundos entre tiros · a0/a1: metros en que empieza y acaba de perder fuerza · min: fuerza que conserva
var DUELO_ARMAS = [
  { id: "pistola", d: 27, cab: 1.7, cad: 0.26, a0: 14, a1: 34, min: 0.6, n: 1 }, { id: "fusil", d: 19, cab: 1.5, cad: 0.095, a0: 24, a1: 55, min: 0.7, n: 1 }, { id: "escopeta", d: 12, cab: 1.25, cad: 0.72, a0: 99, a1: 99, min: 1, n: 8, m: 1.35 },
  { id: "granada", ex: 130, r: 5.4, cad: 0.8, tope: 2 }, { id: "ametralladora", d: 11, cab: 1.25, cad: 0.055, a0: 18, a1: 45, min: 0.65, n: 1 }, { id: "francotirador", d: 88, cab: 2.5, cad: 1.05, a0: 99, a1: 99, min: 1, n: 1 },
  { id: "lanzallamas", d: 4, cab: 1, cad: 0.045, a0: 99, a1: 99, min: 1, n: 1, cono: 0.75, lejos: 12 }, { id: "lanzacohetes", ex: 135, r: 5, cad: 1, tope: 4 }, { id: "electrica", d: 30, cab: 1, cad: 0.36, a0: 99, a1: 99, min: 1, n: 1, cono: 0.35, lejos: 28 }, { id: "laser", d: 4.6, cab: 1.2, cad: 0.05, a0: 99, a1: 99, min: 1, n: 1 },
  { id: "ak", d: 24, cab: 1.5, cad: 0.115, a0: 22, a1: 50, min: 0.7, n: 1 }, { id: "subfusil", d: 14, cab: 1.35, cad: 0.066, a0: 10, a1: 30, min: 0.5, n: 1 }, { id: "ligera", d: 19, cab: 1.4, cad: 0.092, a0: 24, a1: 55, min: 0.7, n: 1 }
];
var DUELO_VIDA = 100, DUELO_CHALECO = 150, DUELO_REAPARECE = 3, DUELO_PROTEGE = 1.6, DUELO_MITAD = 36, DUELO_BARRIL = { ex: 105, r: 4.6 };
function arbNum(v, a, b, d) { v = +v; return v === v && v !== Infinity && v !== -Infinity ? Math.min(b, Math.max(a, v)) : d || 0; }
function arbR(v, d) { var f = Math.pow(10, d); return Math.round(v * f) / f; }
// op: { car (1 = carrera de armas: los cohetes no se acaban), mapa, meta (eliminaciones), tiempo (segundos), salidas: [[x, z, rumbo], ...] } · enviar(slot, mensaje) hace llegar un mensaje a un jugador
// aTodos(mensaje, menos), si se da, manda de una vez el mismo mensaje a todos menos a uno. Vale para 2 jugadores o para todos contra todos
function crearArbitro(op, enviar, aTodos) {
  var meta = arbNum(op.meta, 1, 100, 10) | 0, total = arbNum(op.tiempo, 30, 3600, 300), G = {}, fase = "espera", t = total, cuenta = 0, oro = false, reloj = 0, envio = 0, esperaT = 0, barriles = {};
  var salidas = (Array.isArray(op.salidas) ? op.salidas : []).slice(0, 40).filter(function (s) { return Array.isArray(s); }).map(function (s) { return [arbNum(s[0], -DUELO_MITAD, DUELO_MITAD), arbNum(s[1], -DUELO_MITAD, DUELO_MITAD), arbNum(s[2], -7, 7)]; }); if (!salidas.length) salidas = [[0, 14, 0], [0, -14, 3.14]];
  function cada(f) { for (var s in G) f(G[s], +s); }
  function todos(m, menos) { if (aTodos) { aTodos(m, menos === undefined ? -1 : menos); return; } cada(function (j, s) { if (s !== menos) enviar(s, m); }); }
  function lugar(yo) { // el sitio más alejado de los rivales, con algo de azar
    var mejor = salidas[0], mp = -1e9; salidas.forEach(function (s) { var cerca = 60; cada(function (j) { if (j !== yo && j.vivo) cerca = Math.min(cerca, Math.sqrt((j.x - s[0]) * (j.x - s[0]) + (j.z - s[1]) * (j.z - s[1]))); }); if (yo.ult === s) cerca -= 12; var p = Math.min(cerca, 34) + Math.random() * 9; if (p > mp) { mp = p; mejor = s; } }); yo.ult = mejor; return mejor;
  }
  function aparece(j, s) { var p = lugar(j); j.x = p[0]; j.z = p[1]; j.y = 0; j.yaw = p[2]; j.vida = DUELO_VIDA; j.vivo = true; j.prot = DUELO_PROTEGE; j.golpeT = 9; j.hist = []; j.proy = []; j.usado = {}; j.saltos = 0; j.posT = reloj; todos({ k: "r", s: s, x: arbR(p[0], 2), z: arbR(p[1], 2), r: arbR(p[2], 2) }); }
  function estado() {
    var L = []; cada(function (j, s) { L.push([s, Math.ceil(j.vida), j.bajas, j.muertes, j.vivo ? 1 : 0, arbR(j.x, 2), arbR(j.z, 2), arbR(j.y, 2), arbR(j.yaw, 2), arbR(j.pitch, 2), j.arma, j.asp, j.corre, j.agacha, arbR(Math.max(0, j.rT), 1), j.prot > 0 ? 1 : 0, j.acc]); });
    return { k: "e", f: fase, t: arbR(fase === "cuenta" ? cuenta : Math.max(0, t), 1), o: oro ? 1 : 0, j: L };
  }
  function tabla() { var L = []; cada(function (j, s) { L.push({ s: s, nombre: j.nombre, bajas: j.bajas, muertes: j.muertes, dano: Math.round(j.dano), cabezas: j.cabezas }); }); return L.sort(function (a, b) { return b.bajas - a.bajas || a.muertes - b.muertes; }); }
  function acabar(motivo, ganador) { if (fase === "fin") return; var L = tabla(); if (ganador === undefined) ganador = L.length > 1 && L[0].bajas === L[1].bajas ? -1 : L.length ? L[0].s : -1; fase = "fin"; todos(estado()); todos({ k: "f", g: ganador, m: motivo, t: L, d: arbR(total - Math.max(0, t), 0) }); }
  function danar(de, a, d, arma, cab) { // de y a son números de jugador
    var j = G[a], q = G[de]; if (!j || !j.vivo || fase !== "juego" || j.prot > 0 && de !== a || !(d > 0)) return; d = Math.min(d, j.vida); j.vida -= d; j.golpeT = 0; if (q && de !== a) q.dano += d;
    enviar(a, { k: "g", d: arbR(d, 1), v: Math.ceil(j.vida), x: q ? arbR(q.x, 1) : arbR(j.x, 1), z: q ? arbR(q.z, 1) : arbR(j.z, 1) }); if (de !== a && q) enviar(de, { k: "h", s: a, d: arbR(d, 1), c: cab ? 1 : 0 });
    if (j.vida > 0.01) return; j.vida = 0; j.vivo = false; j.muertes++; j.racha = 0; j.rT = DUELO_REAPARECE; if (q && de !== a) { q.bajas++; q.racha++; if (cab) q.cabezas++; if (q.racha === 5 && q.vivo) q.vida = Math.min(DUELO_CHALECO, q.vida + 50); } else j.bajas = Math.max(0, j.bajas - 1);
    todos({ k: "b", de: de, a: a, w: arma, c: cab ? 1 : 0, r: q && de !== a ? q.racha : 0 }); if (q && de !== a && (oro || q.bajas >= meta)) acabar(oro ? "oro" : "meta", de);
  }
  function mirar(j, m) { // posición que manda cada jugador, con control de velocidad
    var p = m.p; if (!Array.isArray(p) || !j.vivo || fase === "cuenta" || fase === "fin") { if (Array.isArray(p) && fase === "cuenta") { j.yaw = arbNum(p[3], -7, 7); j.pitch = arbNum(p[4], -1.6, 1.6); } return; }
    var x = arbNum(p[0], -DUELO_MITAD, DUELO_MITAD, j.x), z = arbNum(p[1], -DUELO_MITAD, DUELO_MITAD, j.z), dt = Math.min(1, reloj - j.posT), d = Math.sqrt((x - j.x) * (x - j.x) + (z - j.z) * (z - j.z)); if (d > 2.2 + dt * 12) { if (++j.saltos < 25) { if (j.saltos % 6 === 1) return "vuelve"; return; } } j.saltos = 0;
    j.posT = reloj; j.x = x; j.z = z; j.y = arbNum(p[2], -2, 9); j.yaw = arbNum(p[3], -7, 7); j.pitch = arbNum(p[4], -1.6, 1.6); j.arma = arbNum(m.a, 0, DUELO_ARMAS.length - 1) | 0; j.asp = arbNum(m.s, 0, 20) | 0; j.corre = m.c ? 1 : 0; j.agacha = m.g ? 1 : 0; j.acc = arbNum(m.q, 0, 262143) | 0; j.hist.push([reloj, x, z]); while (j.hist.length > 20) j.hist.shift();
  }
  function disparo(j, s, m) {
    var w = DUELO_ARMAS[m.a | 0], D = m.d; if (!w || !j.vivo || fase !== "juego" || !Array.isArray(D)) return; var dx = arbNum(D[0], -1, 1), dy = arbNum(D[1], -1, 1), dz = arbNum(D[2], -1, 1), l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 0.5) return; dx /= l; dy /= l; dz /= l;
    var c = j.cubo[w.id] || (j.cubo[w.id] = { t: reloj, n: 8 }); c.n = Math.min(8, c.n + (reloj - c.t) / (w.cad * 0.88)); c.t = reloj; if (c.n < 1) return; c.n--; // más rápido de lo que permite el arma: no cuenta
    if (w.tope && op.car) j.proy.push({ w: w, t: reloj }); else if (w.tope) { if ((j.usado[w.id] | 0) >= w.tope) return; j.usado[w.id] = (j.usado[w.id] | 0) + 1; j.proy.push({ w: w, t: reloj }); } j.prot = 0; j.arma = m.a | 0;
    todos({ k: "d", s: s, a: m.a | 0, d: [arbR(dx, 3), arbR(dy, 3), arbR(dz, 3)], n: arbNum(m.n, 0, 1e6) | 0, q: m.q ? 1 : 0 }, s); if (w.tope || !Array.isArray(m.g)) return;
    var suma = {}; m.g.slice(0, w.n).forEach(function (g) {
      if (!Array.isArray(g)) return; var a = g[0] | 0, v = G[a]; if (!v || a === s || !v.vivo) return; var L = v.hist.length ? v.hist : [[0, v.x, v.z]], ok = false, dist = 99, h = Math.sqrt(dx * dx + dz * dz) || 1;
      for (var i = L.length - 1; i >= 0 && !ok; i--) { if (reloj - L[i][0] > 0.9 && i < L.length - 1) break; var ex = L[i][1] - j.x, ez = L[i][2] - j.z, q = Math.sqrt(ex * ex + ez * ez), av = (ex * dx + ez * dz) / h, la = Math.abs(ex * dz - ez * dx) / h; dist = q; if (w.cono ? q < 1.6 || av > 0 && la < av * w.cono + 1.2 : q < 1.8 || av > 0 && la < 1.5 + q * 0.03) ok = true; } // ¿apuntaba de verdad hacia donde estaba?
      if (!ok || dist > (w.lejos || 92)) return; var f = w.m ? arbNum(g[2], 0, w.m, 1) : 1 - (1 - w.min) * arbNum((dist - w.a0) / Math.max(1, w.a1 - w.a0), 0, 1), S = suma[a] || (suma[a] = { d: 0, c: 0, n: 0 }); S.d += w.d * f * (g[1] ? w.cab : 1) * (m.q ? 0.92 : 1); S.n++; if (g[1]) S.c++;
    }); for (var k in suma) danar(s, +k, suma[k].d, m.a | 0, suma[k].c > suma[k].n / 2);
  }
  function explota(j, s, m) { // granada, cohete o barril de quien lo ha disparado
    var P = m.p, w = null; if (fase !== "juego" || !Array.isArray(P)) return; if (m.b !== undefined) { var b = m.b | 0; if (barriles[b]) return; barriles[b] = 1; w = DUELO_BARRIL; } else { for (var i = 0; i < j.proy.length; i++) if (DUELO_ARMAS[m.a | 0] === j.proy[i].w && reloj - j.proy[i].t < 9) { w = j.proy[i].w; j.proy.splice(i, 1); break; } } if (!w) return;
    var x = arbNum(P[0], -40, 40), y = arbNum(P[1], 0, 30), z = arbNum(P[2], -40, 40), ve = Array.isArray(m.v) ? m.v : []; todos({ k: "x", s: s, p: [arbR(x, 1), arbR(y, 1), arbR(z, 1)], r: w.r, b: m.b === undefined ? -1 : m.b | 0 }, s);
    cada(function (v, a) { if (!v.vivo) return; var d = Math.sqrt((v.x - x) * (v.x - x) + (v.z - z) * (v.z - z) + (v.y + 0.9 - y) * (v.y + 0.9 - y)); if (d >= w.r) return; danar(s, a, w.ex * (1 - 0.8 * d / w.r) * (ve.indexOf(a) >= 0 ? 1 : 0.3) * (a === s ? 0.55 : 1), m.b === undefined ? m.a | 0 : -1, false); });
  }
  return {
    entrar: function (s, nombre) { if (!G[s]) G[s] = { nombre: String(nombre || "Jugador").slice(0, 14), x: 0, z: 0, y: 0, yaw: 0, pitch: 0, vida: DUELO_VIDA, vivo: false, bajas: 0, muertes: 0, racha: 0, dano: 0, cabezas: 0, arma: 1, asp: 0, corre: 0, agacha: 0, acc: 0, rT: 0, prot: 0, golpeT: 9, hist: [], proy: [], cubo: {}, usado: {}, listo: false, posT: 0, saltos: 0, tarde: fase !== "espera", espT: 0 }; },
    salir: function (s, sustituye) { if (!G[s]) return; var quedan = []; cada(function (j, q) { if (q !== s) quedan.push(q); }); if (!sustituye && fase !== "fin" && quedan.length === 1) acabar("abandono", quedan[0]); delete G[s]; },
    recibir: function (s, m) {
      var j = G[s]; if (!j || !m || typeof m !== "object") return; if (m.k === "p") { if (mirar(j, m) === "vuelve") enviar(s, { k: "v", x: arbR(j.x, 2), z: arbR(j.z, 2) }); } else if (m.k === "d") disparo(j, s, m); else if (m.k === "x") explota(j, s, m); else if (m.k === "listo") j.listo = true; else if (m.k === "caer" && j.vivo && fase === "juego") danar(s, s, 999, -1, false);
    },
    tic: function (dt) {
      dt = arbNum(dt, 0, 1.5); reloj += dt; var n = 0, listos = 0; cada(function (j) { n++; if (j.listo) listos++; });
      if (fase === "espera") { esperaT += dt; if (n > 1 && (listos === n || esperaT > 25 && listos > 0)) { fase = "cuenta"; cuenta = 3.99; cada(function (j) { j.vivo = false; }); cada(aparece); } }
      else if (fase === "cuenta") { cuenta -= dt; cada(function (j) { j.prot = DUELO_PROTEGE; }); if (cuenta <= 0) { fase = "juego"; todos({ k: "ya" }); } }
      else if (fase === "juego") {
        t -= dt; cada(function (j, s) { j.golpeT += dt; j.prot = Math.max(0, j.prot - dt); if (!j.vivo) { if (j.tarde && !j.listo && (j.espT += dt) < 25) return; j.rT -= dt; if (j.rT <= 0) aparece(j, s); } else if (j.vida < DUELO_VIDA && j.golpeT > 5) j.vida = Math.min(DUELO_VIDA, j.vida + 28 * dt); }); // la vida vuelve sola si te cubres 5 segundos
        if (t <= 0) { var L = tabla(); if (!oro && L.length > 1 && L[0].bajas === L[1].bajas) { oro = true; t = 60; todos({ k: "oro" }); } else acabar("tiempo"); }
      }
      envio += dt; if (envio >= (n > 3 ? 0.07 : 0.05)) { envio = 0; todos(estado()); }
    },
    fase: function () { return fase; }, tabla: tabla, fuera: function () { return fase === "fin"; }
  };
}
module.exports = crearArbitro;
