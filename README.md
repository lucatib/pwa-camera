# PWA Camera

A phone camera for circuit boards, in a web page: nothing to install. It streams live to
[KiCad MCP](https://github.com/lucatib/kicad-mcp), which leads you over the board square by square and takes the pictures by itself.

**[Launch the camera](https://lucatib.github.io/pwa-camera/)** (on a phone: iPhone or Android)

## The squares

<img src="docs/guide.jpg" width="720" alt="Three phone screens: an arrow leading to square 16 of 28, the same square outlined in green, and the finished map with all 28 squares covered">

1. **Frame the whole board.** KiCad MCP finds its outline and divides it into numbered squares by itself: 4 x 7 on this board.
2. **Follow the arrow.** It leads to the next square, marked in yellow on the map. Move close, without stopping: every sharp close-up of a part not yet covered is saved, with no button to press.
3. **Watch the map turn green.** The outline goes green with "Slower…" when the picture is blurred. **Skip** leaves a square out. When every square is covered, the board is done.

KiCad MCP can then join the close-ups into one detailed picture of the board, to read markings and follow tracks.

<sub>The app's screens drawn over an [example photo](https://github.com/lucatib/kicad-mcp/tree/main/examples/raise_fd10), with squares, arrow and map computed by KiCad MCP's guide.</sub>

## Start

Ask KiCad MCP for a board scan, point the phone's own camera at the QR code it shows, open the link and confirm: streaming starts by itself. With the app already open, **Start with QR** reads the same code.

On the same network the video goes straight to the computer. From another one, or on mobile data, the app sends pictures through a temporary HTTPS address, up to 5 a second.

## Also

- Asks the camera for 4K, or Full HD, as chosen in Settings; the phone and browser decide what they deliver.
- Lens, zoom, focus, exposure and torch, where the browser offers them.
- Grayscale and high-contrast preview filters, for component markings. They do not change the pictures or the video.
- **Capture frame** takes a picture at the video's resolution and shows it: **Save** downloads it as a PNG, **Back** leaves it. It works also without KiCad MCP.
- Can be added to the Home Screen, from Safari's Share menu or Chrome's menu. Once opened with a network, it also opens without one.

## Other receivers

**Start streaming** opens Settings: enter the HTTPS address of a WHIP receiver, such as MediaMTX, and press **Publish**. The receiver must allow the app's origin via CORS, expose the `Location` header and be reachable over WebRTC; the app does not use trickle ICE or TURN. There is no authentication: use it on a network you trust, and do not expose the receiver to the internet.

## Development

Blazor WebAssembly, with the .NET 10 SDK:

```sh
dotnet run --urls https://localhost:5001
dotnet publish -c Release
```

To try it on a phone, serve `bin/Release/net10.0/publish/wwwroot` over HTTPS with a certificate the phone trusts: browsers give access to the camera only over HTTPS or on localhost.

## License

[MIT](LICENSE). Includes [jsQR](https://github.com/cozmo/jsQR) 1.4.0, under the [Apache License 2.0](wwwroot/lib/jsqr/LICENSE).
