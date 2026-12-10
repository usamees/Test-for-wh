// Valikuline viirusekontroll ClamAV-ga (clamd, INSTREAM-protokoll üle TCP või Unixi sokli).
// Seadistus: CLAMAV_HOST + CLAMAV_PORT (vaikimisi 3310) või CLAMAV_SOCKET. Kui kumbki pole seatud,
// kontrolli ei tehta (configured() === false) ja failid võetakse vastu ainult sisu-kontrolliga (files.contentOk).
const net = require("node:net");
const fs = require("node:fs");

const TIMEOUT_MS = () => Number(process.env.CLAMAV_TIMEOUT_MS) || 30000;
const configured = () => !!(process.env.CLAMAV_SOCKET || process.env.CLAMAV_HOST);
let custom = null;
/** Testidele: asendab skanneri funktsiooniga (path) => Promise<{ infected, name }>. */
function setScanner(fn) { custom = fn; }

/** Kontrollib ühte faili. Tagastab { infected: boolean, name } või viskab vea, kui skanner pole kättesaadav. */
function scanFile(filePath) {
  if (custom) return custom(filePath);
  return new Promise((resolve, reject) => {
    const sock = process.env.CLAMAV_SOCKET
      ? net.createConnection(process.env.CLAMAV_SOCKET)
      : net.createConnection(Number(process.env.CLAMAV_PORT) || 3310, process.env.CLAMAV_HOST);
    let reply = "", done = false;
    const finish = (err, res) => { if (done) return; done = true; sock.destroy(); err ? reject(err) : resolve(res); };
    sock.setTimeout(TIMEOUT_MS(), () => finish(new Error("viirusekontroll ei vastanud")));
    sock.on("error", e => finish(new Error("viirusekontrolliga ei saanud ühendust: " + e.message)));
    sock.on("data", d => { reply += d.toString("utf8"); });
    sock.on("end", () => {
      const r = reply.replace(/\0/g, "").trim();
      if (/:\s*OK$/.test(r)) return finish(null, { infected: false });
      const m = r.match(/:\s*(.+)\s+FOUND$/);
      if (m) return finish(null, { infected: true, name: m[1] });
      finish(new Error("viirusekontrolli vastus oli arusaamatu: " + r.slice(0, 100)));
    });
    sock.on("connect", () => {
      sock.write("zINSTREAM\0");
      const rs = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
      rs.on("data", chunk => { const len = Buffer.alloc(4); len.writeUInt32BE(chunk.length); sock.write(len); sock.write(chunk); });
      rs.on("end", () => sock.write(Buffer.alloc(4)));
      rs.on("error", e => finish(e));
    });
  });
}

/**
 * Kontrollib multeri failid. Tagastab null (korras) või { status, error }.
 * Kui skanner on seadistatud, aga ei vasta, lükatakse failid tagasi (fail-closed), et kontrollimata
 * faile ei satuks töötajate postkasti.
 */
async function check(list) {
  if (!configured() && !custom) return null;
  for (const f of list || []) {
    let r;
    try { r = await scanFile(f.path); } catch (e) {
      console.error("Viirusekontroll ebaõnnestus:", e.message);
      return { status: 503, error: "Faile ei saanud praegu kontrollida. Proovige mõne minuti pärast uuesti" };
    }
    if (r.infected) {
      console.warn(`Viirusekontroll: fail tagasi lükatud (${r.name})`);
      return { status: 422, error: `Fail „${String(f.originalname || "").slice(0, 80)}“ ei läbinud viirusekontrolli` };
    }
  }
  return null;
}

module.exports = { configured, scanFile, check, setScanner };
