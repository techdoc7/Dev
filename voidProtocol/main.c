/*
 * main.c - terminal lifecycle, frame loop and an optional headless self-test.
 */
#include "game.h"
#include "input.h"
#include "renderer.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define MIN_TERMINAL_WIDTH 78
#define MIN_TERMINAL_HEIGHT 24
#define TARGET_FRAME_TIME (1.0 / 60.0)

static void draw_terminal_warning(Renderer *renderer, int width, int height)
{
    char buffer[96];
    renderer_begin_frame(renderer);
    renderer_clear(renderer, COL_DANGER, COL_MENU_BG);
    renderer_text_center(renderer, renderer->height / 2 - 2,
                         "TERMINAL TOO SMALL", COL_DANGER, COL_MENU_BG);
    snprintf(buffer, sizeof(buffer), "NEED AT LEAST %dx%d", width, height);
    renderer_text_center(renderer, renderer->height / 2,
                         buffer, COL_WARN, COL_MENU_BG);
    snprintf(buffer, sizeof(buffer), "CURRENT SIZE %dx%d",
             renderer->width, renderer->height);
    renderer_text_center(renderer, renderer->height / 2 + 1,
                         buffer, COL_MENU_FG, COL_MENU_BG);
    renderer_text_center(renderer, renderer->height / 2 + 3,
                         "RESIZE THE WINDOW TO CONTINUE",
                         COL_ACCENT, COL_MENU_BG);
    renderer_present(renderer);
}

static int run_self_test(void)
{
    Game game;
    InputState input;
    Renderer renderer;
    int level;
    int failures = 0;

    srand(12345);
    game_init(&game);

    memset(&input, 0, sizeof(input));
    input.pressed[KEY_ENTER] = true;
    game_update(&game, &input, 0.016f);
    if (game.state != GAME_STATE_LEVEL_INTRO) {
        printf("FAIL: new game did not reach level intro\n");
        ++failures;
    }

    memset(&input, 0, sizeof(input));
    input.pressed[KEY_ENTER] = true;
    game_update(&game, &input, 0.016f);
    if (game.state != GAME_STATE_PLAYING) {
        printf("FAIL: level intro did not start gameplay\n");
        ++failures;
    }
    if (enemy_count_alive(&game.enemies) == 0) {
        printf("FAIL: first wave has no enemies\n");
        ++failures;
    }
    if (game.map.pickup_count == 0) {
        printf("FAIL: no pickups parsed from level\n");
        ++failures;
    }

    /* Exercise movement, shooting and enemy AI without a terminal. */
    {
        int frame;
        for (frame = 0; frame < 900; ++frame) {
            memset(&input, 0, sizeof(input));
            input.down[KEY_W] = (frame / 90) % 2 == 0;
            input.down[KEY_SPACE] = true;
            if (frame % 180 == 90) {
                input.pressed[KEY_R] = true;
            }
            game_update(&game, &input, 1.0f / 60.0f);
            if (game.state == GAME_STATE_GAME_OVER) {
                break;
            }
        }
        if (game.player.x < 0.0f || game.player.y < 0.0f ||
            game.player.x >= (float)game.map.width ||
            game.player.y >= (float)game.map.height) {
            printf("FAIL: player left the map\n");
            ++failures;
        }
    }

    if (!renderer_init(&renderer, 100, 35)) {
        printf("FAIL: renderer allocation\n");
        return 1;
    }
    renderer_begin_frame(&renderer);
    renderer_draw_world(&renderer, &game.map, &game.player,
                        &game.enemies, game.time);
    {
        int i;
        int non_space = 0;
        for (i = 0; i < renderer.width * renderer.height; ++i) {
            if (renderer.back[i].ch != ' ') {
                ++non_space;
            }
        }
        if (non_space < 100) {
            printf("FAIL: renderer produced too few glyphs (%d)\n", non_space);
            ++failures;
        }
    }
    renderer_shutdown(&renderer);

    /* Validate every map, its spawn and reachable pickups. */
    for (level = 0; level < LEVEL_COUNT; ++level) {
        Map map;
        Player player;
        RayHit hit;
        int direction;
        int i;

        map_load(&map, level);
        if (map.width < 8 || map.height < 8) {
            printf("FAIL: level %d dimensions\n", level + 1);
            ++failures;
        }
        if (map_is_wall(&map, (int)map.spawn_x, (int)map.spawn_y)) {
            printf("FAIL: level %d player spawn is inside a wall\n", level + 1);
            ++failures;
        }
        for (direction = 0; direction < 8; ++direction) {
            float angle = (float)direction * 3.14159265f / 4.0f;
            if (!map_raycast(&map, map.spawn_x, map.spawn_y,
                             cosf(angle), sinf(angle), 40.0f, &hit)) {
                printf("FAIL: level %d ray %d missed every wall\n",
                       level + 1, direction);
                ++failures;
            }
        }
        for (i = 0; i < map.pickup_count; ++i) {
            int px = (int)map.pickups[i].x;
            int py = (int)map.pickups[i].y;
            if (!map.reachable[py][px]) {
                printf("FAIL: level %d pickup %d is unreachable\n",
                       level + 1, i);
                ++failures;
            }
        }
        player_init(&player, map.spawn_x, map.spawn_y, map.spawn_angle);
        if (map_is_solid_circle(&map, player.x, player.y, PLAYER_RADIUS)) {
            printf("FAIL: level %d spawn collides\n", level + 1);
            ++failures;
        }
    }

    /* Weapon and enemy ray tests. */
    {
        Weapon weapon;
        EnemyManager enemies;
        Map map;
        Player player;
        int index;
        float distance = 0.0f;

        weapon_init(&weapon);
        if (!weapon_fire(&weapon) || weapon.mag != WEAPON_MAG_SIZE - 1) {
            printf("FAIL: weapon fire\n");
            ++failures;
        }
        weapon_start_reload(&weapon);
        weapon_update(&weapon, 2.0f);
        if (weapon.mag != WEAPON_MAG_SIZE) {
            printf("FAIL: weapon reload\n");
            ++failures;
        }

        map_load(&map, 0);
        player_init(&player, map.spawn_x, map.spawn_y, 0.0f);
        enemy_manager_reset(&enemies);
        enemy_manager_spawn(&enemies, ENEMY_BASIC,
                            player.x + 2.5f, player.y,
                            1.0f, 1.0f, 1.0f);
        index = enemy_manager_raycast(&enemies, player.x, player.y,
                                      1.0f, 0.0f, 10.0f, &distance);
        if (index != 0 || distance <= 0.0f) {
            printf("FAIL: enemy ray hit detection\n");
            ++failures;
        }
    }

    if (failures == 0) {
        printf("SELFTEST PASS: maps, raycasting, waves, AI, weapon and renderer\n");
        return 0;
    }
    printf("SELFTEST FAILED: %d problem(s)\n", failures);
    return 1;
}

static void print_help(void)
{
    printf("VOID PROTOCOL - terminal raycasting FPS\n\n");
    printf("Usage: voidprotocol [--selftest] [--help]\n\n");
    printf("Controls:\n");
    printf("  W/S          move forward/backward\n");
    printf("  A/D          strafe left/right\n");
    printf("  LEFT/RIGHT   turn camera\n");
    printf("  SHIFT        sprint\n");
    printf("  SPACE        fire\n");
    printf("  R            reload\n");
    printf("  [ / ]        adjust field of view\n");
    printf("  ESC          pause / resume (exit from menus)\n");
    printf("  ENTER        confirm menu selection / deploy / continue\n");
    printf("  UP / DOWN    navigate menus\n");
    printf("  Q            quit from menus, game over or victory\n");
}

int main(int argc, char **argv)
{
    Game game;
    InputState input;
    Renderer renderer;
    double last_time;
    int i;

    for (i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--selftest") == 0) {
            return run_self_test();
        }
        if (strcmp(argv[i], "--help") == 0) {
            print_help();
            return 0;
        }
    }

    if (!input_init(&input)) {
        fprintf(stderr,
                "Unable to initialize the terminal.\n"
                "VOID PROTOCOL needs an ANSI/VT-capable terminal "
                "(Windows 10+ console, Windows Terminal, or a POSIX terminal).\n");
        return 1;
    }

    if (!renderer_init(&renderer, input.width, input.height)) {
        input_shutdown(&input);
        fprintf(stderr, "Unable to allocate the screen buffer.\n");
        return 1;
    }

    srand((unsigned int)time(NULL));
    game_init(&game);
    last_time = input_now_seconds();

    while (!game_should_quit(&game)) {
        double frame_start;
        double frame_time;
        float delta;

        frame_start = input_now_seconds();
        input_poll(&input);

        if (input.resized) {
            if (!renderer_resize(&renderer, input.width, input.height)) {
                fprintf(stderr, "Unable to resize the screen buffer.\n");
                break;
            }
            last_time = frame_start;
        }

        if (input.width < MIN_TERMINAL_WIDTH ||
            input.height < MIN_TERMINAL_HEIGHT) {
            if (input_pressed(&input, KEY_ESCAPE) ||
                input_pressed(&input, KEY_Q)) {
                break;
            }
            draw_terminal_warning(&renderer, MIN_TERMINAL_WIDTH,
                                  MIN_TERMINAL_HEIGHT);
            input_sleep_ms(80);
            last_time = input_now_seconds();
            continue;
        }

        frame_time = frame_start - last_time;
        last_time = frame_start;
        if (frame_time > 0.25) {
            frame_time = 0.25;
        }
        if (frame_time < 0.0) {
            frame_time = 0.0;
        }
        delta = (float)frame_time;

        game_update(&game, &input, delta);
        if (game_should_quit(&game)) {
            break;
        }
        game_render(&game, &renderer);

        {
            double elapsed = input_now_seconds() - frame_start;
            if (elapsed < TARGET_FRAME_TIME) {
                int milliseconds =
                    (int)((TARGET_FRAME_TIME - elapsed) * 1000.0);
                if (milliseconds > 0) {
                    input_sleep_ms(milliseconds);
                }
            }
        }
    }

    renderer_shutdown(&renderer);
    input_shutdown(&input);
    return 0;
}
