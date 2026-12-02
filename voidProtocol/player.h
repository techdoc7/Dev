/*
 * player.h - first-person player state and movement.
 */
#ifndef PLAYER_H
#define PLAYER_H

#include <stdbool.h>
#include "map.h"

#define PLAYER_MAX_HEALTH 100.0f
#define PLAYER_RADIUS 0.22f

typedef struct Player {
    float x;
    float y;
    float angle;          /* radians, 0 = +X */
    float fov_deg;        /* horizontal field of view */
    float health;
    float max_health;
    float walk_speed;
    float sprint_speed;
    float bob_phase;
    float bob_offset;     /* terminal rows, used by the camera */
    float damage_flash;   /* 0..1, red screen feedback */
    float hurt_cooldown;
    bool moving;
    bool sprinting;
} Player;

void player_init(Player *player, float x, float y, float angle);
void player_update(Player *player, const Map *map,
                   float forward, float strafe, float turn,
                   bool sprint, float dt);
void player_damage(Player *player, float amount);
void player_heal(Player *player, float amount);

#endif /* PLAYER_H */
