const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Elm } = require('../src/elm');
const { FakeAdapter } = require('../src/fake-adapter');

const start = (car, opts) => {
  const elm = new Elm(car, opts);
  return { elm, done: elm.run() };
};

test('reads every value the screen needs', async () => {
  const car = new FakeAdapter({ delay: 1 });
  const { elm, done } = start(car);
  const seen = new Set();
  elm.on('data', (d) => Object.keys(d).forEach((k) => seen.add(k)));
  const want = ['rpm', 'speed', 'coolant', 'volt', 'stft1', 'ltft1', 'stft2', 'ltft2', 'load', 'iat'];
  while (!want.every((k) => seen.has(k))) await once(elm, 'data');
  elm.stop();
  await done;
});

test('reads codes on request', async () => {
  const { elm, done } = start(new FakeAdapter({ delay: 1, codes: '0171' }));
  elm.scan();
  const [got] = await once(elm, 'codes');
  assert.deepEqual(got, { codes: ['P0171'], mil: true });
  elm.stop();
  await done;
});

test('only ever asks for live data and stored codes', async () => {
  const car = new FakeAdapter({ delay: 1 });
  const { elm, done } = start(car);
  elm.scan();
  await once(elm, 'codes');
  for (let i = 0; i < 40; i++) await once(elm, 'data');
  elm.stop();
  await done;
  const bus = car.sent.filter((c) => !c.startsWith('AT'));
  assert.ok(bus.length > 30);
  assert.deepEqual(
    bus.filter((c) => !/^(01|03$)/.test(c)),
    [],
  );
});

test("sends nothing to the car if the adapter won't lock", async () => {
  const car = new FakeAdapter({ delay: 1, stubborn: true });
  await assert.rejects(new Elm(car).run(), (e) => e.fatal === true);
  assert.ok(car.sent.every((c) => c.startsWith('AT')));
});

test('keeps trying while the key is off', async () => {
  const car = new FakeAdapter({ delay: 1, asleep: true });
  const { elm, done } = start(car, { retryMs: 5 });
  while (car.sent.filter((c) => c === '0100').length < 3) await once(elm, 'status');
  car.asleep = false;
  await once(elm, 'data');
  elm.stop();
  await done;
});

test('refuses CAN protocols', () => {
  assert.throws(() => new Elm(new FakeAdapter(), { protocol: '6' }));
});
