# VOID PROTOCOL

**A complete pseudo-3D first-person shooter that runs inside a terminal.**

VOID PROTOCOL is written in portable C99 with no game engine, graphics library,
or terminal UI library. The world is rendered with a grid-based DDA raycaster
into a character-cell framebuffer, then painted with ANSI 256-colour escape
sequences. Walls, floors, ceilings, enemies, pickups, the weapon, menus and the
HUD are all made from text.

```
  #     #  ####  #####  ####       P R O T O C O L
  #     # #    #   #   #    #      TERMINAL COMBAT SIMULATION
  #     # #    #   #   #    #
   #   #  #    #   #   #    #
    # #   #    #   #   #    #
     #     ####  #####  ####
```

---

## Features

- Real raycasting: DDA grid traversal, perspective wall projection, depth
  shading, textured wall materials, and floor/ceiling casting.
- Four wall materials (brick, stone, tech, core) rendered with distinct
  glyphs and colour ramps.
- Adjustable field of view from 50° to 100° (default 72°).
- Smooth camera rotation, WASD movement, sprint, wall sliding, collision and
  camera bob.
- ASCII enemy sprites with a z-buffer so they are correctly hidden behind
  walls and other geometry.
- Three enemy types with detection, line-of-sight checks, BFS pathfinding
  around walls, separation, melee attacks, hit flashes and death animations.
- Animated carbine with recoil, muzzle flash, reload animation, ammo,
  cooldown, hit detection and a kill-confirming hit marker.
- Three sectors, three waves per sector, increasing enemy counts and stat
  scaling, plus Easy/Normal/Hard difficulty.
- Health and ammunition pickups, score, accuracy tracking, wave and sector
  bonuses.
- Full menu system: mission control, briefing/controls, level intro, pause,
  sector clear, game over and victory screens.
- 256-colour ANSI rendering with a double buffer. Only changed spans are
  transmitted, which keeps the display stable and nearly flicker-free.
- Native keyboard handling on Windows and a POSIX raw-terminal fallback.
- Headless self-test mode that validates maps, collision, raycasting,
  weapon logic, enemy hit detection and the renderer.

---

## Requirements

- **Windows 10 or later** with a VT/ANSI-capable console (Windows Terminal,
  or the classic console with virtual-terminal processing enabled), and GCC
  (MinGW-w64) or a compatible C99 compiler.
- **Linux / macOS / BSD**: any ANSI terminal with 256-colour support and a
  C99 compiler with `-lm`.
- Terminal size: **at least 78×24 characters**; **120×40 or larger is
  recommended**. The renderer adapts to the current window size and asks you
  to resize if the window is too small.
- No SDL, OpenGL, raylib, ncurses, SFML, or any other third-party library.

---

## Build

### With make

```sh
make            # build ./voidprotocol (voidprotocol.exe on Windows)
make run        # build and launch
make selftest   # build and run the headless self-test
make clean      # remove object files and binaries
```

On Windows with MinGW, use `mingw32-make` if `make` is not installed:

```bat
mingw32-make
voidprotocol.exe
```

### Manual GCC build

Linux/macOS:

```sh
gcc -std=c99 -O2 -Wall -Wextra -o voidprotocol \
    main.c game.c renderer.c player.c enemy.c weapon.c map.c input.c -lm
./voidprotocol
```

Windows (MinGW-w64):

```bat
gcc -std=c99 -O2 -Wall -Wextra -o voidprotocol.exe ^
    main.c game.c renderer.c player.c enemy.c weapon.c map.c input.c -lm
voidprotocol.exe
```

### Command-line options

```text
voidprotocol --help       Show controls and usage.
voidprotocol --selftest   Run the headless validation suite and exit.
```

The self-test does not need a terminal. It checks every level, spawn point,
reachable pickup, collision query, ray direction, weapon fire/reload cycle,
enemy ray hit detection, wave setup and renderer output.

---

## Controls

| Key | Action |
| --- | --- |
| `W` / `S` | Move forward / backward |
| `A` / `D` | Strafe left / right |
| `←` / `→` | Turn the camera |
| `Shift` | Sprint (hold) |
| `Space` | Fire the carbine (hold for automatic fire) |
| `R` | Reload |
| `[` / `]` | Decrease / increase field of view |
| `Esc` | Pause during play; exit from menus |
| `Enter` | Confirm menu selection / deploy / continue |
| `↑` / `↓` | Navigate menus and the pause menu |
| `←` / `→` | Change difficulty on the mission-control screen |
| `Q` | Quit from the main menu, briefing, game-over or victory screen |

The pause menu lets you resume, restart the current sector, abort to mission
control, or quit. On the game-over screen, `Enter` retries the sector and
`Esc` returns to mission control.

---

## How to play

1. Start the game and choose **START MISSION** from mission control.
2. Optionally change **DIFFICULTY** with `←` / `→` (or `Enter`).
3. Read the sector briefing and press `Enter` to deploy.
4. Clear three waves of hostiles. A new wave begins shortly after the previous
   one is eliminated.
5. Clear all three waves to finish the sector. Press `Enter` to move on.
6. Survive all three sectors to complete the mission.

Health does not regenerate. Health pickups restore 30 HP; ammunition caches
add 30 reserve rounds. Between sectors you receive a small resupply (+25 HP, a
full magazine, +12 reserve rounds).

### Enemy types

| Enemy | Profile |
| --- | --- |
| **GRUNT** | Balanced speed and health; the standard hostile. |
| **STALKER** | Fast and fragile; closes distance quickly. |
| **JUGGERNAUT** | Slow, heavily armoured, and hits hard. |

Enemies notice you when they have line of sight, and gunfire alerts nearby
hostiles even through walls. Once alerted they chase directly when they can
see you and use breadth-first pathfinding around the map when they cannot.
If a wave drags on, the remaining hostiles eventually lock onto your signal
and come hunting, so a wave cannot stall forever.

### Scoring

- Grunt: 100 points
- Stalker: 150 points
- Juggernaut: 300 points
- Health pickup: 25 points
- Ammo pickup: 15 points
- Wave clear and sector clear bonuses are added automatically.
- Accuracy is tracked per sector and across the whole mission.

Dying restarts the current sector from the score you had when the sector
began. Completed sectors are not lost.

---

## Project layout

| File | Responsibility |
| --- | --- |
| `main.c` | Terminal lifecycle, resize handling, frame loop, self-test and CLI. |
| `game.c` / `game.h` | State machine, levels, waves, scoring, pickups, HUD and menus. |
| `renderer.c` / `renderer.h` | Cell framebuffer, ANSI diff output, raycaster, sprites, weapon and UI primitives. |
| `player.c` / `player.h` | Player state, movement, collision, sprint and camera bob. |
| `enemy.c` / `enemy.h` | Enemy templates, spawning, AI, pathfinding, attacks and ray hits. |
| `weapon.c` / `weapon.h` | Ammunition, fire cadence, reload, recoil and muzzle timers. |
| `map.c` / `map.h` | Level data, collision, DDA raycasting, line of sight and spawn selection. |
| `input.c` / `input.h` | Win32 console input and POSIX raw-terminal fallback, timing and sleep. |
| `Makefile` | Build, run, self-test and clean targets. |

### Map legend

| Character | Meaning |
| --- | --- |
| `#` | Brick wall |
| `%` | Stone wall |
| `=` | Tech wall |
| `*` | Core wall |
| `.` | Walkable floor |
| `P` | Player spawn |
| `h` | Health pickup |
| `a` | Ammo pickup |

Maps are 28×20 tiles. The loader computes a reachability flood fill from the
spawn, so enemies only spawn on connected floor; the self-test also validates
that every pickup is reachable.

---

## Rendering and input notes

- The renderer keeps two full-screen `Cell` buffers (`front` and `back`). Each
  frame is composed in `back`; `renderer_present()` compares it with `front`
  and emits cursor moves, colour changes and characters only for changed
  spans. The buffers are then swapped.
- The terminal is switched to the alternate screen, the cursor is hidden, and
  autowrap is disabled. All three are restored on normal exit and on
  `SIGINT`/`SIGTERM` on POSIX systems.
- Wall projection uses the perpendicular ray distance from the DDA traversal,
  so there is no fisheye distortion. Wall texture coordinates come from the
  exact hit position along the wall.
- The floor and ceiling are cast per screen row using the same camera basis as
  the walls, producing a stable perspective grid.
- Enemy and pickup billboards are clipped per column against the wall
  z-buffer, so they cannot draw through walls.
- On Windows, input uses `ReadConsoleInput` to receive key-down and key-up
  events, including arrows and Shift. On POSIX terminals, input is read in
  non-blocking raw mode; key releases are inferred with short hold timers
  because traditional terminal protocols do not report them.
- The frame loop targets 60 FPS and clamps large delta times after a stall or
  resize.

---

## Troubleshooting

**The screen shows raw escape codes or wrong colours.**
Use Windows Terminal, or enable VT processing in the classic console. The game
requires ANSI 256-colour support. On Linux/macOS, set `TERM` to a 256-colour
terminal such as `xterm-256color`.

**The game says the terminal is too small.**
Resize the window to at least 78×24 characters. 120×40 is recommended.

**Keys do not respond.**
Run the game in a real console window, not an IDE output pane that does not
forward raw keyboard events. On Windows, click the console window first so it
has focus.

**The display flickers or tears.**
Increase the window size, close other console output, or use a hardware-
accelerated terminal. The renderer already sends only changed spans; very slow
terminals may still struggle with a large window.

**Cleanup on Windows.**
If `make clean` cannot find `rm`, delete `*.o` and `voidprotocol.exe` manually.

---

## Design constraints

This project intentionally avoids all graphics, game and terminal-UI
libraries. Everything is built from:

- C99 and the standard library,
- the Win32 console API on Windows (or `termios` on POSIX),
- ANSI/VT escape sequences,
- character cells and a 256-colour palette.

The result is a self-contained, hackable terminal FPS: change the maps in
`map.c`, add enemy templates in `enemy.c`, or restyle the HUD in `renderer.c`
and `game.c`.
