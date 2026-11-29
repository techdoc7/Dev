# Wildsignal — The Verdant Frontier

A first-person exploration game set in **Halcyon Reach**, an alpine valley with five survey locations, six field finds, and a flying companion named Wisp. The overview looks into the live Three.js scene: its five viewpoints show the same terrain, structures, and water that you explore on foot.

## Run the game

Requires **Python 3.9+** and a modern desktop browser with WebGL 2. From the project directory:

```sh
python server.py
```

Open **http://127.0.0.1:8000/** and choose **Enter world**. No npm install, build step, API key, or asset download is required. The server accepts `--port 8080` if you need a different port. Use the HTTP address rather than opening `index.html` directly.

Audio starts muted. Use the speaker in the header or **Settings → Environmental audio** to enable the synthesized soundscape.

## Controls

| Action | Control |
| --- | --- |
| Walk / look | WASD / mouse |
| Sprint / jump | Shift / Space |
| Examine, collect, open, or activate | Aim at the object and press **E** |
| Board the survey skiff / step ashore | **E** at the boat / beside the pier or a low bank |
| Row forward / reverse; steer | **W / S**; **A / D** (or arrow keys). Mouse looks around independently. |
| Speak to Wisp | **C** |
| Field journal / survey map | **J** / **M** |
| Field guide | **H** |
| Pause and release the mouse | **Esc** |

The play button requests pointer lock. If the browser disallows capture, hold the left mouse button and drag to look. Panels release the mouse; closing a panel returns to exploration.

## Exploring the valley

- **Lumen Lake:** Look for the keeper’s survey lens at the pier, then board the skiff to row across the lake. It stays where you land, and saving mid-crossing resumes you aboard.
- **Whisperwood:** The western trail passes through firs, broadleaf stands, flowers, and an amber mushroom grove.
- **The Sunken Archive:** Cross the timber bridge to the island. Read the sentinel’s inscription and align three glyphs to open the chamber.
- **Alderwick:** Explore the cottages on the eastern shore. Doors and shutters operate, and the keeper’s log offers a lead.
- **Veilfall Grotto:** Follow the western shore to the waterfall, stream, and lantern-marked cave.

Pin a location in the journal for a world-space objective marker. The overview’s **Field progress** measures five discoveries plus six finds, including the archive seal. You can reach 100% in any order, apart from the archive’s own lock-and-treasure sequence.

The game saves position, heading, time of day, pinned destination, finds, discovered locations, and settings to `wildsignal.field.v1` in localStorage. Conversation history and the current visit log last for the session. Use the same browser and server address to resume a save.

## Wisp: local and external AI

**Local field intelligence** is the default. Wisp uses the nearest landmark, compass bearing, distance, journal, and puzzle state to answer questions and suggest an unexplored destination. It also records observations when you discover a location or recover an artifact.

For model-generated replies, set **`OPENAI_API_KEY` in the server process environment**, then start or restart `server.py`. For example, in PowerShell:

```powershell
$env:OPENAI_API_KEY = Read-Host 'OpenAI API key'
python server.py
```

The default model is `gpt-4o-mini`; override it with `OPENAI_MODEL` if needed. The chat panel displays **AI uplink** when configured. The Python backend calls the OpenAI Chat Completions API over HTTPS. Only the question, recent conversation, and game context are sent. Failed or timed-out requests fall back to local responses.

The key never appears in a browser response or frontend file. The included server listens on loopback, serves only game assets and the entry page, and accepts same-origin JSON chat requests. `GET /api/status` reports whether a key is configured, without returning its value.

For a local-only companion, the frontend also works on a standard static HTTP server. Three.js, the GLB model, fonts, elevation data, textures, and other runtime assets are bundled locally.

## Source map

| Path | Responsibility |
| --- | --- |
| `index.html`, `css/` | Opening overview, HUD, telemetry, responsive panels, typography |
| `js/main.js` | Game lifecycle, input routing, raycast interactions, rendering, disposal |
| `js/land.js`, `js/terrain.js`, `js/relief.js` | Survey sites, trails, terrain sampling, textured elevation mesh |
| `js/environment.js`, `js/water.js` | Sky lighting, solar cycle, birds, shoreline water and planar reflections |
| `js/vegetation.js`, `js/conifers.js`, `js/nature.js` | Forest and meadow models, layered fir silhouettes, wildlife and distance-based detail |
| `js/landmarks.js`, `js/craft.js`, `js/geometry.js` | Architecture, skiff, grotto, artifacts, mechanisms, spatial collision index |
| `js/player.js`, `js/skiff.js` | First-person movement, rowing and steering, landings and collision |
| `js/waterfall.js` | Veilfall streambed, falling water, spray and downstream foam |
| `js/ai-companion.js`, `server.py` | GLB familiar, following behavior, local knowledge and server-side AI integration |
| `js/exploration.js`, `js/map.js`, `js/ui.js` | Persistent journal, map, controls, settings and chat |
| `js/audio.js` | Web Audio wind, water, birds, cave tones, footsteps, chimes, and sparse music |

**Rendering:** Firs keep their trunks and branches as you approach or circle them. Trail specimens use individual needle sprays; the rest of the forest uses fixed clusters baked from those sprays. Stands outside the view can be culled together. Only the lake reflection uses camera-facing tree silhouettes. At Veilfall, the cascade follows the actual cliff ledges, with spray and foam at the foot of each stream. Mossy boulders, ferns, meadow grass and flowers share instanced meshes. Cottages have normal-mapped slate and masonry, and the archive has fluted columns, beveled stonework and carved glyphs.

Choose **High** in Settings for the full northern mountain mesh and the largest radius and budget for detailed plants and rocks. Performance mode reduces those budgets and reflection resolution, and disables dynamic shadows. The lake still updates every visible frame using its own lightweight landscape. Models and textures are bundled locally; no asset-service connection is needed to play.

## Verification

`tests/smoke.py` drives a real Chromium browser through the main menu, settings, audio, pointer lock, movement, jump, map, journal, Wisp chat, all five discoveries, all six finds, doors, shutters, notes, and the glyph puzzle. It checks 100% completion, save restoration, a narrow viewport, missing assets, and browser errors. To keep the test short, it places the player near each interaction and uses the production raycast and E key.

With the server running in local companion mode:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

Set `CHROME_PATH` to use an existing Chrome executable, or `WILDSIGNAL_URL` to test a different local address. These dependencies are only needed for the automated checks.

## Asset credits

- **Three.js r176**, GLTFLoader, BufferGeometryUtils and RoundedBoxGeometry: Three.js authors, MIT. License in `js/vendor/LICENSE.txt`.
- **Terrain relief:** [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), Terrarium elevation samples from the Teton Range, resampled and reshaped for the fictional valley. See the [terrain data sources and attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Alpine surface imagery:** USDA, USGS, [The National Map: Orthoimagery](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer), June 2024 service attribution. Imagery is mapped onto the mountain geometry.
- **Materials and sky:** Poly Haven, CC0: [Forest Floor](https://polyhaven.com/a/forest_floor), [Rock Face 03](https://polyhaven.com/a/rock_face_03), [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), [Brown Planks 03](https://polyhaven.com/a/brown_planks_03), and [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky). Downsampled for local delivery.
- **Forest and meadow:** `assets/models/highland-nature.glb` adapts Poly Haven’s [Fir Tree 01](https://polyhaven.com/a/fir_tree_01), [Fern 02](https://polyhaven.com/a/fern_02), [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), [Flower Gazania](https://polyhaven.com/a/flower_gazania), [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) and [Rock Face 02](https://polyhaven.com/a/rock_face_02), all CC0. `assets/models/forest-fir.glb` and the reflected tree silhouette derive from the same fir. Alder bark and leaf sprays use [Tree Small 02](https://polyhaven.com/a/tree_small_02).
- **Cottages:** Poly Haven’s [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) and [Plaster Stone Wall 02](https://polyhaven.com/a/plaster_stone_wall_02), CC0.
- **Fonts:** DM Sans, Fraunces, and IBM Plex Mono, SIL Open Font License. License files are in `assets/fonts/`.
- **Project-authored assets:** Wisp’s GLB model, architecture, skiff, map graphics, interface icons, shaders, narrative, and synthesized audio.
