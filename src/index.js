#!/usr/bin/env node
const { parseArgs } = require('util');
const { Feed, findPort, opened, fromAdapter, fromBridge } = require('./feed');
const { createServer } = require('./server');
const { openScreen } = require('./open-screen');
const { KLINE } = require('./elm');

const HELP = `S50VK45-Live

  --serial <port>    adapter port, like COM6 or /dev/ttyUSB0 (found by itself if there's only one)
  --baud <rate>      adapter speed (38400)
  --protocol <3-5>   3 ISO 9141-2, 4 KWP slow, 5 KWP fast (3)
  --bridge <ws url>  read from another program instead of an adapter
  --demo             pretend car, no adapter needed
  --open             open the screen, on the second display if there is one
  --port <number>    web port (8766)`;

const { values: opt } = parseArgs({
  options: {
    serial: { type: 'string' },
    baud: { type: 'string', default: '38400' },
    protocol: { type: 'string', default: '3' },
    bridge: { type: 'string' },
    port: { type: 'string', default: '8766' },
    demo: { type: 'boolean' },
    open: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (opt.help) {
  console.log(HELP);
  process.exit(0);
}
if (!KLINE[opt.protocol]) {
  console.error(HELP);
  process.exit(1);
}

const log = (m) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${m}`);
const url = `http://localhost:${opt.port}`;
const feed = new Feed();

const server = createServer(feed);
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  log('already running');
  if (opt.open) openScreen(url, log);
});
server.listen(Number(opt.port), '127.0.0.1', () => {
  log(`ready at ${url}`);
  if (opt.bridge) fromBridge(feed, opt.bridge, log);
  else if (opt.demo) {
    const { FakeAdapter } = require('./fake-adapter');
    fromAdapter(feed, async () => new FakeAdapter({ delay: 220 }), {}, log);
  } else {
    const { SerialPort } = require('serialport');
    const open = async () => {
      const path = opt.serial || (await findPort(SerialPort));
      const port = await opened(new SerialPort({ path, baudRate: Number(opt.baud), autoOpen: false }));
      log(`using ${path}`);
      return port;
    };
    fromAdapter(feed, open, { protocol: opt.protocol }, log);
  }
  if (opt.open) openScreen(url, log);
});
