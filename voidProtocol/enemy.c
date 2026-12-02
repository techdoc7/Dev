/*
 * enemy.c - enemy statistics, detection, pathing, movement and attacks.
 */
#include "enemy.h"

#include <math.h>
#include <string.h>

#define PI 3.14159265358979323846f

typedef struct EnemyTemplate {
    float hp;
    float speed;
    float radius;
    float attack_range;
    float attack_damage;
    float attack_interval;
    float detect_range;
    int score;
} EnemyTemplate;

static const EnemyTemplate enemy_templates[ENEMY_TYPE_COUNT] = {
    /* BASIC */ {  45.0f, 1.55f, 0.30f, 1.05f,  7.0f, 1.10f, 15.0f, 100 },
    /* FAST  */ {  28.0f, 2.75f, 0.26f, 0.95f,  5.0f, 0.78f, 18.0f, 150 },
    /* HEAVY */ { 140.0f, 0.78f, 0.42f, 1.35f, 16.0f, 1.75f, 13.0f, 300 }
};

static float enemy_distance_sq(const Enemy *enemy, const Player *player)
{
    float dx = player->x - enemy->x;
    float dy = player->y - enemy->y;
    return dx * dx + dy * dy;
}

static bool enemy_has_los(const Enemy *enemy, const Map *map,
                          const Player *player)
{
    return map_line_of_sight(map, enemy->x, enemy->y, player->x, player->y);
}

/*
 * Breadth-first search on the tile grid.  It returns the center of the first
 * cell on the shortest path.  The maps are tiny, so this is inexpensive and
 * far more robust than letting enemies grind against corners.
 */
static bool find_path_step(const Map *map, float sx, float sy,
                           float tx, float ty, float *out_x, float *out_y)
{
    int parent[MAP_MAX_WIDTH * MAP_MAX_HEIGHT];
    int queue[MAP_MAX_WIDTH * MAP_MAX_HEIGHT];
    int head = 0;
    int tail = 0;
    int width = map->width;
    int start_x = (int)sx;
    int start_y = (int)sy;
    int target_x = (int)tx;
    int target_y = (int)ty;
    int start, target;
    int i;

    if (start_x < 0 || start_y < 0 || start_x >= width ||
        start_y >= map->height || target_x < 0 || target_y < 0 ||
        target_x >= width || target_y >= map->height) {
        return false;
    }
    if (map_is_wall(map, target_x, target_y)) {
        return false;
    }

    start = start_y * width + start_x;
    target = target_y * width + target_x;
    if (start == target) {
        return false;
    }

    for (i = 0; i < width * map->height; ++i) {
        parent[i] = -1;
    }
    parent[start] = start;
    queue[tail++] = start;

    while (head < tail) {
        int cell = queue[head++];
        int cx = cell % width;
        int cy = cell / width;
        static const int dx[4] = { 1, -1, 0, 0 };
        static const int dy[4] = { 0, 0, 1, -1 };
        int n;

        if (cell == target) {
            break;
        }
        for (n = 0; n < 4; ++n) {
            int nx = cx + dx[n];
            int ny = cy + dy[n];
            int next;
            if (nx < 0 || ny < 0 || nx >= width || ny >= map->height) {
                continue;
            }
            next = ny * width + nx;
            if (parent[next] != -1 || map_is_wall(map, nx, ny)) {
                continue;
            }
            parent[next] = cell;
            queue[tail++] = next;
        }
    }

    if (parent[target] == -1) {
        return false;
    }

    i = target;
    while (parent[i] != start && parent[i] != i) {
        i = parent[i];
    }
    if (i == start) {
        return false;
    }

    *out_x = (float)(i % width) + 0.5f;
    *out_y = (float)(i / width) + 0.5f;
    return true;
}

void enemy_manager_reset(EnemyManager *manager)
{
    memset(manager, 0, sizeof(*manager));
}

bool enemy_manager_spawn(EnemyManager *manager, EnemyType type,
                         float x, float y,
                         float health_scale, float damage_scale,
                         float speed_scale)
{
    const EnemyTemplate *t;
    Enemy *enemy = NULL;
    int i;

    if (type < 0 || type >= ENEMY_TYPE_COUNT) {
        type = ENEMY_BASIC;
    }
    for (i = 0; i < MAX_ENEMIES; ++i) {
        if (!manager->enemies[i].active) {
            enemy = &manager->enemies[i];
            break;
        }
    }
    if (enemy == NULL) {
        return false;
    }

    t = &enemy_templates[type];
    memset(enemy, 0, sizeof(*enemy));
    enemy->active = true;
    enemy->type = type;
    enemy->state = ENEMY_IDLE;
    enemy->x = x;
    enemy->y = y;
    enemy->hp = t->hp * health_scale;
    enemy->max_hp = enemy->hp;
    enemy->speed = t->speed * speed_scale;
    enemy->radius = t->radius;
    enemy->attack_range = t->attack_range;
    enemy->attack_damage = t->attack_damage * damage_scale;
    enemy->attack_interval = t->attack_interval;
    enemy->score_value = t->score;
    enemy->bob_phase = x * 1.7f + y * 2.3f;
    enemy->sense_timer = 0.05f + (float)(i % 5) * 0.035f;
    enemy->path_timer = 0.0f;

    if (i + 1 > manager->count) {
        manager->count = i + 1;
    }
    return true;
}

int enemy_count_alive(const EnemyManager *manager)
{
    int i;
    int count = 0;
    for (i = 0; i < MAX_ENEMIES; ++i) {
        if (manager->enemies[i].active &&
            manager->enemies[i].state != ENEMY_DYING) {
            ++count;
        }
    }
    return count;
}

void enemy_alert_nearby(EnemyManager *manager, float x, float y, float radius)
{
    float r2 = radius * radius;
    int i;
    for (i = 0; i < MAX_ENEMIES; ++i) {
        Enemy *e = &manager->enemies[i];
        float dx, dy;
        if (!e->active || e->state == ENEMY_DYING) {
            continue;
        }
        dx = e->x - x;
        dy = e->y - y;
        if (dx * dx + dy * dy <= r2) {
            e->alerted = true;
            e->state = ENEMY_CHASE;
            e->sense_timer = 0.0f;
        }
    }
}

bool enemy_damage(Enemy *enemy, float amount)
{
    if (!enemy->active || enemy->state == ENEMY_DYING) {
        return false;
    }
    enemy->hp -= amount;
    enemy->hit_flash = 0.14f;
    enemy->alerted = true;
    enemy->state = ENEMY_CHASE;
    if (enemy->hp <= 0.0f) {
        enemy->hp = 0.0f;
        enemy->state = ENEMY_DYING;
        enemy->death_timer = 0.72f;
        enemy->alerted = false;
        return true;
    }
    return false;
}

static void move_enemy_axis(Enemy *enemy, const Map *map, float dx, float dy)
{
    float nx = enemy->x + dx;
    float ny = enemy->y + dy;

    if (!map_is_solid_circle(map, nx, enemy->y, enemy->radius)) {
        enemy->x = nx;
    }
    if (!map_is_solid_circle(map, enemy->x, ny, enemy->radius)) {
        enemy->y = ny;
    }
}

void enemy_manager_update(EnemyManager *manager, const Map *map,
                          Player *player, float dt)
{
    int i, j;

    if (dt > 0.1f) {
        dt = 0.1f;
    }

    for (i = 0; i < MAX_ENEMIES; ++i) {
        Enemy *e = &manager->enemies[i];
        float dist_sq, dist;
        float move_x = 0.0f, move_y = 0.0f;
        bool has_los;

        if (!e->active) {
            continue;
        }

        if (e->hit_flash > 0.0f) {
            e->hit_flash -= dt;
        }
        if (e->attack_anim > 0.0f) {
            e->attack_anim -= dt;
        }
        if (e->attack_timer > 0.0f) {
            e->attack_timer -= dt;
        }

        if (e->state == ENEMY_DYING) {
            e->death_timer -= dt;
            if (e->death_timer <= 0.0f) {
                e->active = false;
            }
            continue;
        }

        e->bob_phase += dt * (2.0f + e->speed);
        dist_sq = enemy_distance_sq(e, player);
        dist = sqrtf(dist_sq);
        has_los = enemy_has_los(e, map, player);

        if (!e->alerted) {
            e->sense_timer -= dt;
            if (e->sense_timer <= 0.0f) {
                float detect = enemy_templates[e->type].detect_range;
                e->sense_timer = 0.14f + (float)(i % 7) * 0.025f;
                if (has_los && dist < detect) {
                    e->alerted = true;
                    e->state = ENEMY_CHASE;
                }
            }
            continue;
        }

        if (player->health <= 0.0f) {
            continue;
        }

        if (dist <= e->attack_range && has_los) {
            e->state = ENEMY_ATTACK;
            if (e->attack_timer <= 0.0f) {
                player_damage(player, e->attack_damage);
                e->attack_timer = e->attack_interval;
                e->attack_anim = 0.24f;
            }
            continue;
        }

        /* Separation keeps a pack of enemies from collapsing into one blob. */
        for (j = 0; j < MAX_ENEMIES; ++j) {
            const Enemy *other = &manager->enemies[j];
            float ox, oy, d2, d;
            if (j == i || !other->active || other->state == ENEMY_DYING) {
                continue;
            }
            ox = e->x - other->x;
            oy = e->y - other->y;
            d2 = ox * ox + oy * oy;
            if (d2 > 0.0001f && d2 < 0.90f) {
                d = sqrtf(d2);
                move_x += (ox / d) * (1.0f - d / 0.95f) * 1.1f;
                move_y += (oy / d) * (1.0f - d / 0.95f) * 1.1f;
            }
        }

        if (has_los) {
            float dx = player->x - e->x;
            float dy = player->y - e->y;
            if (dist > 0.001f) {
                move_x += dx / dist;
                move_y += dy / dist;
            }
            e->has_path = false;
        } else {
            e->path_timer -= dt;
            if (!e->has_path || e->path_timer <= 0.0f) {
                e->has_path = find_path_step(map, e->x, e->y,
                                             player->x, player->y,
                                             &e->next_x, &e->next_y);
                e->path_timer = 0.38f + (float)(i % 4) * 0.04f;
            }
            if (e->has_path) {
                float dx = e->next_x - e->x;
                float dy = e->next_y - e->y;
                float d = sqrtf(dx * dx + dy * dy);
                if (d < 0.12f) {
                    e->path_timer = 0.0f;
                } else {
                    move_x += dx / d;
                    move_y += dy / d;
                }
            }
        }

        {
            float len = sqrtf(move_x * move_x + move_y * move_y);
            if (len > 0.0001f) {
                float step = e->speed * dt;
                move_enemy_axis(e, map, (move_x / len) * step,
                                (move_y / len) * step);
                e->state = ENEMY_CHASE;
            }
        }
    }
}

int enemy_manager_raycast(const EnemyManager *manager,
                          float ox, float oy, float dx, float dy,
                          float max_distance, float *out_distance)
{
    int best = -1;
    float best_distance = max_distance;
    int i;

    for (i = 0; i < MAX_ENEMIES; ++i) {
        const Enemy *e = &manager->enemies[i];
        float fx, fy, b, c, discriminant, t;
        float radius;

        if (!e->active || e->state == ENEMY_DYING) {
            continue;
        }
        radius = e->radius + 0.08f;
        fx = ox - e->x;
        fy = oy - e->y;
        b = 2.0f * (fx * dx + fy * dy);
        c = fx * fx + fy * fy - radius * radius;
        discriminant = b * b - 4.0f * c;
        if (discriminant < 0.0f) {
            continue;
        }
        t = (-b - sqrtf(discriminant)) * 0.5f;
        if (t < 0.0f) {
            t = (-b + sqrtf(discriminant)) * 0.5f;
        }
        if (t >= 0.0f && t < best_distance) {
            best_distance = t;
            best = i;
        }
    }

    if (best >= 0 && out_distance != NULL) {
        *out_distance = best_distance;
    }
    return best;
}

const char *enemy_type_name(EnemyType type)
{
    switch (type) {
    case ENEMY_BASIC: return "GRUNT";
    case ENEMY_FAST:  return "STALKER";
    case ENEMY_HEAVY: return "JUGGERNAUT";
    default:          return "UNKNOWN";
    }
}
