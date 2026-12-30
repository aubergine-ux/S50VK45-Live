const $ = (i) => document.getElementById(i),
  now = () => performance.now();
const car = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.hash !== '#demo';
if (car) document.body.classList.add('car');

/* ---------- settings ---------- */
const DEF = { mx: 4, my: 4, ox: 0, oy: 0, dim: 0, unit: 'us' };
let S = { ...DEF };
try {
  Object.assign(S, JSON.parse(localStorage.getItem('s50vk45') || '{}'));
} catch (e) {}
const apply = () => {
  const s = $('safe').style;
  s.setProperty('--mx', S.mx + '%');
  s.setProperty('--my', S.my + '%');
  s.setProperty('--ox', S.ox + '%');
  s.setProperty('--oy', S.oy + '%');
  $('dim').style.opacity = S.dim / 100;
  try {
    localStorage.setItem('s50vk45', JSON.stringify(S));
  } catch (e) {}
};
const us = () => S.unit === 'us';

/* ---------- readings: value + when it arrived ---------- */
const D = {},
  MAX = { rpm: 5000, speed: 5000, gps: 4000 }; // everything else may be up to 45 s old
const put = (k, v, age = 0) => {
  if (typeof v === 'number' && isFinite(v)) D[k] = { v, t: now() - age };
};
const get = (k) => {
  const r = D[k];
  return r && now() - r.t < (MAX[k] || 45000) ? r.v : null;
};
const temp = (c) => (c == null ? null : us() ? (c * 9) / 5 + 32 : c);
const trim = (b) => {
  const a = get('stft' + b),
    l = get('ltft' + b);
  return a == null || l == null ? null : a + l;
};
const sgn = (v) => (v == null ? null : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(0));
const set = (id, v, u) => {
  $(id).innerHTML = v == null ? '--' : `${v}${u ? `<small>${u}</small>` : ''}`;
};
const HOT = 108,
  VHOT = 115,
  LOWV = 12.2,
  HIV = 15.2;

let mil = null,
  codes = null,
  scanAt = 0,
  link = { ok: false, t: 'Starting' };

/* ---------- pages ---------- */
const NAMES = ['Drive', 'Engine', 'Codes', 'Screen fit'];
let pg = 0,
  ed = -1;
$('dots').innerHTML = NAMES.map(() => '<i></i>').join('');
const CELLS = [
  ['cC', 'Coolant'],
  ['cI', 'Intake air'],
  ['cV', 'Battery'],
  ['c1', 'Fuel trim, bank 1'],
  ['c2', 'Fuel trim, bank 2'],
  ['cL', 'Engine load'],
];
$('p1').innerHTML = CELLS.map(
  ([i, l]) => `<div class="t" id="${i}t"><span class="lab">${l}</span><span class="n" id="${i}">--</span></div>`,
).join('');
const go = (n) => {
  pg = (n + NAMES.length) % NAMES.length;
  ed = -1;
  NAMES.forEach((x, i) => {
    $('p' + i).classList.toggle('on', i === pg);
    $('dots').children[i].classList.toggle('on', i === pg);
  });
  $('pgN').textContent = NAMES[pg];
  $('frame').classList.toggle('on', pg === 3);
  render();
};

const NAME = {
  P0011: 'Intake cam timing, bank 1',
  P0021: 'Intake cam timing, bank 2',
  P0101: 'Airflow sensor out of range',
  P0102: 'Airflow sensor signal low',
  P0103: 'Airflow sensor signal high',
  P0113: 'Intake air sensor reading high',
  P0117: 'Coolant sensor reading low',
  P0118: 'Coolant sensor reading high',
  P0125: 'Too slow to warm up',
  P0128: 'Thermostat likely stuck open',
  P0171: 'Running lean, bank 1',
  P0172: 'Running rich, bank 1',
  P0174: 'Running lean, bank 2',
  P0175: 'Running rich, bank 2',
  P0300: 'Random misfires',
  P0325: 'Knock sensor circuit',
  P0335: 'Crank position sensor',
  P0340: 'Cam position sensor, bank 1',
  P0345: 'Cam position sensor, bank 2',
  P0420: 'Catalytic converter, bank 1',
  P0430: 'Catalytic converter, bank 2',
  P0440: 'Fuel vapor system fault',
  P0442: 'Small fuel vapor leak',
  P0455: 'Large fuel vapor leak, check gas cap',
  P0456: 'Tiny fuel vapor leak',
  P0500: 'Speed sensor',
  P0505: 'Idle control',
  P0506: 'Idle too low',
  P0507: 'Idle too high',
  P0562: 'System voltage low',
  P0700: 'Transmission has a code stored',
  P2A03: 'Air/fuel sensor range, bank 2',
};
const cname = (c) => NAME[c] || (/^P030[1-8]$/.test(c) ? 'Misfire, cylinder ' + c[4] : 'Look this one up');
const FIT = [
  ['mx', 'Side edges', 0, 15, 1, (v) => v + '%'],
  ['my', 'Top and bottom', 0, 15, 1, (v) => v + '%'],
  ['ox', 'Move left or right', -10, 10, 1, (v) => v],
  ['oy', 'Move up or down', -10, 10, 1, (v) => v],
  ['dim', 'Night dimming', 0, 70, 10, (v) => v + '%'],
  ['unit', 'Units', 0, 0, 0, (v) => (v === 'us' ? 'mph, °F' : 'km/h, °C')],
];
const step = (d) => {
  const [k, , lo, hi, st] = FIT[ed];
  if (k === 'unit') S.unit = us() ? 'si' : 'us';
  else S[k] = Math.max(lo, Math.min(hi, S[k] + d * st));
  apply();
  render();
};

const verdict = () => {
  const r = get('rpm'),
    c = get('coolant'),
    a = trim(1),
    b = trim(2);
  if (mil) return ['Check engine light', 'warn'];
  if (r == null && a == null) return ['No engine data', 'idle'];
  if (r != null && r < 300) return ['Engine off', 'idle'];
  if (c != null && c < 70) return ['Warming up', 'idle'];
  if (a == null || b == null) return ['Reading', 'idle'];
  if (a > 10 && b > 10) return ['Lean, both banks', 'warn'];
  if (a > 10) return ['Lean, bank 1', 'warn'];
  if (b > 10) return ['Lean, bank 2', 'warn'];
  if (a < -10 || b < -10) return ['Running rich', 'warn'];
  return ['Engine OK', ''];
};

function render() {
  const tu = us() ? '°F' : '°C',
    c = get('coolant'),
    v = get('volt'),
    run = (get('rpm') || 0) > 400;
  const badC = c != null && c >= HOT,
    badV = v != null && run && (v < LOWV || v > HIV);
  const ct = c == null ? null : Math.round(temp(c)),
    vt = v == null ? null : v.toFixed(1);
  $('net').className = link.ok ? 'ok' : '';
  $('net').textContent = link.t;
  if (pg === 0) {
    const g = get('gps'),
      s = g ?? get('speed'),
      mph = s == null ? null : Math.round(us() ? s * 0.621371 : s);
    $('vSpd').textContent = mph ?? '--';
    $('vSpd').classList.toggle('three', mph > 99);
    $('uSpd').textContent = us() ? 'mph' : 'km/h';
    $('sSpd').textContent = g != null ? 'GPS' : '';
    set('vC', ct, tu);
    set('vV', vt, 'V');
    $('tC').classList.toggle('bad', badC);
    $('tV').classList.toggle('bad', badV);
    $('bar').firstChild.style.setProperty('--v', Math.min(100, (get('rpm') || 0) / 70) + '%');
    const [t, k] = verdict();
    $('verd').textContent = t;
    $('verd').className = k;
  } else if (pg === 1) {
    const i = get('iat'),
      l = get('load'),
      a = trim(1),
      b = trim(2);
    set('cC', ct, tu);
    set('cV', vt, 'V');
    set('cI', i == null ? null : Math.round(temp(i)), tu);
    set('cL', l == null ? null : Math.round(l), '%');
    set('c1', sgn(a), '%');
    set('c2', sgn(b), '%');
    $('cCt').classList.toggle('bad', badC);
    $('cVt').classList.toggle('bad', badV);
    $('c1t').classList.toggle('bad', Math.abs(a || 0) > 10);
    $('c2t').classList.toggle('bad', Math.abs(b || 0) > 10);
  } else if (pg === 2) {
    const busy = scanAt && now() - scanAt < 20000;
    $('cHead').textContent = busy
      ? 'Reading codes'
      : codes == null
        ? mil
          ? 'Check engine light is on'
          : mil === false
            ? 'Check engine light is off'
            : 'Codes'
        : codes.length
          ? `${codes.length} code${codes.length > 1 ? 's' : ''} stored`
          : 'No codes stored';
    $('cList').innerHTML = '';
    (codes || []).slice(0, 3).forEach((x) => {
      const d = document.createElement('div'),
        b = document.createElement('b');
      b.textContent = x;
      d.append(b, cname(x));
      $('cList').append(d);
    });
    $('cHint').textContent = busy
      ? 'Gauges pause for a few seconds'
      : (codes && codes.length > 3 ? `${codes.length - 3} more not shown. ` : '') +
        (scanAt && codes == null ? 'No answer. Press OK to try again' : 'Press OK to read codes');
  } else {
    $('fList').innerHTML = FIT.map(
      ([k, l, , , , f], i) => `<div class="${i === ed ? 'on' : ''}"><span>${l}</span><span>${f(S[k])}</span></div>`,
    ).join('');
    $('fHint').textContent = ed < 0 ? 'Press OK to start adjusting' : 'Left and right change it, OK goes to the next';
  }
}

/* ---------- warnings that take over the screen ---------- */
const A = {};
let alOn = null,
  alT = 0;
const show = (id, n, t, s, soft) => {
  alOn = id;
  alT = now();
  $('alN').textContent = n;
  $('alT').textContent = t;
  $('alS').textContent = s;
  $('al').className = 'on' + (soft ? ' soft' : '');
};
const hide = () => {
  if (alOn) {
    A[alOn] = now();
    alOn = null;
    $('al').className = '';
  }
};
const since = {};
const held = (id, on, ms) => {
  if (!on) {
    delete since[id];
    return false;
  }
  since[id] ??= now();
  return now() - since[id] >= ms;
};
const watch = () => {
  const c = get('coolant'),
    v = get('volt'),
    run = (get('rpm') || 0) > 400,
    tu = us() ? '°F' : '°C';
  const W = [
    [
      'vhot',
      held('vhot', c != null && c >= VHOT, 0),
      () => [Math.round(temp(c)) + tu, 'Overheating', 'Pull over where it’s safe and turn the engine off', false],
      45,
    ],
    [
      'hot',
      held('hot', c != null && c >= HOT && c < VHOT, 0),
      () => [Math.round(temp(c)) + tu, 'Running hot', 'Ease off. Pull over if it keeps climbing', true],
      120,
    ],
    [
      'lowv',
      held('lowv', v != null && run && v < LOWV, 8000),
      () => [
        v.toFixed(1) + ' V',
        'Battery isn’t charging',
        'The car can stall when it runs down. Head somewhere safe',
        true,
      ],
      300,
    ],
    [
      'hiv',
      held('hiv', v != null && run && v > HIV, 8000),
      () => [v.toFixed(1) + ' V', 'Charging too high', 'Get the alternator checked soon', true],
      300,
    ],
  ];
  if (alOn) {
    const w = W.find((x) => x[0] === alOn);
    if ((w && !w[1]) || now() - alT > 12000) hide();
    else if (w) $('alN').textContent = w[2]()[0];
  }
  for (const [id, on, f, gap] of W) {
    if (!on) continue;
    if (alOn === id) return;
    if (A[id] && now() - A[id] < gap * 1000) continue;
    if (alOn === 'vhot') return;
    hide();
    show(id, ...f());
    return;
  }
};
const setMil = (m) => {
  m = !!m;
  if (m && mil === false && !alOn)
    show('mil', 'Check engine', 'The light just came on', 'Go to Codes and press OK when you’re parked', true);
  mil = m;
};

/* ---------- messages ---------- */
const onMsg = (m) => {
  if (m.type === 'snap') {
    for (const k in m.d) put(k, m.d[k][0], m.d[k][1]);
    (m.last || []).forEach(onMsg);
  } else if (m.type === 'data') {
    for (const k in m.d) put(k, m.d[k]);
  } else if (m.type === 'gps') {
    if (m.fix) put('gps', m.spd);
  } else if (m.type === 'status') link = { ok: !!m.ok, t: String(m.text || '').slice(0, 34) };
  else if (m.type === 'readiness') {
    if ('mil' in m) setMil(m.mil);
  } else if (m.type === 'dtc') {
    codes = (m.codes || []).map(String);
    scanAt = 0;
    if ('mil' in m) mil = !!m.mil;
  }
};
const scan = () => {
  scanAt = now();
  codes = null;
  render();
  if (car)
    fetch('/scan', { method: 'POST' }).then(
      (r) => {
        if (!r.ok) scanAt = 1;
      },
      () => {
        scanAt = 1;
      },
    );
  else setTimeout(() => onMsg({ type: 'dtc', codes: ['P0171', 'P0174'], mil: true }), 1800);
};

/* ---------- controls ---------- */
const next = (d) => {
  if (alOn) return hide();
  if (ed >= 0) return step(d);
  go(pg + d);
};
const ok = () => {
  if (alOn) return hide();
  if (pg === 2) return scan();
  if (pg === 3) {
    ed = ed + 1 >= FIT.length ? -1 : ed + 1;
    return render();
  }
  go(0);
};
addEventListener('keydown', (e) => {
  const k = e.key;
  if (!car && e.target.closest?.('button') && /^(Enter| )$/.test(k)) return;
  if (/^(ArrowRight|ArrowDown|PageDown)$/.test(k)) {
    e.preventDefault();
    next(1);
  } else if (/^(ArrowLeft|ArrowUp|PageUp)$/.test(k)) {
    e.preventDefault();
    next(-1);
  } else if (k === 'Enter' || k === ' ') {
    e.preventDefault();
    if (!e.repeat) ok();
  } else if (k === 'Escape' || k === 'Backspace') {
    hide();
    go(0);
  }
});
let wT = 0;
$('scr').addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (now() - wT < 140) return;
    wT = now();
    next((e.deltaY || e.deltaX) > 0 ? 1 : -1);
  },
  { passive: false },
);
$('scr').addEventListener('click', (e) => {
  const r = $('scr').getBoundingClientRect(),
    x = (e.clientX - r.left) / r.width;
  x < 0.3 ? next(-1) : x > 0.7 ? next(1) : ok();
});
$('kP').onclick = () => next(-1);
$('kN').onclick = () => next(1);
$('kO').onclick = ok;

/* ---------- live feed, or a simulated drive ---------- */
if (car) {
  const es = new EventSource('/feed');
  es.onmessage = (e) => {
    try {
      onMsg(JSON.parse(e.data));
    } catch (x) {}
  };
  es.onerror = () => {
    link = { ok: false, t: 'Program closed' };
  };
  const awake = () => {
    navigator.wakeLock?.request('screen').catch(() => {});
  };
  awake();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) awake();
  });
} else {
  link = { ok: true, t: 'Simulated drive' };
  mil = false;
  let v = 0,
    tg = 0,
    n = 0,
    i = 0,
    cool = 88,
    over = 0,
    bat = 0;
  const R = [1, 44, 27, 19.5, 14.5, 11.6];
  const feed = () => {
    const t = now();
    if (t > n) {
      tg = [0, 52, 72, 104, 60][i++ % 5];
      n = t + 9000;
    }
    const a = Math.max(-7, Math.min(6, tg - v));
    v = Math.max(0, v + a * 0.45);
    let g = 1;
    while (g < 5 && v * R[g] * 1.6 > 2700) g++;
    const rpm = v < 1 ? 690 + Math.random() * 30 : Math.max(900, v * R[g] * 1.6);
    cool += ((t < over ? 121 : 90) - cool) * (t < over ? 0.12 : 0.05);
    onMsg({
      type: 'data',
      d: {
        rpm,
        speed: v,
        coolant: cool,
        volt: t < bat ? 11.8 : 14.1 + Math.random() * 0.1,
        iat: 14,
        load: Math.max(17, 24 + a * 7),
        stft1: 1.5 + Math.random() * 2,
        ltft1: 3,
        stft2: 1 + Math.random() * 2,
        ltft2: 4,
      },
    });
  };
  for (let q = 0; q < 8; q++) feed();
  setInterval(feed, 450);
  $('kH').onclick = () => {
    over = now() + 16000;
    delete A.hot;
    delete A.vhot;
    go(0);
  };
  $('kB').onclick = () => {
    bat = now() + 24000;
    delete A.lowv;
    since.lowv = now() - 7000;
    go(0);
  };
}
apply();
go(0);
setInterval(() => {
  watch();
  render();
}, 300);
