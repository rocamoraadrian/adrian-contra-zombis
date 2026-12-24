"use strict";
/* Servidor de «Adrián contra los zombis»: sirve el juego y lleva las salas en
   tiempo real con Socket.IO.   npm install   ·   node server.js   */
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), { Server } = require("socket.io"), { Salas } = require("./salas.js");
const PUERTO = +process.env.PORT || 3000, JUEGO = [process.env.JUEGO, path.join(__dirname, "publico", "index.html"), path.join(__dirname, "..", "index.html"), path.join(__dirname, "..", "web", "index.html")].filter(Boolean).find(f => fs.existsSync(f));
const RAIZ = JUEGO ? path.dirname(JUEGO) : null, CIUDAD = !!RAIZ && fs.existsSync(path.join(RAIZ, "mundo-abierto.html")); // la ciudad abierta va en archivos aparte
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".bin": "application/octet-stream", ".woff2": "font/woff2" }, listos = new Map();
function archivo(q, r, f) { // envía un archivo, comprimido y con memoria
  let d; try { d = fs.statSync(f); if (!d.isFile()) throw 0; } catch (e) { return false; } const ext = path.extname(f).toLowerCase(); if (!TIPOS[ext]) return false; const et = `"${d.size}-${d.mtimeMs | 0}"`, c = { "Content-Type": TIPOS[ext], ETag: et, "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600", Vary: "Accept-Encoding" };
  if (q.headers["if-none-match"] === et) { r.writeHead(304, c); r.end(); return true; } let p = listos.get(f); if (!p || p.et !== et) { const b = fs.readFileSync(f); p = { et, b, z: /^\.(html|js|css|json|bin)$/.test(ext) ? zlib.gzipSync(b) : null }; listos.set(f, p); }
  const z = p.z && /\bgzip\b/.test(q.headers["accept-encoding"] || ""), b = z ? p.z : p.b; if (z) c["Content-Encoding"] = "gzip"; c["Content-Length"] = b.length; r.writeHead(200, c); r.end(q.method === "HEAD" ? undefined : b); return true;
}
let paquete = { et: "", b: null }; // la página comprimida, preparada una vez
const direcciones = () => Object.values(os.networkInterfaces()).flat().filter(d => d && d.family === "IPv4" && !d.internal && !d.address.startsWith("169.254.")).map(d => d.address).sort((a, b) => b.startsWith("192.168.") - a.startsWith("192.168."));

const web = http.createServer((q, r) => {
  const ruta = q.url.split("?")[0]; r.setHeader("X-Content-Type-Options", "nosniff");
  if (ruta === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" }); r.end(JSON.stringify({ juego: "adrian-zombis", version: 2, mundo: CIUDAD, salas: salas.porCodigo.size, jugadores: io.engine.clientsCount, red: direcciones().slice(0, 1) })); return; }
  if ((ruta === "/" || ruta === "/index.html") && (q.method === "GET" || q.method === "HEAD")) {
    if (!JUEGO) { r.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }); r.end("No encuentro index.html. Ponlo en la carpeta de encima de servidor/ o en servidor/publico/."); return; }
    const d = fs.statSync(JUEGO), et = `"${d.size}-${d.mtimeMs | 0}"`; if (q.headers["if-none-match"] === et) { r.writeHead(304); r.end(); return; } if (paquete.et !== et) { const b = fs.readFileSync(JUEGO); paquete = { et, b, z: zlib.gzipSync(b) }; } const z = /\bgzip\b/.test(q.headers["accept-encoding"] || ""), b = z ? paquete.z : paquete.b, c = { "Content-Type": "text/html; charset=utf-8", "Content-Length": b.length, ETag: et, "Cache-Control": "no-cache", Vary: "Accept-Encoding" }; if (z) c["Content-Encoding"] = "gzip"; r.writeHead(200, c); r.end(q.method === "HEAD" ? undefined : b); return;
  }
  if (CIUDAD && (q.method === "GET" || q.method === "HEAD") && (ruta === "/mundo-abierto.html" || /^\/mundo\/[\w./-]+$/.test(ruta) && !ruta.includes("..")) && archivo(q, r, path.join(RAIZ, ruta))) return;
  r.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); r.end("No existe");
});
// La página puede estar en otro sitio (por ejemplo, GitHub Pages): se admite cualquier origen. No hay cuentas ni cookies.
const io = new Server(web, { cors: { origin: "*" }, maxHttpBufferSize: 4e5, connectionStateRecovery: { maxDisconnectionDuration: 12000 }, pingInterval: 8000, pingTimeout: 12000 });
const salas = new Salas((id, tipo, m, prisa) => (prisa ? io.volatile : io).to(id).emit(tipo, m)), nombres = new Map(), pendientes = new Map();
const COD = /^[A-Z0-9]{6}$/;

io.on("connection", s => {
  if (pendientes.has(s.id)) { clearTimeout(pendientes.get(s.id)); pendientes.delete(s.id); } // ha vuelto tras un corte breve
  let fichas = 260, antes = Date.now(); s.use((p, sigue) => { const ya = Date.now(); fichas = Math.min(260, fichas + (ya - antes) * 0.13); antes = ya; if (fichas < 1) return; fichas--; sigue(); }); // tope de mensajes por segundo
  const con = f => typeof f === "function" ? f : () => {}, obj = d => d && typeof d === "object" ? d : {};
  s.on("sala:crear", (d, f) => { d = obj(d); con(f)(COD.test(d.codigo) ? salas.crear(s.id, d.codigo, d.modo) : { error: "codigo" }); });
  s.on("sala:entrar", (d, f) => { d = obj(d); con(f)(COD.test(d.codigo) ? salas.entrar(s.id, d.codigo, d.modo) : { error: "no-existe" }); });
  s.on("msg", d => { d = obj(d); if (typeof d.a !== "string" || !d.m || typeof d.m !== "object") return; if (d.m.t === "hola") nombres.set(s.id, String(d.m.nombre || "").slice(0, 14)); salas.pasar(s.id, d.a, "msg", d.m); });
  s.on("todos", m => { if (m && typeof m === "object") salas.todos(s.id, m); });
  s.on("senal", d => { d = obj(d); if (typeof d.a === "string" && d.m && typeof d.m === "object") salas.pasar(s.id, d.a, "senal", d.m); });
  s.on("fuera", d => { d = obj(d); if (typeof d.a === "string") salas.echar(s.id, d.a); });
  s.on("duelo:empezar", d => { salas.empezarDuelo(s.id, d, nombres); });
  s.on("duelo:sumar", d => { d = obj(d); if (typeof d.a === "string") salas.sumar(s.id, d.a, nombres.get(d.a)); });
  s.on("duelo", m => { if (m && typeof m === "object") salas.duelo(s.id, m); });
  s.on("disconnect", motivo => { const fin = () => { pendientes.delete(s.id); nombres.delete(s.id); salas.salir(s.id); }; if (/client namespace|server namespace/.test(motivo)) fin(); else pendientes.set(s.id, setTimeout(fin, 12500)); });
});
web.on("error", e => { console.error(e.code === "EADDRINUSE" ? `El puerto ${PUERTO} ya está ocupado. Cierra el otro programa o usa otro puerto (variable PORT).` : e.message); process.exit(1); });
web.listen(PUERTO, () => { console.log(`\n  ADRIÁN CONTRA LOS ZOMBIS · servidor en marcha\n\n  En este ordenador:   http://localhost:${PUERTO}`); direcciones().forEach(d => console.log(`  En tu misma Wi-Fi:   http://${d}:${PUERTO}`)); console.log(`\n  Juego: ${JUEGO || "NO ENCONTRADO"}\n  Para pararlo: Ctrl + C\n`); });
