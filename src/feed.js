const { EventEmitter } = require('events');
const { Elm } = require('./elm');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Remembers the latest of everything so a reloaded screen fills in straight away.
class Feed extends EventEmitter {
  constructor() {
    super();
    this.values = {};
    this.last = {};
    this.scan = () => false;
  }

  push(m) {
    if (m.type === 'data') for (const k in m.d) this.values[k] = [m.d[k], Date.now()];
    else if (m.type !== 'gps') this.last[m.type] = m;
    this.emit('message', m);
  }

  snapshot() {
    const now = Date.now();
    const d = {};
    for (const k in this.values) d[k] = [this.values[k][0], now - this.values[k][1]];
    return { type: 'snap', d, last: Object.values(this.last) };
  }
}

const USB_SERIAL = new Set(['0403', '10c4', '1a86', '067b']); // FTDI, CP210x, CH340, Prolific

async function findPort(SerialPort) {
  const ports = (await SerialPort.list()).filter((p) => USB_SERIAL.has((p.vendorId || '').toLowerCase()));
  if (ports.length === 1) return ports[0].path;
  const names = ports.map((p) => p.path).join(', ');
  throw new Error(
    ports.length ? `More than one USB adapter (${names}). Pick one with --serial.` : 'No USB adapter found.',
  );
}

const opened = (port) =>
  new Promise((resolve, reject) => port.open((e) => (e ? reject(new Error(e.message)) : resolve(port))));

// Keeps an adapter running and comes back when it's unplugged.
async function fromAdapter(feed, open, opts, log) {
  for (;;) {
    let port;
    try {
      port = await open();
      const elm = new Elm(port, opts);
      const lost = new Promise((_, reject) => port.on('close', () => reject(new Error('The adapter was unplugged.'))));
      elm.on('status', (s) => feed.push({ type: 'status', ...s }));
      elm.on('data', (d) => feed.push({ type: 'data', d }));
      elm.on('mil', (mil) => feed.push({ type: 'readiness', mil }));
      elm.on('codes', (c) => feed.push({ type: 'dtc', ...c }));
      feed.scan = () => {
        elm.scan();
        return true;
      };
      await Promise.race([elm.run(), lost]).finally(() => elm.stop());
    } catch (e) {
      log(e.message);
      feed.scan = () => false;
      feed.push({ type: 'status', ok: false, text: e.fatal ? 'Wrong kind of adapter' : 'Adapter not connected' });
      if (port && port.isOpen) await new Promise((r) => port.close(r));
      if (e.fatal) return;
      await wait(3000);
    }
  }
}

// Only one program can hold the serial port. This listens to another one's websocket instead.
function fromBridge(feed, url, log) {
  const WebSocket = require('ws');
  const connect = () => {
    const ws = new WebSocket(url, { origin: url.replace(/^ws/, 'http') });
    const ask = (cmd) => ws.readyState === 1 && (ws.send(JSON.stringify({ cmd })), true);
    let timer;
    ws.on('open', () => {
      log('connected to ' + url);
      feed.push({ type: 'status', ok: true, text: 'Connected' });
      feed.scan = () => ask('scan');
      ask('readiness');
      timer = setInterval(() => ask('readiness'), 120000);
    });
    ws.on('message', (raw) => {
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (m && ['data', 'gps', 'status', 'readiness', 'dtc'].includes(m.type)) feed.push(m);
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      clearInterval(timer);
      feed.scan = () => false;
      feed.push({ type: 'status', ok: false, text: "Bridge isn't running" });
      setTimeout(connect, 2000);
    });
  };
  connect();
}

module.exports = { Feed, findPort, opened, fromAdapter, fromBridge };
