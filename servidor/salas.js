"use strict";
/* Salas privadas: quién está en cada una, a quién se le puede mandar cada
   mensaje y el árbitro de los duelos (el servidor decide vidas y marcador). */
const crearArbitro = require("./arbitro.js");
const MAXIMO = { duelo: 2, zombis: 4 }, TIC = 50;

class Salas {
  constructor(enviar, tope) { this.enviar = enviar; this.tope = tope || 400; this.porCodigo = new Map(); this.deJugador = new Map(); }
  crear(id, codigo, modo) {
    if (this.deJugador.has(id)) return { error: "ya-en-sala" }; if (this.porCodigo.has(codigo)) return { error: "ocupado" }; if (this.porCodigo.size >= this.tope) return { error: "lleno" };
    const sala = { codigo, modo: modo === "duelo" ? "duelo" : "zombis", anfitrion: id, puestos: new Map([[id, 0]]), arbitro: null, reloj: null }; this.porCodigo.set(codigo, sala); this.deJugador.set(id, sala); return { ok: true };
  }
  entrar(id, codigo) {
    const sala = this.porCodigo.get(codigo); if (!sala) return { error: "no-existe" }; if (this.deJugador.has(id)) return { error: "ya-en-sala" }; if (sala.puestos.size >= MAXIMO[sala.modo]) return { error: "llena" };
    const usados = new Set(sala.puestos.values()); let p = 1; while (usados.has(p)) p++; sala.puestos.set(id, p); this.deJugador.set(id, sala); this.enviar(sala.anfitrion, "sala:entra", { id }); return { ok: true, anfitrion: sala.anfitrion };
  }
  // Los invitados solo hablan con el anfitrión, y el anfitrión con sus invitados
  pasar(de, a, tipo, m) { const s = this.deJugador.get(de); if (!s || de === a || !s.puestos.has(a) || (tipo === "msg" && de !== s.anfitrion && a !== s.anfitrion)) return false; this.enviar(a, tipo, { de, m }); return true; }
  echar(de, a) { const s = this.deJugador.get(de); if (!s) return; if (de === s.anfitrion && a !== de && s.puestos.has(a)) { this.salir(a); this.enviar(a, "sala:sale", { id: de }); } else if (a === s.anfitrion) this.salir(de); }
  salir(id) {
    const s = this.deJugador.get(id); if (!s) return; this.deJugador.delete(id); const puesto = s.puestos.get(id); s.puestos.delete(id);
    if (id === s.anfitrion) { this.parar(s); this.porCodigo.delete(s.codigo); for (const q of s.puestos.keys()) { this.deJugador.delete(q); this.enviar(q, "sala:sale", { id }); } s.puestos.clear(); return; }
    if (s.arbitro) s.arbitro.salir(puesto); this.enviar(s.anfitrion, "sala:sale", { id });
  }
  empezarDuelo(id, cfg, nombres) {
    const s = this.deJugador.get(id); if (!s || s.modo !== "duelo" || s.anfitrion !== id || s.puestos.size < 2 || !cfg || typeof cfg !== "object") return false; this.parar(s);
    const c = { mapa: Math.max(0, Math.min(99, cfg.mapa | 0)), meta: Math.max(1, Math.min(100, cfg.meta | 0)), tiempo: Math.max(30, Math.min(3600, cfg.tiempo | 0)), salidas: Array.isArray(cfg.salidas) ? cfg.salidas.slice(0, 40) : [] }, quien = p => { for (const [q, n] of s.puestos) if (n === p) return q; return null; };
    const arb = s.arbitro = crearArbitro(c, (p, m) => { const q = quien(p); if (q) this.enviar(q, "duelo", m, m.k === "e"); }); for (const [q, p] of s.puestos) { arb.entrar(p, nombres && nombres.get(q)); this.enviar(q, "duelo", { k: "inicio", cfg: c }); }
    let antes = Date.now(); s.reloj = setInterval(() => { const ya = Date.now(); arb.tic((ya - antes) / 1000); antes = ya; if (arb.fuera()) this.parar(s, true); }, TIC); return true;
  }
  duelo(id, m) { const s = this.deJugador.get(id); if (s && s.arbitro) s.arbitro.recibir(s.puestos.get(id), m); }
  parar(s, acabado) { if (s.reloj) clearInterval(s.reloj); s.reloj = null; if (!acabado) s.arbitro = null; }
}
module.exports = { Salas, MAXIMO };
