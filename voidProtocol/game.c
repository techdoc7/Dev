/*
 * game.c - gameplay state machine, waves, scoring and all UI screens.
 */
#include "game.h"
#include "renderer.h"

#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define PI 3.14159265358979323846f

static const char *difficulty_names[3] = { "EASY", "NORMAL", "HARD" };
static const float difficulty_hp[3] = { 0.78f, 1.0f, 1.26f };
static const float difficulty_damage[3] = { 0.65f, 1.0f, 1.32f };
static const int difficulty_extra[3] = { -1, 0, 2 };

static void game_load_level(Game *game, int level_index, bool full_reset);
static void game_restart_level(Game *game);
static void game_start_wave(Game *game);
static void game_begin_play(Game *game);
static void game_shoot(Game *game);
static void game_update_aim(Game *game);
static void game_update_waves(Game *game, float dt);

/* ------------------------------------------------------------------------- */
/* Utilities                                                                 */
/* ------------------------------------------------------------------------- */

static void game_set_message(Game *game, const char *format, ...)
{
    va_list args;
    va_start(args, format);
    vsnprintf(game->message, sizeof(game->message), format, args);
    va_end(args);
    game->message_timer = 2.6f;
}

static void format_time(float seconds, char *buffer, size_t size)
{
    int total = (int)seconds;
    int minutes = total / 60;
    int secs = total % 60;
    snprintf(buffer, size, "%02d:%02d", minutes, secs);
}

static int accuracy_percent(int hits, int shots)
{
    if (shots <= 0) {
        return 0;
    }
    return hits * 100 / shots;
}

static float clamp_health(float health)
{
    if (health < 0.0f) {
        return 0.0f;
    }
    if (health > PLAYER_MAX_HEALTH) {
        return PLAYER_MAX_HEALTH;
    }
    return health;
}

/* ------------------------------------------------------------------------- */
/* Setup, levels and waves                                                   */
/* ------------------------------------------------------------------------- */

void game_init(Game *game)
{
    memset(game, 0, sizeof(*game));
    game->state = GAME_STATE_MENU;
    game->difficulty = 1;
    game->menu_selection = 0;
    game->pause_selection = 0;
    game->aim_enemy = -1;
    game->wave_count = WAVES_PER_LEVEL;
    weapon_init(&game->weapon);
}

static void game_start_new(Game *game)
{
    game->score = 0;
    game->level_start_score = 0;
    game->total_kills = 0;
    game->total_hits = 0;
    game->total_shots = 0;
    game->level_index = 0;
    game->player.fov_deg = 72.0f;
    game_load_level(game, 0, true);
}

static void game_load_level(Game *game, int level_index, bool full_reset)
{
    float saved_health = game->player.health;
    float saved_fov = game->player.fov_deg;

    if (saved_fov < 50.0f || saved_fov > 100.0f) {
        saved_fov = 72.0f;
    }

    map_load(&game->map, level_index);
    player_init(&game->player, game->map.spawn_x, game->map.spawn_y,
                game->map.spawn_angle);
    game->player.fov_deg = saved_fov;

    if (full_reset) {
        game->player.health = PLAYER_MAX_HEALTH;
        weapon_reset(&game->weapon);
    } else {
        game->player.health = clamp_health(saved_health + 25.0f);
        if (game->player.health < 30.0f) {
            game->player.health = 30.0f;
        }
        game->weapon.mag = game->weapon.mag_size;
        game->weapon.reloading = false;
        game->weapon.reload_timer = 0.0f;
        weapon_add_ammo(&game->weapon, 12);
    }

    game->level_index = level_index;
    game->wave = 0;
    game->wave_count = WAVES_PER_LEVEL;
    game->wave_active = false;
    game->wave_delay = 0.0f;
    game->wave_hunt_delay = 0.0f;
    game->level_kills = 0;
    game->level_hits = 0;
    game->level_shots = 0;
    game->level_time = 0.0f;
    game->aim_enemy = -1;
    game->hit_marker_timer = 0.0f;
    game->hit_marker_kill = false;
    game->level_start_score = game->score;
    game->pause_selection = 0;
    game->state = GAME_STATE_LEVEL_INTRO;

    enemy_manager_reset(&game->enemies);
    game_set_message(game, "%s", game->map.name);
}

static void game_restart_level(Game *game)
{
    game->total_kills -= game->level_kills;
    game->total_hits -= game->level_hits;
    game->total_shots -= game->level_shots;
    if (game->total_kills < 0) {
        game->total_kills = 0;
    }
    if (game->total_hits < 0) {
        game->total_hits = 0;
    }
    if (game->total_shots < 0) {
        game->total_shots = 0;
    }
    game->score = game->level_start_score;
    game_load_level(game, game->level_index, true);
}

static void game_start_wave(Game *game)
{
    int count;
    int spawned = 0;
    int i;
    float hp_scale;
    float damage_scale;
    float speed_scale;

    game->wave++;
    game->wave_active = true;
    game->wave_delay = 0.0f;
    game->wave_hunt_delay = 5.0f;

    count = 3 + game->level_index * 2 + game->wave * 2 +
            difficulty_extra[game->difficulty];
    if (count < 3) {
        count = 3;
    }
    if (count > MAX_ENEMIES) {
        count = MAX_ENEMIES;
    }

    hp_scale = difficulty_hp[game->difficulty] *
               (1.0f + 0.12f * (float)game->level_index +
                0.04f * (float)(game->wave - 1));
    damage_scale = difficulty_damage[game->difficulty] *
                   (1.0f + 0.10f * (float)game->level_index);
    speed_scale = 1.0f + 0.05f * (float)game->level_index +
                  (game->difficulty == 2 ? 0.06f : 0.0f) -
                  (game->difficulty == 0 ? 0.05f : 0.0f);

    for (i = 0; i < count; ++i) {
        EnemyType type = ENEMY_BASIC;
        float x, y;

        if (game->wave >= 3 && i % 6 == 0) {
            type = ENEMY_HEAVY;
        } else if (game->wave >= 2 && i % 4 == 1) {
            type = ENEMY_FAST;
        }
        if (game->level_index >= 1 && game->wave >= 2 && i == count - 1) {
            type = ENEMY_HEAVY;
        }

        if (!map_random_spawn(&game->map, game->player.x, game->player.y,
                              4.6f, &x, &y)) {
            break;
        }
        if (!enemy_manager_spawn(&game->enemies, type, x, y,
                                 hp_scale, damage_scale, speed_scale)) {
            break;
        }
        ++spawned;
    }

    game_set_message(game, "WAVE %d/%d // %d HOSTILES INBOUND",
                     game->wave, game->wave_count, spawned);
}

static void game_begin_play(Game *game)
{
    game->state = GAME_STATE_PLAYING;
    game->wave = 0;
    game->wave_active = false;
    game->wave_delay = 0.0f;
    game_start_wave(game);
}

/* ------------------------------------------------------------------------- */
/* Shooting and combat                                                       */
/* ------------------------------------------------------------------------- */

static void game_update_aim(Game *game)
{
    float dir_x = cosf(game->player.angle);
    float dir_y = sinf(game->player.angle);
    float max_distance = 30.0f;
    RayHit wall;

    if (map_raycast(&game->map, game->player.x, game->player.y,
                    dir_x, dir_y, max_distance, &wall)) {
        max_distance = wall.distance;
    }
    game->aim_enemy = enemy_manager_raycast(&game->enemies,
                                           game->player.x, game->player.y,
                                           dir_x, dir_y, max_distance, NULL);
}

static void game_shoot(Game *game)
{
    float dir_x = cosf(game->player.angle);
    float dir_y = sinf(game->player.angle);
    float max_distance = 30.0f;
    float hit_distance = 0.0f;
    RayHit wall;
    int enemy_index;

    ++game->level_shots;
    ++game->total_shots;

    if (map_raycast(&game->map, game->player.x, game->player.y,
                    dir_x, dir_y, max_distance, &wall)) {
        max_distance = wall.distance;
    }

    enemy_index = enemy_manager_raycast(&game->enemies,
                                        game->player.x, game->player.y,
                                        dir_x, dir_y, max_distance,
                                        &hit_distance);
    (void)hit_distance;

    if (enemy_index >= 0) {
        Enemy *enemy = &game->enemies.enemies[enemy_index];
        bool killed = enemy_damage(enemy, (float)game->weapon.damage);
        game->hit_marker_timer = 0.18f;
        game->hit_marker_kill = killed;
        ++game->level_hits;
        ++game->total_hits;

        if (killed) {
            game->score += enemy->score_value;
            ++game->level_kills;
            ++game->total_kills;
            game_set_message(game, "HOSTILE DOWN // +%d", enemy->score_value);
        }
    }

    /* Gunfire is loud: nearby enemies investigate even through walls. */
    enemy_alert_nearby(&game->enemies, game->player.x, game->player.y, 15.0f);
}

static void game_collect_pickups(Game *game)
{
    int i;
    for (i = 0; i < game->map.pickup_count; ++i) {
        Pickup *pickup = &game->map.pickups[i];
        float dx, dy;
        if (!pickup->active) {
            continue;
        }
        dx = pickup->x - game->player.x;
        dy = pickup->y - game->player.y;
        if (dx * dx + dy * dy > 0.60f * 0.60f) {
            continue;
        }

        if (pickup->type == PICKUP_HEALTH) {
            if (game->player.health >= game->player.max_health - 0.1f) {
                continue;
            }
            player_heal(&game->player, 30.0f);
            pickup->active = false;
            game->score += 25;
            game_set_message(game, "INTEGRITY PICKUP // +30 HEALTH");
        } else {
            weapon_add_ammo(&game->weapon, 30);
            pickup->active = false;
            game->score += 15;
            game_set_message(game, "AMMUNITION CACHE // +30 ROUNDS");
        }
    }
}

static void game_update_waves(Game *game, float dt)
{
    int alive = enemy_count_alive(&game->enemies);

    if (game->wave_active) {
        if (alive == 0) {
            game->wave_active = false;
            game->wave_hunt_delay = 0.0f;
            if (game->wave >= game->wave_count) {
                int bonus = 1000 * (game->level_index + 1) +
                            250 * game->difficulty;
                game->score += bonus;
                game->state = GAME_STATE_LEVEL_CLEAR;
                game_set_message(game, "SECTOR CLEARED // BONUS +%d", bonus);
            } else {
                int bonus = 200 + game->level_index * 100;
                game->score += bonus;
                game->wave_delay = 2.8f;
                game_set_message(game, "WAVE CLEARED // BONUS +%d", bonus);
            }
        }
    } else if (game->state == GAME_STATE_PLAYING && game->wave_delay > 0.0f) {
        game->wave_delay -= dt;
        if (game->wave_delay <= 0.0f) {
            game_start_wave(game);
        }
    }
}

/* ------------------------------------------------------------------------- */
/* Input and state update                                                    */
/* ------------------------------------------------------------------------- */

void game_update(Game *game, const InputState *input, float dt)
{
    float safe_dt = dt;

    if (safe_dt > 0.10f) {
        safe_dt = 0.10f;
    }
    if (safe_dt < 0.0f) {
        safe_dt = 0.0f;
    }

    game->time += dt;
    if (game->message_timer > 0.0f) {
        game->message_timer -= dt;
    }
    if (game->hit_marker_timer > 0.0f) {
        game->hit_marker_timer -= dt;
    }
    if (dt > 0.0001f) {
        float instant = 1.0f / dt;
        if (game->fps <= 0.0f) {
            game->fps = instant;
        } else {
            game->fps = game->fps * 0.92f + instant * 0.08f;
        }
    }

    switch (game->state) {
    case GAME_STATE_MENU:
        if (input_pressed(input, KEY_UP)) {
            game->menu_selection =
                (game->menu_selection + MENU_ITEM_COUNT - 1) % MENU_ITEM_COUNT;
        }
        if (input_pressed(input, KEY_DOWN)) {
            game->menu_selection =
                (game->menu_selection + 1) % MENU_ITEM_COUNT;
        }
        if (game->menu_selection == 1 &&
            (input_pressed(input, KEY_LEFT) ||
             input_pressed(input, KEY_RIGHT))) {
            int step = input_pressed(input, KEY_LEFT) ? 2 : 1;
            game->difficulty = (game->difficulty + step) % 3;
        }
        if (input_pressed(input, KEY_ENTER)) {
            if (game->menu_selection == 0) {
                game_start_new(game);
            } else if (game->menu_selection == 1) {
                game->difficulty = (game->difficulty + 1) % 3;
            } else if (game->menu_selection == 2) {
                game->state = GAME_STATE_HELP;
            } else {
                game->state = GAME_STATE_QUIT;
            }
        }
        if (input_pressed(input, KEY_ESCAPE) ||
            input_pressed(input, KEY_Q)) {
            game->state = GAME_STATE_QUIT;
        }
        break;

    case GAME_STATE_HELP:
        if (input_pressed(input, KEY_ENTER) ||
            input_pressed(input, KEY_ESCAPE) ||
            input_pressed(input, KEY_Q)) {
            game->state = GAME_STATE_MENU;
        }
        break;

    case GAME_STATE_LEVEL_INTRO:
        if (input_pressed(input, KEY_ENTER) ||
            input_pressed(input, KEY_SPACE)) {
            game_begin_play(game);
        } else if (input_pressed(input, KEY_ESCAPE)) {
            game->state = GAME_STATE_MENU;
        }
        break;

    case GAME_STATE_PLAYING:
        if (input_pressed(input, KEY_ESCAPE)) {
            game->state = GAME_STATE_PAUSED;
            game->pause_selection = 0;
            break;
        }

        if (input_pressed(input, KEY_LEFT_BRACKET)) {
            game->player.fov_deg -= 4.0f;
            if (game->player.fov_deg < 50.0f) {
                game->player.fov_deg = 50.0f;
            }
            game_set_message(game, "FIELD OF VIEW // %d DEGREES",
                             (int)game->player.fov_deg);
        }
        if (input_pressed(input, KEY_RIGHT_BRACKET)) {
            game->player.fov_deg += 4.0f;
            if (game->player.fov_deg > 100.0f) {
                game->player.fov_deg = 100.0f;
            }
            game_set_message(game, "FIELD OF VIEW // %d DEGREES",
                             (int)game->player.fov_deg);
        }

        {
            float forward = 0.0f;
            float strafe = 0.0f;
            float turn = 0.0f;
            bool sprint = input_down(input, KEY_SHIFT);

            if (input_down(input, KEY_W)) {
                forward += 1.0f;
            }
            if (input_down(input, KEY_S)) {
                forward -= 1.0f;
            }
            if (input_down(input, KEY_D)) {
                strafe += 1.0f;
            }
            if (input_down(input, KEY_A)) {
                strafe -= 1.0f;
            }
            if (input_down(input, KEY_RIGHT)) {
                turn += 1.0f;
            }
            if (input_down(input, KEY_LEFT)) {
                turn -= 1.0f;
            }
            player_update(&game->player, &game->map,
                          forward, strafe, turn, sprint, safe_dt);
        }

        game->level_time += safe_dt;
        weapon_update(&game->weapon, safe_dt);
        game_update_aim(game);

        if (input_pressed(input, KEY_R)) {
            if (game->weapon.mag >= game->weapon.mag_size) {
                game_set_message(game, "MAGAZINE ALREADY FULL");
            } else if (game->weapon.reserve <= 0) {
                game_set_message(game, "NO RESERVE AMMUNITION");
            } else {
                weapon_start_reload(&game->weapon);
                game_set_message(game, "RELOADING...");
            }
        }

        if (input_down(input, KEY_SPACE)) {
            if (weapon_fire(&game->weapon)) {
                game_shoot(game);
            } else if (game->weapon.mag == 0 &&
                       game->weapon.reserve == 0 &&
                       !game->weapon.reloading) {
                game_set_message(game,
                                 "OUT OF AMMUNITION // FIND A CACHE OR "
                                 "RESTART SECTOR");
            }
        }

        enemy_manager_update(&game->enemies, &game->map,
                             &game->player, safe_dt);
        game_collect_pickups(game);
        game_update_aim(game);

        /*
         * A wave cannot stall forever: if the player has not found the last
         * hostiles, they eventually home in on the operative's signal.
         */
        if (game->wave_active && game->wave_hunt_delay > 0.0f) {
            game->wave_hunt_delay -= safe_dt;
            if (game->wave_hunt_delay <= 0.0f) {
                enemy_alert_nearby(&game->enemies, game->player.x,
                                   game->player.y, 999.0f);
                game_set_message(game, "HOSTILES HAVE YOUR SIGNAL");
            }
        }

        if (game->player.health <= 0.0f) {
            game->state = GAME_STATE_GAME_OVER;
            game_set_message(game, "SIGNAL LOST");
            break;
        }

        game_update_waves(game, safe_dt);
        break;

    case GAME_STATE_PAUSED:
        if (input_pressed(input, KEY_ESCAPE)) {
            game->state = GAME_STATE_PLAYING;
            break;
        }
        if (input_pressed(input, KEY_UP)) {
            game->pause_selection =
                (game->pause_selection + PAUSE_ITEM_COUNT - 1) %
                PAUSE_ITEM_COUNT;
        }
        if (input_pressed(input, KEY_DOWN)) {
            game->pause_selection =
                (game->pause_selection + 1) % PAUSE_ITEM_COUNT;
        }
        if (input_pressed(input, KEY_ENTER)) {
            if (game->pause_selection == 0) {
                game->state = GAME_STATE_PLAYING;
            } else if (game->pause_selection == 1) {
                game_restart_level(game);
            } else if (game->pause_selection == 2) {
                game->state = GAME_STATE_MENU;
                game->menu_selection = 0;
            } else {
                game->state = GAME_STATE_QUIT;
            }
        }
        break;

    case GAME_STATE_LEVEL_CLEAR:
        if (input_pressed(input, KEY_ENTER)) {
            if (game->level_index + 1 < LEVEL_COUNT) {
                game_load_level(game, game->level_index + 1, false);
            } else {
                game->state = GAME_STATE_VICTORY;
            }
        } else if (input_pressed(input, KEY_ESCAPE)) {
            game->state = GAME_STATE_MENU;
            game->menu_selection = 0;
        }
        break;

    case GAME_STATE_GAME_OVER:
        if (input_pressed(input, KEY_ENTER)) {
            game_restart_level(game);
        } else if (input_pressed(input, KEY_ESCAPE) ||
                   input_pressed(input, KEY_Q)) {
            game->state = GAME_STATE_MENU;
            game->menu_selection = 0;
        }
        break;

    case GAME_STATE_VICTORY:
        if (input_pressed(input, KEY_ENTER) ||
            input_pressed(input, KEY_ESCAPE) ||
            input_pressed(input, KEY_Q)) {
            game->state = GAME_STATE_MENU;
            game->menu_selection = 0;
        }
        break;

    case GAME_STATE_QUIT:
    default:
        break;
    }
}

bool game_should_quit(const Game *game)
{
    return game->state == GAME_STATE_QUIT || game->quit_requested;
}

/* ------------------------------------------------------------------------- */
/* UI drawing                                                                */
/* ------------------------------------------------------------------------- */

static const char *logo_lines[6] = {
    "#     #  ####  #####  #### ",
    "#     # #    #   #   #    #",
    "#     # #    #   #   #    #",
    " #   #  #    #   #   #    #",
    "  # #   #    #   #   #    #",
    "   #     ####  #####  #### "
};

static const unsigned char logo_colors[6] = {
    51, 45, 39, 37, 33, 27
};

static void draw_menu_background(Renderer *renderer, float time)
{
    int width = renderer->width;
    int height = renderer->height;
    int y, x;
    int tick = (int)(time * 4.0f);

    renderer_clear(renderer, COL_MENU_FG, COL_MENU_BG);
    for (y = 0; y < height; y += 2) {
        renderer_fill_rect(renderer, 0, y, width, 1, ' ',
                           COL_MENU_FG, 233);
    }

    for (y = 1; y < height - 1; y += 2) {
        for (x = 1; x < width - 1; x += 3) {
            int h = (x * 73 + y * 151 + tick * 19) & 1023;
            if (h < 4) {
                renderer_put_fg(renderer, x, y, '.', 37);
            } else if (h < 6) {
                renderer_put_fg(renderer, x, y, '+', 30);
            }
        }
    }

    for (x = 0; x < width; x += 2) {
        renderer_put_fg(renderer, x, 0, '=', 24);
        renderer_put_fg(renderer, x, height - 1, '=', 24);
    }
    for (y = 0; y < height; y += 2) {
        renderer_put_fg(renderer, 0, y, '|', 24);
        renderer_put_fg(renderer, width - 1, y, '|', 24);
    }
}

static void draw_menu(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int panel_width;
    int panel_height = 12;
    int panel_x;
    int panel_y;
    int i;
    char buffer[128];

    draw_menu_background(renderer, game->time);

    if (height >= 31) {
        for (i = 0; i < 6; ++i) {
            renderer_text_center(renderer, 2 + i, logo_lines[i],
                                 logo_colors[i], COL_MENU_BG);
        }
        renderer_text_center(renderer, 9, "P R O T O C O L",
                             COL_ACCENT, COL_MENU_BG);
        renderer_text_center(renderer, 10,
                             "TERMINAL COMBAT SIMULATION // BUILD 1.0",
                             COL_DIM, COL_MENU_BG);
        panel_y = 13;
    } else {
        renderer_text_center(renderer, 1, "V O I D   P R O T O C O L",
                             COL_ACCENT, COL_MENU_BG);
        renderer_text_center(renderer, 2,
                             "TERMINAL COMBAT SIMULATION",
                             COL_DIM, COL_MENU_BG);
        panel_y = 4;
    }

    panel_width = width - 10;
    if (panel_width > 62) {
        panel_width = 62;
    }
    if (panel_width < 36) {
        panel_width = width - 4;
    }
    panel_x = (width - panel_width) / 2;
    if (panel_y + panel_height > height - 3) {
        panel_y = height - panel_height - 3;
    }
    if (panel_y < 3) {
        panel_y = 3;
    }

    renderer_box(renderer, panel_x, panel_y, panel_width, panel_height,
                 COL_MENU_LINE, COL_PANEL_DARK);
    renderer_text_center(renderer, panel_y + 1, "MISSION CONTROL",
                         COL_ACCENT, COL_PANEL_DARK);

    for (i = 0; i < MENU_ITEM_COUNT; ++i) {
        int line_y = panel_y + 3 + i * 2;
        bool selected = (i == game->menu_selection);
        unsigned char bg = selected ? 24 : COL_PANEL_DARK;
        unsigned char fg = selected ? COL_WHITE : COL_MENU_FG;
        char display[160];

        if (i == 1) {
            snprintf(buffer, sizeof(buffer), "DIFFICULTY: %s",
                     difficulty_names[game->difficulty]);
        } else if (i == 0) {
            strcpy(buffer, "START MISSION");
        } else if (i == 2) {
            strcpy(buffer, "CONTROLS / BRIEFING");
        } else {
            strcpy(buffer, "QUIT TO TERMINAL");
        }

        if (selected) {
            renderer_fill_rect(renderer, panel_x + 4, line_y,
                               panel_width - 8, 1, ' ', COL_WHITE, 24);
            snprintf(display, sizeof(display), "> %s <", buffer);
            renderer_text_center(renderer, line_y, display, fg, bg);
        } else {
            renderer_text_center(renderer, line_y, buffer, fg, bg);
        }
    }

    renderer_text_center(renderer, panel_y + panel_height + 1,
                         "UP/DOWN SELECT   ENTER CONFIRM   "
                         "LEFT/RIGHT DIFFICULTY   ESC EXIT",
                         COL_DIM, COL_MENU_BG);

    if ((int)(game->time * 2.0f) & 1) {
        renderer_text(renderer, 2, height - 2, "LINK: ONLINE",
                      COL_GOOD, COL_MENU_BG);
    } else {
        renderer_text(renderer, 2, height - 2, "LINK: ONLINE",
                      COL_GOOD_DIM, COL_MENU_BG);
    }
    snprintf(buffer, sizeof(buffer), "DIFFICULTY %s // 3 SECTORS",
             difficulty_names[game->difficulty]);
    renderer_text(renderer, width - (int)strlen(buffer) - 2, height - 2,
                  buffer, COL_DIM, COL_MENU_BG);
}

static void draw_help(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int panel_width = width - 6;
    int panel_height = 19;
    int panel_x;
    int panel_y;
    int x, y;

    if (panel_width > 78) {
        panel_width = 78;
    }
    if (panel_width < 40) {
        panel_width = width - 2;
    }
    if (panel_height > height - 2) {
        panel_height = height - 2;
    }
    panel_x = (width - panel_width) / 2;
    panel_y = (height - panel_height) / 2;
    x = panel_x + 3;
    y = panel_y + 1;

    draw_menu_background(renderer, game->time);
    renderer_box(renderer, panel_x, panel_y, panel_width, panel_height,
                 COL_MENU_LINE, COL_PANEL_DARK);
    renderer_text(renderer, x, y, "FIELD MANUAL // CONTROLS",
                  COL_ACCENT, COL_PANEL_DARK);

    renderer_text(renderer, x, y + 2, "W / S ......... MOVE FORWARD / BACKWARD",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 3, "A / D ......... STRAFE LEFT / RIGHT",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 4, "LEFT / RIGHT .. TURN CAMERA",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 5, "SHIFT ......... SPRINT",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 6, "SPACE ......... FIRE CARBINE",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 7, "R ............. RELOAD",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 8, "[ / ] ......... ADJUST FIELD OF VIEW",
                  COL_MENU_FG, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 9, "ESC ........... PAUSE / RESUME",
                  COL_MENU_FG, COL_PANEL_DARK);

    renderer_text(renderer, x, y + 11, "THREAT PROFILE", COL_ACCENT,
                  COL_PANEL_DARK);
    renderer_text(renderer, x, y + 12, "GRUNT ......... slow, balanced",
                  COL_GOOD, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 13, "STALKER ....... fast, fragile",
                  COL_DANGER, COL_PANEL_DARK);
    renderer_text(renderer, x, y + 14, "JUGGERNAUT .... slow, heavily armored",
                  COL_WARN, COL_PANEL_DARK);

    renderer_text_center(renderer, panel_y + panel_height - 2,
                         "ENTER / ESC RETURN TO MISSION CONTROL",
                         COL_DIM, COL_PANEL_DARK);
}

static void hud_text_right(Renderer *renderer, int y, const char *text,
                           unsigned char fg, unsigned char bg)
{
    int length = (int)strlen(text);
    renderer_text(renderer, renderer->width - length - 1, y, text, fg, bg);
}

static void draw_hud(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int y0 = height - 3;
    int y1 = height - 2;
    int y2 = height - 1;
    int bar_width = 10;
    int filled;
    int i;
    int x;
    char buffer[160];
    unsigned char health_color;
    unsigned char ammo_color;

    renderer_fill_rect(renderer, 0, y0, width, 3, ' ', COL_DEFAULT_FG,
                       COL_PANEL_DARK);

    renderer_text(renderer, 1, y0, game->map.name, COL_ACCENT,
                  COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "SCORE %06d", game->score);
    hud_text_right(renderer, y0, buffer, COL_WARN, COL_PANEL_DARK);

    if (game->player.health > 60.0f) {
        health_color = COL_GOOD;
    } else if (game->player.health > 30.0f) {
        health_color = COL_WARN;
    } else {
        health_color = COL_DANGER;
    }
    if (game->weapon.mag > 0) {
        ammo_color = (game->weapon.mag <= 3) ? COL_WARN : COL_ACCENT;
    } else {
        ammo_color = COL_DANGER;
    }

    x = 1;
    renderer_text(renderer, x, y1, "HP", COL_DIM, COL_PANEL_DARK);
    x += 3;
    renderer_put(renderer, x, y1, '[', COL_DIM, COL_PANEL_DARK);
    filled = (int)(game->player.health / game->player.max_health *
                   (float)bar_width + 0.5f);
    for (i = 0; i < bar_width; ++i) {
        renderer_put(renderer, x + 1 + i, y1, i < filled ? '#' : '-',
                     i < filled ? health_color : COL_DIMMER,
                     COL_PANEL_DARK);
    }
    renderer_put(renderer, x + 1 + bar_width, y1, ']', COL_DIM,
                 COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "%3d",
             (int)(game->player.health + 0.5f));
    renderer_text(renderer, x + bar_width + 3, y1, buffer, health_color,
                  COL_PANEL_DARK);

    x = 25;
    renderer_text(renderer, x, y1, "AMMO", COL_DIM, COL_PANEL_DARK);
    x += 5;
    renderer_put(renderer, x, y1, '[', COL_DIM, COL_PANEL_DARK);
    filled = game->weapon.mag * bar_width / game->weapon.mag_size;
    for (i = 0; i < bar_width; ++i) {
        renderer_put(renderer, x + 1 + i, y1, i < filled ? '=' : '-',
                     i < filled ? ammo_color : COL_DIMMER,
                     COL_PANEL_DARK);
    }
    renderer_put(renderer, x + 1 + bar_width, y1, ']', COL_DIM,
                 COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "%d/%d", game->weapon.mag,
             game->weapon.reserve);
    renderer_text(renderer, x + bar_width + 3, y1, buffer, ammo_color,
                  COL_PANEL_DARK);

    snprintf(buffer, sizeof(buffer), "WAVE %d/%d  HOSTILES %02d",
             game->wave, game->wave_count,
             enemy_count_alive(&game->enemies));
    hud_text_right(renderer, y1, buffer, COL_MENU_FG, COL_PANEL_DARK);

    if (width >= 88) {
        renderer_text(renderer, 1, y2,
                      "WASD MOVE  ARROWS TURN  SHIFT SPRINT  SPACE FIRE  "
                      "R RELOAD  [ ] FOV  ESC PAUSE",
                      COL_DIMMER, COL_PANEL_DARK);
    } else {
        renderer_text(renderer, 1, y2,
                      "WASD MOVE  ARROWS TURN  SPACE FIRE  R RELOAD  ESC PAUSE",
                      COL_DIMMER, COL_PANEL_DARK);
    }
    snprintf(buffer, sizeof(buffer), "FOV %d  FPS %d",
             (int)game->player.fov_deg, (int)(game->fps + 0.5f));
    hud_text_right(renderer, y2, buffer, COL_DIM, COL_PANEL_DARK);
}

static void draw_crosshair(Game *game, Renderer *renderer)
{
    int view_h = renderer_view_height(renderer);
    int cx = renderer->width / 2;
    int cy = view_h / 2;
    unsigned char color = (game->aim_enemy >= 0) ? COL_DANGER : COL_ACCENT;

    renderer_put_fg(renderer, cx, cy, '+', color);
    renderer_put_fg(renderer, cx - 2, cy, '-', color);
    renderer_put_fg(renderer, cx + 2, cy, '-', color);
    renderer_put_fg(renderer, cx, cy - 2, '|', color);
    renderer_put_fg(renderer, cx, cy + 2, '|', color);

    if (game->hit_marker_timer > 0.0f) {
        unsigned char hit_color = game->hit_marker_kill ?
                                  COL_WARN : COL_DANGER;
        renderer_put_fg(renderer, cx - 1, cy - 1, '\\', hit_color);
        renderer_put_fg(renderer, cx + 1, cy - 1, '/', hit_color);
        renderer_put_fg(renderer, cx - 1, cy + 1, '/', hit_color);
        renderer_put_fg(renderer, cx + 1, cy + 1, '\\', hit_color);
    }
}

static void draw_status_messages(Game *game, Renderer *renderer)
{
    int view_h = renderer_view_height(renderer);
    int width = renderer->width;

    if (game->message_timer > 0.0f && game->message[0] != '\0') {
        int length = (int)strlen(game->message);
        int x = (width - length) / 2 - 2;
        int y = (view_h >= 18) ? 2 : 1;
        renderer_fill_rect(renderer, x, y, length + 4, 1, ' ',
                           COL_WARN, COL_PANEL_DARK);
        renderer_text(renderer, x + 2, y, game->message, COL_WARN,
                      COL_PANEL_DARK);
    }

    if (!game->wave_active && game->wave_delay > 0.0f &&
        game->state == GAME_STATE_PLAYING) {
        char buffer[64];
        snprintf(buffer, sizeof(buffer), "NEXT WAVE IN %.1f",
                 game->wave_delay);
        renderer_text_center(renderer, view_h / 3, buffer,
                             COL_ACCENT, COL_MENU_BG);
    }

    if (game->weapon.reloading) {
        int progress = (int)(weapon_reload_progress(&game->weapon) * 20.0f);
        int i;
        int x = width / 2 - 10;
        int y = view_h - 5;
        renderer_text_center(renderer, y - 1, "RELOADING", COL_WARN,
                             COL_MENU_BG);
        renderer_put(renderer, x - 1, y, '[', COL_WARN, COL_MENU_BG);
        for (i = 0; i < 20; ++i) {
            renderer_put(renderer, x + i, y, i < progress ? '=' : '-',
                         i < progress ? COL_WARN : COL_DIMMER,
                         COL_MENU_BG);
        }
        renderer_put(renderer, x + 20, y, ']', COL_WARN, COL_MENU_BG);
    }
}

static void draw_damage_feedback(Game *game, Renderer *renderer)
{
    int view_h = renderer_view_height(renderer);
    int width = renderer->width;
    int i;

    if (game->player.damage_flash <= 0.0f) {
        return;
    }
    for (i = 0; i < view_h; i += 2) {
        renderer_put_fg(renderer, 0, i, '|', COL_DANGER);
        renderer_put_fg(renderer, width - 1, i, '|', COL_DANGER);
    }
    for (i = 0; i < width; i += 4) {
        renderer_put_fg(renderer, i, 0, '-', COL_DANGER);
        renderer_put_fg(renderer, i, view_h - 1, '-', COL_DANGER);
    }
}

static void draw_level_intro(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int box_width = width - 12;
    int box_height = 13;
    int x, y;
    char buffer[128];

    if (box_width > 68) {
        box_width = 68;
    }
    if (box_width < 40) {
        box_width = width - 4;
    }
    x = (width - box_width) / 2;
    y = (height - box_height) / 2;

    renderer_box(renderer, x, y, box_width, box_height,
                 COL_ACCENT, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 1, game->map.name,
                         COL_ACCENT, COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "DIFFICULTY: %s   //   %d WAVES",
             difficulty_names[game->difficulty], game->wave_count);
    renderer_text_center(renderer, y + 3, buffer, COL_MENU_FG,
                         COL_PANEL_DARK);
    renderer_text_center(renderer, y + 4,
                         "OBJECTIVE: ELIMINATE ALL HOSTILE WAVES",
                         COL_WARN, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 6,
                         "GRUNTS  //  STALKERS  //  JUGGERNAUTS",
                         COL_DIM, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 8,
                         "WASD MOVE   ARROWS TURN   SPACE FIRE   R RELOAD",
                         COL_MENU_FG, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 9,
                         "[ / ] FIELD OF VIEW   SHIFT SPRINT   ESC PAUSE",
                         COL_DIM, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 11,
                         "ENTER TO DEPLOY   //   ESC TO ABORT",
                         COL_GOOD, COL_PANEL_DARK);
}

static void draw_pause_menu(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int box_width = width - 16;
    int box_height = 14;
    int x, y;
    int i;
    char buffer[128];
    static const char *items[PAUSE_ITEM_COUNT] = {
        "RESUME SIMULATION",
        "RESTART SECTOR",
        "ABORT TO MISSION CONTROL",
        "QUIT TO TERMINAL"
    };

    if (box_width > 58) {
        box_width = 58;
    }
    if (box_width < 38) {
        box_width = width - 4;
    }
    x = (width - box_width) / 2;
    y = (height - box_height) / 2;

    renderer_box(renderer, x, y, box_width, box_height,
                 COL_WARN, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 1, "SIMULATION PAUSED",
                         COL_WARN, COL_PANEL_DARK);

    for (i = 0; i < PAUSE_ITEM_COUNT; ++i) {
        int line_y = y + 3 + i * 2;
        bool selected = (i == game->pause_selection);
        unsigned char bg = selected ? 24 : COL_PANEL_DARK;
        unsigned char fg = selected ? COL_WHITE : COL_MENU_FG;
        if (selected) {
            renderer_fill_rect(renderer, x + 4, line_y, box_width - 8, 1,
                               ' ', COL_WHITE, 24);
        }
        renderer_text_center(renderer, line_y, items[i], fg, bg);
    }

    snprintf(buffer, sizeof(buffer),
             "SCORE %06d   WAVE %d/%d   HOSTILES %02d",
             game->score, game->wave, game->wave_count,
             enemy_count_alive(&game->enemies));
    renderer_text_center(renderer, y + box_height - 2, buffer,
                         COL_DIM, COL_PANEL_DARK);
}

static void draw_level_clear(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int box_width = width - 16;
    int box_height = 13;
    int x, y;
    char time_buffer[32];
    char buffer[128];

    if (box_width > 64) {
        box_width = 64;
    }
    if (box_width < 40) {
        box_width = width - 4;
    }
    x = (width - box_width) / 2;
    y = (height - box_height) / 2;

    format_time(game->level_time, time_buffer, sizeof(time_buffer));
    renderer_box(renderer, x, y, box_width, box_height,
                 COL_GOOD, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 1, "SECTOR CLEARED",
                         COL_GOOD, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 3, game->map.name,
                         COL_ACCENT, COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "TIME %s   KILLS %d   ACCURACY %d%%",
             time_buffer, game->level_kills,
             accuracy_percent(game->level_hits, game->level_shots));
    renderer_text_center(renderer, y + 5, buffer, COL_MENU_FG,
                         COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "SCORE %06d   SECTOR BONUS INCLUDED",
             game->score);
    renderer_text_center(renderer, y + 7, buffer, COL_WARN,
                         COL_PANEL_DARK);
    renderer_text_center(renderer, y + 9,
                         "THE NEXT SECTOR IS WAITING.",
                         COL_DIM, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 11,
                         "ENTER TO CONTINUE   //   ESC TO ABORT",
                         COL_GOOD, COL_PANEL_DARK);
}

static void draw_game_over(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int box_width = width - 16;
    int box_height = 12;
    int x, y;
    char buffer[128];

    if (box_width > 60) {
        box_width = 60;
    }
    if (box_width < 40) {
        box_width = width - 4;
    }
    x = (width - box_width) / 2;
    y = (height - box_height) / 2;

    renderer_box(renderer, x, y, box_width, box_height,
                 COL_DANGER, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 1, "SIGNAL LOST",
                         COL_DANGER, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 3, "OPERATIVE DOWN",
                         COL_WARN, COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "FINAL SCORE %06d", game->score);
    renderer_text_center(renderer, y + 5, buffer, COL_MENU_FG,
                         COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "SECTOR %d   WAVE %d/%d",
             game->level_index + 1, game->wave, game->wave_count);
    renderer_text_center(renderer, y + 6, buffer, COL_DIM,
                         COL_PANEL_DARK);
    renderer_text_center(renderer, y + 8,
                         "ENTER TO RETRY SECTOR   //   ESC TO ABORT",
                         COL_WARN, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 9,
                         "THE NEXUS REMAINS ACTIVE.",
                         COL_DIMMER, COL_PANEL_DARK);
}

static void draw_victory(Game *game, Renderer *renderer)
{
    int width = renderer->width;
    int height = renderer->height;
    int box_width = width - 14;
    int box_height = 16;
    int x, y;
    char buffer[128];

    if (box_width > 68) {
        box_width = 68;
    }
    if (box_width < 40) {
        box_width = width - 4;
    }
    x = (width - box_width) / 2;
    y = (height - box_height) / 2;

    renderer_box(renderer, x, y, box_width, box_height,
                 COL_GOOD, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 1, "MISSION COMPLETE",
                         COL_GOOD, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 3, "THE NEXUS IS SILENT.",
                         COL_ACCENT, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 4, "ALL THREE SECTORS SECURED.",
                         COL_MENU_FG, COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer), "FINAL SCORE %06d", game->score);
    renderer_text_center(renderer, y + 6, buffer, COL_WARN,
                         COL_PANEL_DARK);
    snprintf(buffer, sizeof(buffer),
             "TOTAL KILLS %d   ACCURACY %d%%   DIFFICULTY %s",
             game->total_kills,
             accuracy_percent(game->total_hits, game->total_shots),
             difficulty_names[game->difficulty]);
    renderer_text_center(renderer, y + 8, buffer, COL_MENU_FG,
                         COL_PANEL_DARK);
    renderer_text_center(renderer, y + 10,
                         "YOU SURVIVED THE VOID PROTOCOL.",
                         COL_DIM, COL_PANEL_DARK);
    renderer_text_center(renderer, y + 13,
                         "ENTER TO RETURN TO MISSION CONTROL",
                         COL_GOOD, COL_PANEL_DARK);
}

/* ------------------------------------------------------------------------- */
/* Frame composition                                                         */
/* ------------------------------------------------------------------------- */

void game_render(Game *game, struct Renderer *renderer)
{
    renderer_begin_frame(renderer);

    if (game->state == GAME_STATE_MENU) {
        draw_menu(game, renderer);
    } else if (game->state == GAME_STATE_HELP) {
        draw_help(game, renderer);
    } else if (game->state != GAME_STATE_QUIT && game->map.width > 0) {
        renderer_draw_world(renderer, &game->map, &game->player,
                            &game->enemies, game->time);
        renderer_draw_weapon(renderer, &game->weapon, &game->player);
        draw_hud(game, renderer);

        if (game->state == GAME_STATE_PLAYING) {
            draw_crosshair(game, renderer);
            draw_damage_feedback(game, renderer);
            draw_status_messages(game, renderer);
        }

        if (game->state == GAME_STATE_LEVEL_INTRO) {
            draw_level_intro(game, renderer);
        } else if (game->state == GAME_STATE_PAUSED) {
            draw_pause_menu(game, renderer);
        } else if (game->state == GAME_STATE_LEVEL_CLEAR) {
            draw_level_clear(game, renderer);
        } else if (game->state == GAME_STATE_GAME_OVER) {
            draw_game_over(game, renderer);
        } else if (game->state == GAME_STATE_VICTORY) {
            draw_victory(game, renderer);
        }
    }

    renderer_present(renderer);
}
