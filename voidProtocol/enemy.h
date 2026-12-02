/*
 * enemy.h - hostile types, manager and AI entry points.
 */
#ifndef ENEMY_H
#define ENEMY_H

#include <stdbool.h>
#include "map.h"
#include "player.h"

#define MAX_ENEMIES 48

typedef enum EnemyType {
    ENEMY_BASIC = 0,
    ENEMY_FAST,
    ENEMY_HEAVY,
    ENEMY_TYPE_COUNT
} EnemyType;

typedef enum EnemyState {
    ENEMY_IDLE = 0,
    ENEMY_CHASE,
    ENEMY_ATTACK,
    ENEMY_DYING
} EnemyState;

typedef struct Enemy {
    bool active;
    EnemyType type;
    EnemyState state;
    float x;
    float y;
    float hp;
    float max_hp;
    float speed;
    float radius;
    float attack_range;
    float attack_damage;
    float attack_interval;
    float attack_timer;
    float attack_anim;
    float hit_flash;
    float death_timer;
    float bob_phase;
    float sense_timer;
    float path_timer;
    float next_x;
    float next_y;
    bool has_path;
    bool alerted;
    int score_value;
} Enemy;

typedef struct EnemyManager {
    Enemy enemies[MAX_ENEMIES];
    int count;
} EnemyManager;

void enemy_manager_reset(EnemyManager *manager);

bool enemy_manager_spawn(EnemyManager *manager, EnemyType type,
                         float x, float y,
                         float health_scale, float damage_scale,
                         float speed_scale);

void enemy_manager_update(EnemyManager *manager, const Map *map,
                          Player *player, float dt);

int enemy_count_alive(const EnemyManager *manager);

/* Alert enemies within radius of a gunshot or other loud event. */
void enemy_alert_nearby(EnemyManager *manager, float x, float y, float radius);

/* Damage one enemy.  Returns true when this hit killed it. */
bool enemy_damage(Enemy *enemy, float amount);

/*
 * Find the nearest living enemy intersected by a ray.  Returns the enemy
 * index, or -1 when nothing is hit.  out_distance receives the hit distance.
 */
int enemy_manager_raycast(const EnemyManager *manager,
                          float ox, float oy, float dx, float dy,
                          float max_distance, float *out_distance);

const char *enemy_type_name(EnemyType type);

#endif /* ENEMY_H */
