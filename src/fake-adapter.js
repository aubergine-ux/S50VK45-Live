const { EventEmitter } = require('events');

// A pretend ELM327 on a pretend FX45, for --demo and the tests.
class FakeAdapter extends EventEmitter {
  constructor({ delay = 60, codes = '0171', stubborn = false, asleep = false } = {}) {
    super();
    Object.assign(this, { delay, codes, stubborn, asleep, sent: [], t: 0, protocol: '0' });
    this.car = { rpm: 700, speed: 0, coolant: 88, iat: 12, load: 18, trims: [2, 11, 1, 12], volt: 14.1 };
  }

  write(line) {
    const cmd = line.trim().toUpperCase();
    this.sent.push(cmd);
    setTimeout(() => this.emit('data', Buffer.from(this.answer(cmd) + '\r\r>')), this.delay);
  }

  close() {}

  drive() {
    this.t += 1;
    const v = Math.max(0, 55 * Math.sin(this.t / 60) + 45);
    this.car.speed = v;
    this.car.rpm = v < 2 ? 690 : 900 + ((v * 47) % 1900);
    this.car.load = 24 + 14 * Math.cos(this.t / 60);
  }

  answer(cmd) {
    if (cmd === 'ATZ') return 'ELM327 v2.1';
    if (cmd === 'ATRV') return this.car.volt.toFixed(1) + 'V';
    if (cmd === 'ATDPN') return this.stubborn ? 'A0' : this.protocol;
    if (cmd.startsWith('ATSP')) {
      if (this.stubborn) return '?';
      this.protocol = cmd.slice(4);
      return 'OK';
    }
    if (cmd.startsWith('AT')) return 'OK';
    if (this.asleep) return 'BUS INIT: ...ERROR';
    this.drive();
    const h = (n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .toUpperCase()
        .padStart(2, '0');
    const c = this.car;
    const trim = (i) => h(((c.trims[i] + 100) * 128) / 100);
    const rpm = Math.round(c.rpm * 4);
    switch (cmd) {
      case '0100':
        return 'BUS INIT: ...OK\r4100BFBFB813';
      case '03':
        return this.codes ? `43${this.codes}00000000` : '43000000000000';
      case '01011':
        return `4101${this.codes ? '81' : '00'}07E500`;
      case '01041':
        return '4104' + h(c.load * 2.55);
      case '01051':
        return '4105' + h(c.coolant + 40);
      case '01061':
        return '4106' + trim(0);
      case '01071':
        return '4107' + trim(1);
      case '01081':
        return '4108' + trim(2);
      case '01091':
        return '4109' + trim(3);
      case '010C1':
        return '410C' + h(rpm >> 8) + h(rpm & 255);
      case '010D1':
        return '410D' + h(c.speed);
      case '010F1':
        return '410F' + h(c.iat + 40);
      default:
        return 'NO DATA';
    }
  }
}

module.exports = { FakeAdapter };
