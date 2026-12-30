<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo-light.svg" alt="S50VK45-Live, with a cheetah inside a tachometer" width="560">
</picture>

### Live engine data for the first-gen FX45, on the factory nav screen

S50 is the chassis. VK45 is the V8. The cheetah is what Infiniti called the FX: the Bionic Cheetah.

[![CI](https://img.shields.io/github/actions/workflow/status/aubergine-ux/S50VK45-Live/ci.yml?branch=main&style=flat-square&label=tests&labelColor=1a0a2e&color=6b21a8)](https://github.com/aubergine-ux/S50VK45-Live/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-6b21a8?style=flat-square&labelColor=1a0a2e)](LICENSE)
[![Node 18 or newer](https://img.shields.io/badge/node-18%2B-6b21a8?style=flat-square&labelColor=1a0a2e)](package.json)
[![Adapter: ELM327](https://img.shields.io/badge/adapter-ELM327-6b21a8?style=flat-square&labelColor=1a0a2e)](#what-you-need)

<img src="docs/tour.gif" alt="A simulated drive: speed climbing, the engine page, reading two trouble codes, then an overheating warning filling the screen" width="720">

<a href="https://aubergine-ux.github.io/S50VK45-Live/"><img src="https://img.shields.io/badge/Try_the_live_demo-c084fc?style=for-the-badge&labelColor=c084fc" alt="Try the live demo" height="44"></a>

</div>

## What it does

<table>
  <tr><td align="center">🏁</td><td><b>Readable at a glance</b></td><td>Huge speed, rpm, coolant and battery, sized for an older dash screen.</td></tr>
  <tr><td align="center">🩺</td><td><b>A plain verdict</b></td><td>"Engine OK" or "Lean, both banks", worked out from the fuel trims on each side of the V8.</td></tr>
  <tr><td align="center">🔎</td><td><b>Codes in English</b></td><td>P0171 comes with "Running lean, bank 1" next to it.</td></tr>
  <tr><td align="center">🚨</td><td><b>Warnings you can't miss</b></td><td>Overheating or a charging problem takes over the whole screen.</td></tr>
  <tr><td align="center">⏱️</td><td><b>No stale numbers</b></td><td>A reading that stops updating turns into a dash.</td></tr>
  <tr><td align="center">📐</td><td><b>Fits the factory screen</b></td><td>Line the picture up with the bezel, shift it, or dim it for night driving.</td></tr>
  <tr><td align="center">🔒</td><td><b>Read-only</b></td><td>It asks for live data and stored codes. It can't clear codes or change anything in the car.</td></tr>
</table>

## The screens

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/drive.png" alt="Drive screen with speed, rpm, coolant, battery and an Engine OK verdict"><br><b>Drive</b></td>
    <td align="center" width="50%"><img src="docs/engine.png" alt="Engine screen with coolant, intake air, battery, both fuel trims and load"><br><b>Engine</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/codes.png" alt="Codes screen listing P0171 and P0174 with plain descriptions"><br><b>Codes</b></td>
    <td align="center"><img src="docs/warning.png" alt="Full screen overheating warning at 245 degrees Fahrenheit"><br><b>Warning</b></td>
  </tr>
</table>

Screenshots are from the simulated drive.

## What you need

- A first-gen FX. It's built around a 2006 FX45. Other cars that speak ISO 9141-2 or KWP2000 might work, but nobody has tried yet. CAN isn't supported, and US cars had to use it by 2008.
- A USB ELM327 adapter that supports those older protocols.
- A laptop or small PC with [Node.js](https://nodejs.org) 18 or newer.
- For the factory screen, a video interface that adds an HDMI input to the car's nav display. Without one, it runs in a window or on any other monitor.
- A USB knob, clicker or keyboard. The factory joystick only talks to the factory nav.

## Get started

1. Download this repo with **Code → Download ZIP** and unzip it.
2. Plug the adapter into the car and the laptop, then turn the key on.
3. On Windows, double-click `start.cmd`. Everywhere else:

```sh
npm install
npm start
```

No car handy? `npm run demo` drives a pretend one.

| Control | Does |
| --- | --- |
| Arrows, scroll, Page Up / Page Down | Change screen, or change a setting |
| Enter or Space | OK |
| Esc | Back to Drive |

> [!IMPORTANT]
> Set it up while parked. Some cheap cables ignore the protocol setting and hunt across every bus in the car, which can light up the dash. This checks the adapter first and refuses to use one that won't stay put. If warning lights still come on, unplug it.

## Where it's at

| Part | Status |
| --- | --- |
| Screens, warnings and code reading | Tested against a simulated car |
| The adapter reader | Tested against a simulated adapter, not on a real FX45 yet |
| HDMI interface on the factory screen | Not tried yet |

This car's diagnostic line is slow. Expect about two readings a second, with rpm getting every other one.

<details>
<summary><b>Options</b></summary>

<br>

| Flag | Default | Does |
| --- | --- | --- |
| `--serial COM6` | found by itself | Adapter port. Needed if more than one is plugged in |
| `--baud 38400` | `38400` | Adapter speed |
| `--protocol 3` | `3` | `3` ISO 9141-2, `4` KWP slow init, `5` KWP fast init |
| `--bridge ws://localhost:8765` | off | Read from another program that already has the adapter open |
| `--demo` | off | Pretend car |
| `--open` | off | Open the screen, on the second display if there is one |
| `--port 8766` | `8766` | Web port. Only this computer can reach it |

They work with `start.cmd` too: `start.cmd --serial COM6`.

</details>

<details>
<summary><b>Development</b></summary>

<br>

```sh
git clone https://github.com/aubergine-ux/S50VK45-Live.git
cd S50VK45-Live
npm install
npm test
npm run demo
```

Then open http://localhost:8766.

| Path | What's there |
| --- | --- |
| `src/elm.js` | Talks to the adapter |
| `src/decode.js` | Turns replies into numbers and codes |
| `src/feed.js` | Keeps the latest values, reconnects |
| `src/server.js` | Serves the screen and the live stream |
| `src/fake-adapter.js` | The pretend car |
| `public/` | The screen itself, plain HTML, CSS and JS |

</details>

## Help add your car

If you have an S50 FX, or anything else from that era, the most useful thing you can do is run it and say what happened. [CONTRIBUTING.md](CONTRIBUTING.md) has the short list of what to include.

---

<div align="center">

[MIT](LICENSE) · Made by [Aubergine-UX](https://github.com/aubergine-ux) · [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) font under the [OFL](public/fonts/OFL.txt)

Not affiliated with Infiniti or Nissan.

</div>
