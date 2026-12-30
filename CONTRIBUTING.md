# Help add your car

Run it on your car and [open an issue](https://github.com/aubergine-ux/S50VK45-Live/issues/new) with:

- Year, model and engine
- The adapter you used and the version it reports
- What showed up, and what stayed as a dash
- The text from the program window

"It didn't work" is still useful. So is "it worked first try".

## Before you plug in

- Do it parked, with the parking brake on.
- Use an adapter that lets you pick the protocol. If this program refuses yours, it's for a reason.
- If the dash lights up, unplug the adapter and restart the car.

## Changing the code

1. `npm install`, then `npm test`.
2. Try it with `npm run demo`.
3. Keep it read-only. Nothing in here should send anything but live data requests and stored code requests. There's a test for that.

Trouble code names live in `public/app.js`. Short, plain descriptions are welcome.
