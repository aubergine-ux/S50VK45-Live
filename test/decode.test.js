const test = require('node:test');
const assert = require('node:assert/strict');
const { decodePid, supportedPids, milOn, decodeDtcs, decodeVolts } = require('../src/decode');

test('live values', () => {
  assert.equal(decodePid('0C', '410C0AF0\r\r'), 700);
  assert.equal(decodePid('05', '41 05 80'), 88);
  assert.equal(decodePid('07', '410790'), 12.5);
  assert.equal(decodePid('0D', '410D61'), 97);
  assert.equal(decodeVolts('14.2V\r'), 14.2);
});

test('takes the first computer to answer and skips the noise', () => {
  assert.equal(decodePid('0C', 'BUS INIT: ...OK\r410C0AF0\r410C0000'), 700);
  assert.equal(decodePid('0C', 'NO DATA'), null);
  assert.equal(decodePid('0C', '410C0A'), null);
});

test('supported PIDs come from the bitmap', () => {
  const s = supportedPids('BUS INIT: ...OK\r4100BFBFB813');
  assert.ok(s.has('0C') && s.has('05') && s.has('09'));
  assert.ok(!s.has('02'));
  assert.equal(supportedPids('UNABLE TO CONNECT'), null);
});

test('check engine light', () => {
  assert.equal(milOn('41018107E500'), true);
  assert.equal(milOn('41010007E500'), false);
  assert.equal(milOn('NO DATA'), null);
});

test('trouble codes', () => {
  assert.deepEqual(decodeDtcs('43017101740000\r432A0300000000'), ['P0171', 'P0174', 'P2A03']);
  assert.deepEqual(decodeDtcs('43C10000000000'), ['U0100']);
  assert.deepEqual(decodeDtcs('43000000000000'), []);
  assert.equal(decodeDtcs('NO DATA'), null);
});
