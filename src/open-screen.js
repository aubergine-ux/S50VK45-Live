const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');

const SECOND_DISPLAY = [
  'Add-Type -AssemblyName System.Windows.Forms;',
  '[System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1 |',
  "ForEach-Object { '{0},{1}' -f $_.Bounds.X, $_.Bounds.Y }",
].join(' ');

function findBrowser() {
  const { ProgramFiles: pf, 'ProgramFiles(x86)': pf86, LOCALAPPDATA: local } = process.env;
  const spots = [
    [pf, 'Google/Chrome/Application/chrome.exe'],
    [pf86, 'Google/Chrome/Application/chrome.exe'],
    [local, 'Google/Chrome/Application/chrome.exe'],
    [pf86, 'Microsoft/Edge/Application/msedge.exe'],
    [pf, 'Microsoft/Edge/Application/msedge.exe'],
  ];
  return spots
    .filter(([root]) => root)
    .map((p) => path.join(...p))
    .find((p) => fs.existsSync(p));
}

// Full screen on the second display when there is one, otherwise a car-sized window.
function openScreen(url, log) {
  const exe = process.platform === 'win32' && findBrowser();
  if (!exe) return log(`open ${url} on the car's screen`);
  execFile('powershell.exe', ['-NoProfile', '-Command', SECOND_DISPLAY], { timeout: 15000 }, (err, out) => {
    const at = /^(-?\d+),(-?\d+)/.exec(String(out || '').trim());
    const profile = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'S50VK45-Live');
    const flags = [`--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check'];
    if (at) flags.push('--kiosk', `--window-position=${+at[1] + 40},${+at[2] + 40}`, '--window-size=400,240');
    else flags.push('--window-size=816,519');
    log(at ? 'full screen on the second display, Alt+F4 closes it' : 'no second display, opening a window here');
    spawn(exe, flags, { detached: true, stdio: 'ignore' }).unref();
  });
}

module.exports = { openScreen };
