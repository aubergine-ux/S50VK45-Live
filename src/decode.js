// Turns raw ELM327 replies into numbers and trouble codes. No I/O in here.

const pct = (a) => (a * 100) / 255;
const trim = (a) => (a * 100) / 128 - 100;

const PIDS = {
  '04': { key: 'load', bytes: 1, read: ([a]) => pct(a) },
  '05': { key: 'coolant', bytes: 1, read: ([a]) => a - 40 },
  '06': { key: 'stft1', bytes: 1, read: ([a]) => trim(a) },
  '07': { key: 'ltft1', bytes: 1, read: ([a]) => trim(a) },
  '08': { key: 'stft2', bytes: 1, read: ([a]) => trim(a) },
  '09': { key: 'ltft2', bytes: 1, read: ([a]) => trim(a) },
  '0C': { key: 'rpm', bytes: 2, read: ([a, b]) => (a * 256 + b) / 4 },
  '0D': { key: 'speed', bytes: 1, read: ([a]) => a },
  '0F': { key: 'iat', bytes: 1, read: ([a]) => a - 40 },
};

const lines = (raw) =>
  raw
    .split(/[\r\n]+/)
    .map((l) => l.replace(/[\s>]/g, '').toUpperCase())
    .filter((l) => /^[0-9A-F]+$/.test(l) && l.length % 2 === 0);

const toBytes = (hex) => (hex.match(/../g) || []).map((h) => parseInt(h, 16));

// The transmission computer can answer the same question, so take the first line that fits.
function reply(raw, mode, pid, count) {
  const head = mode + pid;
  const line = lines(raw).find((l) => l.startsWith(head) && l.length >= head.length + count * 2);
  return line ? toBytes(line.slice(head.length, head.length + count * 2)) : null;
}

function decodePid(pid, raw) {
  const p = PIDS[pid];
  const b = p && reply(raw, '41', pid, p.bytes);
  return b ? p.read(b) : null;
}

function supportedPids(raw) {
  const b = reply(raw, '41', '00', 4);
  if (!b) return null;
  const set = new Set();
  b.forEach((byte, i) => {
    for (let bit = 0; bit < 8; bit++) {
      if (byte & (0x80 >> bit)) set.add((i * 8 + bit + 1).toString(16).toUpperCase().padStart(2, '0'));
    }
  });
  return set;
}

function milOn(raw) {
  const b = reply(raw, '41', '01', 4);
  return b ? (b[0] & 0x80) !== 0 : null;
}

// K-line mode 03: each line is 43 plus three two-byte codes, padded with zeros.
// Returns null when the car didn't answer at all, which isn't the same as having no codes.
function decodeDtcs(raw) {
  const answers = lines(raw).filter((l) => l.startsWith('43'));
  if (!answers.length) return null;
  const codes = new Set();
  for (const line of answers) {
    const b = toBytes(line.slice(2, 14));
    for (let i = 0; i + 1 < b.length; i += 2) {
      if (!b[i] && !b[i + 1]) continue;
      const hex = ((b[i] << 8) | b[i + 1]).toString(16).toUpperCase().padStart(4, '0');
      codes.add('PCBU'[b[i] >> 6] + ((b[i] >> 4) & 3) + hex.slice(1));
    }
  }
  return [...codes];
}

function decodeVolts(raw) {
  const m = /(\d{1,2}\.\d)\s*V/i.exec(raw);
  return m ? Number(m[1]) : null;
}

module.exports = { PIDS, decodePid, supportedPids, milOn, decodeDtcs, decodeVolts };
