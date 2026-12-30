# PWA Camera

**[Open the app](https://lucatib.github.io/pwa-camera/)**

<img src="docs/screenshot.jpg" width="160" alt="The app framing a printed circuit board, with the zoom slider and the Capture frame and Stop buttons">

A browser-based laboratory camera for inspecting printed circuit boards, reading component markings and streaming video to external analysis tools.

Built with Blazor WebAssembly (.NET 10), JavaScript camera APIs and WebRTC.

## Features

- Select any camera lens exposed by the browser, including an ultra-wide or macro-capable lens when available.
- Live preview with capability-based zoom, focus, exposure and torch controls.
- Grayscale and high-contrast preview filters.
- Capture an unfiltered PNG at the current video resolution.
- Send video without audio using WebRTC and a WHIP-compatible receiver.
- Ask the camera for 4K, or Full HD, as chosen in Settings; the browser and device decide what they deliver.
- Open the link in the QR code shown by [KiCad MCP](https://github.com/lucatib/kicad-mcp) to start streaming to it, also from another network.
- View camera settings and capabilities for device diagnostics.
- While KiCad MCP grabs close-ups of a board, show which way to move, the square asked for and what is already covered. No button to press: a whole-board picture that does not come by itself is asked for after a few seconds.

Camera access requires HTTPS (or localhost). Camera behavior varies by device and browser. Preview filters do not alter captured images or the transmitted video.

## Getting started

Install the .NET 10 SDK.

```sh
dotnet restore
dotnet run --urls https://localhost:5001
```

For mobile testing, publish the application:

```sh
dotnet publish -c Release
```

Serve `bin/Release/net10.0/publish/wwwroot` over HTTPS with a certificate trusted by the phone. Open the URL in Safari on iOS or Chrome on Android, select **Start camera**, and grant camera permission.

## Streaming

With KiCad MCP, scan the QR code it shows with the phone's own camera and open the link: after you confirm the address, streaming starts by itself. With the app already open, **Start with QR** reads the same code. KiCad MCP opens a temporary HTTPS address for each scan, so there is no certificate to install and nothing to type. On the same network the video goes straight to the computer; otherwise, as on mobile data, the app sends JPEG frames through that HTTPS address, up to 5 a second.

For any other receiver, press **Start streaming**: it opens **Settings** at the address. Enter an HTTPS WHIP endpoint from a compatible receiver, such as a configured MediaMTX server, and press **Publish**. The app uses an SDP offer/answer without trickle ICE. The receiver must allow the frontend origin via CORS, expose the Location response header, and be reachable over the negotiated ICE transport.

Do not expose an unauthenticated receiver to the public internet. The app is intended for a trusted laboratory network; authentication and TURN configuration are not implemented yet.

## MCP integration

The intended architecture keeps the existing Any Camera source independent of the new WebRTC source. Both will feed the same server-side frame processing and component recognition pipeline. KiCad MCP receives and processes the video; this app only sends it.

## Mobile verification checklist

Test independently on iOS Safari and Android Chrome:

- Camera permission, lens selection and rear-camera macro focus.
- Zoom, focus distance, exposure and torch where reported by the browser.
- Actual resolution, frame rate, preview filters and PNG capture.
- WHIP publishing and disconnect against a configured receiver.

## Roadmap

- Full-resolution still photography and optional filtered output.
- Authenticated streaming and configurable STUN/TURN.
- MCP commands, frame acquisition and component recognition.
- Complete PWA installation support with icons and offline application caching.
- Automated builds and device testing.

The camera starts by itself only from a link with a receiver address, after you confirm it.

## License

PWA Camera is released under the [MIT License](LICENSE). It includes [jsQR](https://github.com/cozmo/jsQR) 1.4.0, under the [Apache License 2.0](wwwroot/lib/jsqr/LICENSE).
