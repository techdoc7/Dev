/*
 * player.c - movement, wall sliding and camera bob.
 */
#include "player.h"

#include <math.h>

#define PI 3.14159265358979323846f

void player_init(Player *player, float x, float y, float angle)
{
    player->x = x;
    player->y = y;
    player->angle = angle;
    player->fov_deg = 72.0f;
    player->health = PLAYER_MAX_HEALTH;
    player->max_health = PLAYER_MAX_HEALTH;
    player->walk_speed = 3.1f;
    player->sprint_speed = 4.9f;
    player->bob_phase = 0.0f;
    player->bob_offset = 0.0f;
    player->damage_flash = 0.0f;
    player->hurt_cooldown = 0.0f;
    player->moving = false;
    player->sprinting = false;
}

static void player_move_axis(Player *player, const Map *map,
                             float dx, float dy)
{
    float nx = player->x + dx;
    float ny = player->y + dy;

    if (!map_is_solid_circle(map, nx, player->y, PLAYER_RADIUS)) {
        player->x = nx;
    }
    if (!map_is_solid_circle(map, player->x, ny, PLAYER_RADIUS)) {
        player->y = ny;
    }
}

void player_update(Player *player, const Map *map,
                   float forward, float strafe, float turn,
                   bool sprint, float dt)
{
    float dir_x, dir_y, right_x, right_y;
    float length;
    float speed;
    float dx, dy;

    if (dt > 0.1f) {
        dt = 0.1f;
    }

    /* Smooth rotation: arrow keys steer the camera, never snap to a grid. */
    player->angle += turn * 2.45f * dt;
    if (player->angle > PI) {
        player->angle -= 2.0f * PI;
    } else if (player->angle < -PI) {
        player->angle += 2.0f * PI;
    }

    length = sqrtf(forward * forward + strafe * strafe);
    if (length > 1.0f) {
        forward /= length;
        strafe /= length;
    }

    dir_x = cosf(player->angle);
    dir_y = sinf(player->angle);
    right_x = -dir_y;
    right_y = dir_x;

    speed = sprint ? player->sprint_speed : player->walk_speed;
    dx = (dir_x * forward + right_x * strafe) * speed * dt;
    dy = (dir_y * forward + right_y * strafe) * speed * dt;

    player->moving = (fabsf(forward) > 0.01f || fabsf(strafe) > 0.01f);
    player->sprinting = sprint && player->moving;

    if (player->moving) {
        player_move_axis(player, map, dx, dy);
        player->bob_phase += dt * (sprint ? 13.5f : 9.0f);
        player->bob_offset = sinf(player->bob_phase) * (sprint ? 1.1f : 0.65f);
    } else {
        player->bob_offset *= (1.0f - dt * 9.0f);
        if (fabsf(player->bob_offset) < 0.02f) {
            player->bob_offset = 0.0f;
        }
    }

    if (player->damage_flash > 0.0f) {
        player->damage_flash -= dt * 2.8f;
        if (player->damage_flash < 0.0f) {
            player->damage_flash = 0.0f;
        }
    }
    if (player->hurt_cooldown > 0.0f) {
        player->hurt_cooldown -= dt;
    }

    if (player->fov_deg < 50.0f) {
        player->fov_deg = 50.0f;
    } else if (player->fov_deg > 100.0f) {
        player->fov_deg = 100.0f;
    }
}

void player_damage(Player *player, float amount)
{
    if (amount <= 0.0f || player->health <= 0.0f) {
        return;
    }
    player->health -= amount;
    if (player->health < 0.0f) {
        player->health = 0.0f;
    }
    player->damage_flash = 1.0f;
    player->hurt_cooldown = 0.15f;
}

void player_heal(Player *player, float amount)
{
    if (amount <= 0.0f) {
        return;
    }
    player->health += amount;
    if (player->health > player->max_health) {
        player->health = player->max_health;
    }
}
