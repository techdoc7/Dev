# Apex Rush

A single-player, 3D stunt time trial built with Three.js and WebGL 2. Race through six checkpoints on each of three point-to-point tracks. Your best time for each track, selected car, map and on-screen control preference are stored in the current browser when local storage is available.

## Play

Open **ApexRush.html** in a current WebGL 2 browser. This standalone build contains the game, cars, textures, fonts and credits, and works offline. The browser needs hardware acceleration.

For the source version, serve this directory using `python -m http.server 8085 --bind 127.0.0.1` and visit `http://127.0.0.1:8085/`. The source version loads vehicle files as you select them. For a phone, use a browser that can run local HTML or open the game from a static web server reachable by the phone. The loopback URL only works on the computer running the server.

Choose **Garage** to preview the seven cars. Drag across the car to turn it. Choose **Select car** to keep it, then pick a course in **Maps**. **Back** cancels a preview. Select **Start race** and accelerate to start the clock.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate | W or ↑ | Hold Gas |
| Steer | A / D or ← / → | Hold either steering arrow |
| Brake | S or ↓ | Brake |
| Boost | Shift while accelerating | Slide from Gas up to Nitro; slide down to return to Gas |
| Barrel roll | Space in the air | Tap Roll when it lights up |
| Return to checkpoint | R | Circular arrow at the top |
| Change camera | C | Camera icon |
| Mute / unmute | M | Speaker icon |
| Pause | Esc or P | Pause icon |

The keyboard or gamepad icon on the home screen opens **Controls**. Touch controls appear automatically on touch devices and can be toggled in Controls or the pause menu. Portrait and landscape layouts both support multiple simultaneous touches.

## Racing tips

- **Sunset Bay** has wide corners. **Alpine Pass** adds a twisting straight and four jumps. **Neon Heights** has two loops, two corkscrews and tight turns.
- Steer into banked bends to keep your line. Hitting a barrier cuts speed. Loops and corkscrews keep the car on the road automatically.
- Cross the striped boost pads before takeoff. Hold a steering direction when initiating a roll to choose its direction. A clean barrel roll restores the full nitro tank.
- Missing the landing or respawning manually adds two seconds and returns you to the last checkpoint. Restart from the pause menu for a fresh time.

## Development

`index.html` loads the modules in `src/` with a local Three.js import map. `course.js` defines the three paths, `race.js` the driving simulation, and `track.js`, `world.js` and `car.js` the 3D scene. The lobby, HUD, sound and touch input have separate modules. Vehicle ratings are arcade tuning values.

After editing the sources, run `python build.py` with **esbuild** on `PATH` or the `ESBUILD` environment variable pointing to its executable. This regenerates `ApexRush.html`. No build tool is needed to play the existing game.

See [CREDITS.md](CREDITS.md) for model authors, asset licenses and modifications. Keep the attribution and license notices with redistributed copies.
