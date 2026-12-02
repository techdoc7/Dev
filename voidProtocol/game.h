/*
 * game.h - high-level state, menus, waves and gameplay orchestration.
 */
#ifndef GAME_H
#define GAME_H

#include <stdbool.h>
#include "input.h"
#include "map.h"
#include "player.h"
#include "enemy.h"
#include "weapon.h"

struct Renderer;

typedef enum GameState {
    GAME_STATE_MENU = 0,
    GAME_STATE_HELP,
    GAME_STATE_LEVEL_INTRO,
    GAME_STATE_PLAYING,
    GAME_STATE_PAUSED,
    GAME_STATE_LEVEL_CLEAR,
    GAME_STATE_GAME_OVER,
    GAME_STATE_VICTORY,
    GAME_STATE_QUIT
} GameState;

#define WAVES_PER_LEVEL 3
#define MENU_ITEM_COUNT 4
#define PAUSE_ITEM_COUNT 4

typedef struct Game {
    GameState state;

    Player player;
    Weapon weapon;
    Map map;
    EnemyManager enemies;

    int difficulty;       /* 0 = easy, 1 = normal, 2 = hard */
    int level_index;
    int wave;
    int wave_count;
    bool wave_active;
    float wave_delay;
    float wave_hunt_delay;

    int score;
    int level_start_score;
    int level_kills;
    int level_hits;
    int level_shots;
    int total_kills;
    int total_hits;
    int total_shots;
    float level_time;

    int menu_selection;
    int pause_selection;
    int aim_enemy;
    float hit_marker_timer;
    bool hit_marker_kill;

    char message[96];
    float message_timer;

    float time;
    float fps;
    bool quit_requested;
} Game;

void game_init(Game *game);
void game_update(Game *game, const InputState *input, float dt);
void game_render(Game *game, struct Renderer *renderer);
bool game_should_quit(const Game *game);

#endif /* GAME_H */
