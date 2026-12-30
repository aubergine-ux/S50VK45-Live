const { EventEmitter } = require('events');
const { PIDS, decodePid, supportedPids, milOn, decodeDtcs, decodeVolts } = require('./decode');

const KLINE = { 3: 'ISO 9141-2', 4: 'KWP2000 slow init', 5: 'KWP2000 fast init' };
const SLOW = ['05', 'volt', '06', '07', '08', '09', '04', '0F'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Talks to an ELM327 over anything with write() and a 'data' event.
// Only ever sends mode 01 (live data) and mode 03 (read codes). Nothing here can clear or write.
class Elm extends EventEmitter {
  constructor(port, { protocol = '3', retryMs = 10000 } = {}) {
    super();
    if (!KLINE[protocol]) throw new Error(`Protocol ${protocol} isn't supported. Use 3, 4 or 5.`);
    this.port = port;
    this.protocol = String(protocol);
    this.retryMs = retryMs;
    this.buf = '';
    this.pending = null;
    this.jobs = [];
    this.stopped = false;
    port.on('data', (d) => this.onData(d));
  }

  onData(chunk) {
    this.buf += chunk.toString('latin1').replace(/\0/g, '');
    const end = this.buf.indexOf('>');
    if (end < 0) return;
    const text = this.buf.slice(0, end);
    this.buf = this.buf.slice(end + 1);
    if (this.pending) this.pending(text);
  }

  send(cmd, timeout = 4000) {
    return new Promise((resolve) => {
      const done = (text) => {
        clearTimeout(timer);
        this.pending = null;
        resolve(text);
      };
      const timer = setTimeout(() => done(''), timeout);
      this.buf = '';
      this.pending = done;
      this.port.write(cmd + '\r');
    });
  }

  // Some cheap cables ignore the protocol setting and hunt across every bus in the car, which can
  // light up the dash. Make the adapter prove it is locked before anything goes out on the wire.
  async lock() {
    const id = await this.send('ATZ', 3000);
    if (!/ELM|STN|OBD/i.test(id)) throw new Error('No ELM327 answered on this port.');
    for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH0']) await this.send(c);
    const set = await this.send('ATSP' + this.protocol);
    const now = (await this.send('ATDPN')).replace(/[^0-9A-F]/gi, '');
    if (!/OK/.test(set) || now !== this.protocol) {
      const e = new Error(
        "This adapter won't stay on one protocol, so nothing was sent to the car. Use a different one.",
      );
      e.fatal = true;
      throw e;
    }
    await this.send('ATSW00');
  }

  async wake() {
    this.emit('status', { ok: false, text: 'Waking the car up' });
    this.supported = supportedPids(await this.send('0100', 15000));
    return !!this.supported;
  }

  scan() {
    if (!this.jobs.includes('scan')) this.jobs.push('scan');
  }

  // rpm gets every other turn. The slow stuff shares what's left.
  next() {
    this.turn = (this.turn || 0) + 1;
    if (this.turn % 2) return '0C';
    if (this.turn % 4 === 2) return '0D';
    this.slow = ((this.slow ?? -1) + 1) % SLOW.length;
    return SLOW[this.slow];
  }

  async ask(pid) {
    if (pid === 'volt') {
      const v = decodeVolts(await this.send('ATRV'));
      return v == null ? null : { volt: v };
    }
    // The trailing 1 tells the adapter to stop listening after the first answer.
    const v = decodePid(pid, await this.send(`01${pid}1`));
    return v == null ? null : { [PIDS[pid].key]: v };
  }

  async readCodes() {
    const codes = decodeDtcs(await this.send('03', 8000));
    const mil = milOn(await this.send('01011'));
    if (codes) this.emit('codes', { codes, mil: mil ?? codes.length > 0 });
  }

  async run() {
    await this.lock();
    let misses = 0;
    let awake = false;
    let milAt = 0;
    while (!this.stopped) {
      if (!awake) {
        awake = await this.wake();
        if (!awake) {
          this.emit('status', { ok: false, text: 'No answer. Is the key on?' });
          await wait(this.retryMs);
          continue;
        }
        misses = 0;
        this.emit('status', { ok: true, text: 'Live' });
      }
      if (this.jobs.shift() === 'scan') {
        await this.readCodes();
        continue;
      }
      if (Date.now() - milAt > 120000) {
        milAt = Date.now();
        const mil = milOn(await this.send('01011'));
        if (mil != null) this.emit('mil', mil);
      }
      const pid = this.next();
      if (pid !== 'volt' && !this.supported.has(pid)) continue;
      const got = await this.ask(pid);
      if (got) {
        this.emit('data', got);
        if (pid !== 'volt') misses = 0;
      } else if (++misses >= 6) awake = false;
    }
  }

  stop() {
    this.stopped = true;
  }
}

module.exports = { Elm, KLINE };
