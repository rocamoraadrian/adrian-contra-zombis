"use strict";
/* Salas privadas: quién está en cada una, a quién se le puede mandar cada
   mensaje y el árbitro de los duelos (el servidor decide vidas y marcador). */
const crearArbitro = require("./arbitro.js");
const MAXIMO = { duelo: 2, zombis: 4, todos: 6, mundo: 8 }, TIC = 50;

class Salas {
  constructor(enviar, tope) { this.enviar = enviar; this.tope = tope || 400; this.porCodigo = new Map(); this.deJugador = new Map(); }
  crear(id, codigo, modo) {
    if (this.deJugador.has(id)) return { error: "ya-en-sala" }; if (this.porCodigo.has(codigo)) return { error: "ocupado" }; if (this.porCodigo.size >= this.tope) return { error: "lleno" };
    const sala = { codigo, modo: Object.prototype.hasOwnProperty.call(MAXIMO, modo) ? modo : "zombis", anfitrion: id, puestos: new Map([[id, 0]]), arbitro: null, reloj: null }; this.porCodigo.set(codigo, sala); this.deJugador.set(id, sala); return { ok: true, puesto: 0, otros: [] };
  }
  entrar(id, codigo, modo) {
    const sala = this.porCodigo.get(codigo); if (!sala || (sala.modo === "mundo") !== (modo === "mundo")) return { error: "no-existe" }; if (this.deJugador.has(id)) return { error: "ya-en-sala" }; if (sala.puestos.size >= MAXIMO[sala.modo]) return { error: "llena" };
    const usados = new Set(sala.puestos.values()); let p = 1; while (usados.has(p)) p++; if (sala.modo === "mundo") { p = 0; while (usados.has(p)) p++; } const otros = [...sala.puestos]; sala.puestos.set(id, p); this.deJugador.set(id, sala); for (const q of sala.modo === "mundo" ? otros.map(o => o[0]) : [sala.anfitrion]) this.enviar(q, "sala:entra", { id, puesto: p }); return { ok: true, anfitrion: sala.anfitrion, puesto: p, otros };
  }
  // Los invitados solo hablan con el anfitrión, y el anfitrión con sus invitados. En la ciudad abierta hablan todos con todos
  pasar(de, a, tipo, m) { const s = this.deJugador.get(de); if (!s || de === a || !s.puestos.has(a) || (tipo === "msg" && s.modo !== "mundo" && de !== s.anfitrion && a !== s.anfitrion)) return false; this.enviar(a, tipo, { de, m }); return true; }
  todos(de, m) { const s = this.deJugador.get(de); if (!s || s.modo !== "mundo" && !(s.modo === "todos" && de === s.anfitrion)) return; const prisa = m.t === "j" || m.t === "g" || m.t === "du" && !!m.m && m.m.k === "e"; for (const [q, p] of s.puestos) if (q !== de && !(m.t === "du" && m.x === p)) this.enviar(q, "msg", { de, m }, prisa); }
  echar(de, a) { const s = this.deJugador.get(de); if (!s) return; if (de === s.anfitrion && a !== de && s.puestos.has(a)) { this.salir(a); this.enviar(a, "sala:sale", { id: de }); } else if (a === s.anfitrion) this.salir(de); }
  salir(id) {
    const s = this.deJugador.get(id); if (!s) return; this.deJugador.delete(id); const puesto = s.puestos.get(id); s.puestos.delete(id);
    if (s.modo === "mundo") { if (!s.puestos.size) { this.porCodigo.delete(s.codigo); return; } if (id === s.anfitrion) s.anfitrion = s.puestos.keys().next().value; for (const q of s.puestos.keys()) this.enviar(q, "sala:sale", { id }); return; } // la ciudad sigue abierta aunque se vaya quien la creó
    if (id === s.anfitrion) { this.parar(s); this.porCodigo.delete(s.codigo); for (const q of s.puestos.keys()) { this.deJugador.delete(q); this.enviar(q, "sala:sale", { id }); } s.puestos.clear(); return; }
    if (s.arbitro) s.arbitro.salir(puesto); this.enviar(s.anfitrion, "sala:sale", { id });
  }
  empezarDuelo(id, cfg, nombres) {
    const s = this.deJugador.get(id); if (!s || s.modo !== "duelo" && s.modo !== "todos" || s.anfitrion !== id || s.puestos.size < 2 || !cfg || typeof cfg !== "object") return false; this.parar(s);
    const c = { mapa: Math.max(0, Math.min(99, cfg.mapa | 0)), meta: Math.max(1, Math.min(100, cfg.meta | 0)), tiempo: Math.max(30, Math.min(3600, cfg.tiempo | 0)), salidas: Array.isArray(cfg.salidas) ? cfg.salidas.slice(0, 40) : [], modo: s.modo, car: cfg.car ? 1 : 0 }, quien = p => { for (const [q, n] of s.puestos) if (n === p) return q; return null; };
    s.cfg = c; const arb = s.arbitro = crearArbitro(c, (p, m) => { const q = quien(p); if (q) this.enviar(q, "duelo", m, m.k === "e"); }); for (const [q, p] of s.puestos) { arb.entrar(p, nombres && nombres.get(q)); this.enviar(q, "duelo", { k: "inicio", cfg: c }); }
    let antes = Date.now(); s.reloj = setInterval(() => { const ya = Date.now(); arb.tic((ya - antes) / 1000); antes = ya; if (arb.fuera()) this.parar(s, true); }, TIC); return true;
  }
  sumar(id, a, nombre) { // entra alguien con el todos contra todos ya empezado
    const s = this.deJugador.get(id); if (!s || s.modo !== "todos" || id !== s.anfitrion || !s.puestos.has(a) || !s.arbitro || s.arbitro.fuera()) return false; s.arbitro.entrar(s.puestos.get(a), nombre); this.enviar(a, "duelo", { k: "inicio", cfg: s.cfg }); return true;
  }
  duelo(id, m) { const s = this.deJugador.get(id); if (s && s.arbitro) s.arbitro.recibir(s.puestos.get(id), m); }
  parar(s, acabado) { if (s.reloj) clearInterval(s.reloj); s.reloj = null; if (!acabado) s.arbitro = null; }
}
module.exports = { Salas, MAXIMO };
