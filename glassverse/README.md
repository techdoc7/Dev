# GLASSVERSE

A first-person, single-scene WebGL world of glass architecture. You arrive on the Meridian Walkway, overlooking the Infinite Tower. The causeways lead to a crystal forest, the southern ocean, mountain trails, a domed palace, and an underground gallery. There are 24 collectible field notes, four in each region.

## Run locally

Requires **Node.js 22.12 or newer**, npm, and a browser with WebGL 2 and hardware acceleration. All runtime scenery, fonts, and lighting assets ship with the application.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. Express serves both the Vite development client and the guide API. The default host is loopback; set `HOST=0.0.0.0` to test on another device on your network.

For the production build:

```sh
npm run build
npm start
```

The production server serves `dist/` and the same API. `PORT` defaults to `5173`. Deploy the Node server behind HTTPS for browser features that require a secure context. Serving `dist/` alone does not provide the companion API.

## Explore

| Action | Control |
| --- | --- |
| Walk / look | WASD or arrow keys / click the scene to capture the mouse |
| Release the mouse | Escape |
| Sprint / jump | Shift / Space |
| Swim | Look up or down while moving; Space ascends, X dives |
| Examine a specimen | Look at it from within 5.8 m, then E or click |
| Atlas / journal | M / J |
| Talk to GLASS | G |
| First person / cinematic | C |
| Fullscreen | F |
| Hide / show HUD | H, the eye button, or **Settings → Display → Show HUD** |

On touch devices, use the left thumbstick, drag the scene to look, and use the jump and examine buttons on the right. Tap the upper-right corner to restore a hidden HUD. The restore hint fades away for a clean view; walking, looking, and cinematic playback continue with the interface hidden. HUD visibility is remembered between visits. Browsers that decline pointer lock support drag-to-look. A preview of the opening vista is displayed during GPU initialization, then gives way to the live scene.

Select a landmark on the **World Atlas** and choose **Set waypoint**. The atlas plots the connected walkways and the HUD gives the next heading. Cancel with the waypoint’s × button. Navigation never teleports the visitor. Cinematic mode tours five regions and returns the camera to the original player position.

Collected specimens have a field note in the **Journal**. Aim at an unrecorded specimen to reveal its interaction prompt. Settings and discoveries persist in local storage; chat history is session-scoped. Sound starts only after a user gesture; the speaker button unmutes it.

## Connect a model

Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell). Set the following **on the server**, then restart it:

```dotenv
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_API_KEY=your-server-side-key
```

`AI_BASE_URL` must support OpenAI-compatible **Chat Completions with function calling**. The adapter in `server/ai/GlassAgent.js` sends real HTTP requests to the configured model. To change protocols, replace the `AIService.complete(messages, signal)` adapter. Do not put credentials in `VITE_` variables.

- **Model link · live:** GLASS sends the conversation and a validated world snapshot to the configured provider. A provider failure is shown as an error; it does not silently substitute a scripted answer.
- **Field guide · demo mode:** without a key, the clearly labeled local guide answers geography questions, identifies nearby specimens, plots routes, and changes lighting or camera mode on request. This mode is deterministic and does not contact an AI model.
- **Guide server offline:** the client reports an unavailable API separately from demo mode.

The server exposes `GET /api/status` and `POST /api/chat`. It limits request size, validates coordinates, IDs, modes, and settings with Zod, checks browser origins, rate-limits requests, and enforces a 25-second provider budget. A bounded in-memory session store retains at most six conversation turns for one hour. Sessions use an HttpOnly, SameSite cookie. Conversation memory is intentionally not shared between independent server processes.

The nine tools are `get_player_location`, `get_current_region`, `get_nearby_landmarks`, `get_available_discoveries`, `get_world_information`, `navigate_to_landmark`, `set_camera_mode`, `set_environment_preset`, and `show_discovery`. Server and client validate application actions. A tool cannot execute code or mark a specimen as collected. Speech recognition and spoken replies use the browser’s Web Speech implementations where available.

## Graphics and world construction

- One Three.js scene, seeded architectural modules, shared primitives, and region-local instancing. A simplified distant grove gives way to individually branched glass trees near the forest. Surrounding regions are built on approach without changing scenes.
- `GlassMaterialFactory` supplies clear, frosted, crystal, iridescent, tinted, and microtextured materials. Layered facade shaders combine sky, neighbouring buildings, Fresnel reflection, parallax interior floors, structural bracing, and fine pane seams. Landmark crowns have distinct polished cut faces.
- Local HDR illumination and PMREM provide physical-material reflections. A baked city probe reflects the surrounding skyline. The ocean and elevated walkways have separate, filtered planar reflections. Both follow the current camera before every moving frame, including cinematic shots. Adjoining bridge tangents blend continuously. While the camera is stationary the images can be reused between ambient updates; quality controls reflection resolution rather than introducing camera lag.
- **Low:** reduced reflection resolution and particles, no dynamic shadow maps or physical transmission. **Medium:** balanced reflections, soft shadow maps, 320 motes. **High:** selective physical transmission and dispersion, 2048px shadows, 640 motes, and an EffectComposer chain with restrained bloom, tone mapping, and a fixed-sample edge antialiasing pass.
- The renderer adjusts pixel ratio to frame time, pauses while hidden, and disposes scene and render-target resources on exit. Procedural sky and mountain relief are available if asset decoding fails. If the browser cannot create a WebGL context, the interface explains the problem and offers reconnection.
- The player controller integrates acceleration, gravity, jumping, ground contact, swimming, and substepped collision with spatially indexed walls, columns, tower footprints, and world boundaries. Cinematic shots use Catmull–Rom paths and GSAP transitions independently of the player body.
- Ambient audio, crystalline music, footfalls, discovery chimes, and environmental reverberation are synthesized with Web Audio. No external audio service is required.

## Code map

| Path | Responsibility |
| --- | --- |
| `shared/world.js` | Canonical regions, landmarks, specimen IDs, lore, and geographical boundaries |
| `src/core/` | Renderer, world streaming, assets, instancing, camera sequences |
| `src/materials/` | Glass material factory and GLSL optical effects |
| `src/environments/` | City, bridges, relief, ocean, palace, cave, reef, and forest construction |
| `src/player/` | Input, locomotion, swimming, and collision |
| `src/systems/` | Raycast discoveries, local persistence, walking routes, and audio |
| `src/ui/`, `src/ai/` | Atlas, journal, settings, chat, speech, and the floating companion |
| `server/` | Express, model adapter, bounded sessions, validation, and tool registry |

## Dependencies

Exact versions are pinned in `package.json` and `package-lock.json`.

| Package | Version | Use |
| --- | --- | --- |
| `three` | 0.178.0 | WebGL 2, physical materials, RGBE/GLTF loaders, PMREM, planar reflection, postprocessing |
| `gsap` | 3.13.0 | Camera and UI transitions |
| `express` | 5.1.0 | Same-origin application and API server |
| `express-rate-limit` | 7.5.1 | Chat request limits |
| `zod` | 3.25.76 | Context and tool validation |
| `dotenv` | 16.6.1 | Server environment configuration |
| `vite` | 7.3.1 | Development middleware and production bundling |

## Verification

```sh
npm test
npm run build
```

The regression suite samples every landmark route against the generated architecture and terrain, checks all 24 specimen locations, exercises substepped collision, verifies moving-camera reflection updates and continuous bridge planes, validates tool restrictions, and performs a complete HTTP model/tool/result exchange against a test provider. A paid provider call requires your own key; passing the adapter test does not verify that credential or account quota.

## Asset credits

- **Industrial Sunset (Pure Sky)** — Sergej Majboroda, sky edits by Jarod Guest, [Poly Haven](https://polyhaven.com/a/industrial_sunset_puresky), CC0. The 2K RGBE panorama is bundled locally.
- Northern relief is resampled from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) around the Mont Blanc massif, re-scaled and shaded as crystalline terrain. **Produced using Copernicus data and information funded by the European Union — EU-DEM layers.** SRTM and GMTED2010 data courtesy of the U.S. Geological Survey. See the [terrain source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Manrope**, **Instrument Serif**, and **IBM Plex Mono** are self-hosted under the SIL Open Font License. Each font’s license is included in `public/assets/fonts/`.
- Architecture, specimens, companion, materials, map, iconography, and sound design are generated or authored for GLASSVERSE.
