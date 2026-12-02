/*
 * map.c - static level data, grid collision and DDA ray casting.
 */
#include "map.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

#define PI 3.14159265358979323846f

/* ------------------------------------------------------------------------- */
/* Level data                                                                */
/* ------------------------------------------------------------------------- */

static const char *level_1_rows[] = {
    "############################",
    "#.....#........#...........#",
    "#.P...#...h....#....a......#",
    "#.....#........#...........#",
    "#.....#####....#....########",
    "#.........#....#...........#",
    "#####.....#....####=.......#",
    "#.........#...........####.#",
    "#...#######....%...........#",
    "#...#..........%....h......#",
    "#...#...######.%...........#",
    "#...#...#....#.%%%%%.%%%%%.#",
    "#.......#....#.............#",
    "#....#..#....#....a........#",
    "#....#..#....#.............#",
    "#....#..######....%%%%%%%%%#",
    "#....#.....................#",
    "#....#....h................#",
    "#..........................#",
    "############################"
};

static const char *level_2_rows[] = {
    "%%%%%%%%%%%%%%%%%%%%%%%%%%%%",
    "%....=..........#..........%",
    "%....=..a.......#.....h....%",
    "%....=====..==###..........%",
    "%.........=....#....##*#...%",
    "%....h....=....#....#......%",
    "%.........=....#....*..a...%",
    "%===..*====....####*#......%",
    "%.....=..............#.....%",
    "%.....=....===###....#.....%",
    "%.....=....=....*....#.....%",
    "%.....======....#....####..%",
    "%................#.........%",
    "%....=======.....#....a....%",
    "%....=.....=.....#.........%",
    "%....=..h..*.....######....%",
    "%....=.....=..............P%",
    "%....===.*==....######.....%",
    "%..........................%",
    "%%%%%%%%%%%%%%%%%%%%%%%%%%%%"
};

static const char *level_3_rows[] = {
    "============================",
    "=...........==.............=",
    "=....h......==......a......=",
    "=...........==.............=",
    "=....#===...==...====......=",
    "=....=..=........=..=......=",
    "=....=..====#=====..=......=",
    "=....=..............#......=",
    "=....=====..****..=#==.....=",
    "=........#..*..*...........=",
    "=...a....=..*..*....h......=",
    "=........=..*..*...........=",
    "=....=#===..****..====.....=",
    "=....#..............=......=",
    "=....=..=====#====..=......=",
    "=....=..=........=..=......=",
    "=....====...==...===#......=",
    "=...........==.............=",
    "=...........==...........P.=",
    "============================"
};

typedef struct LevelDefinition {
    const char **rows;
    int height;
    const char *name;
} LevelDefinition;

static const LevelDefinition level_definitions[LEVEL_COUNT] = {
    { level_1_rows, 20, "SECTOR 01 // DOCKING RING" },
    { level_2_rows, 20, "SECTOR 02 // REACTOR CORE" },
    { level_3_rows, 20, "SECTOR 03 // COMMAND NEXUS" }
};

/* ------------------------------------------------------------------------- */
/* Loading and collision                                                     */
/* ------------------------------------------------------------------------- */

static unsigned char char_to_wall(char c)
{
    switch (c) {
    case '#': return WALL_BRICK;
    case '%': return WALL_STONE;
    case '=': return WALL_TECH;
    case '*': return WALL_CORE;
    default:  return WALL_EMPTY;
    }
}

static void map_build_reachable(Map *map)
{
    int queue[MAP_MAX_WIDTH * MAP_MAX_HEIGHT];
    int head = 0;
    int tail = 0;
    int sx = (int)map->spawn_x;
    int sy = (int)map->spawn_y;
    int y, x;

    for (y = 0; y < map->height; ++y) {
        for (x = 0; x < map->width; ++x) {
            map->reachable[y][x] = false;
        }
    }
    if (!map_is_wall(map, sx, sy)) {
        map->reachable[sy][sx] = true;
        queue[tail++] = sy * map->width + sx;
    }

    while (head < tail) {
        int index = queue[head++];
        int cx = index % map->width;
        int cy = index / map->width;
        static const int dx[4] = { 1, -1, 0, 0 };
        static const int dy[4] = { 0, 0, 1, -1 };
        int i;

        for (i = 0; i < 4; ++i) {
            int nx = cx + dx[i];
            int ny = cy + dy[i];
            if (nx < 0 || ny < 0 || nx >= map->width || ny >= map->height) {
                continue;
            }
            if (map->reachable[ny][nx] || map->tiles[ny][nx] != WALL_EMPTY) {
                continue;
            }
            map->reachable[ny][nx] = true;
            queue[tail++] = ny * map->width + nx;
        }
    }
}

void map_load(Map *map, int level_index)
{
    const LevelDefinition *def;
    int y, x;

    if (level_index < 0) {
        level_index = 0;
    }
    if (level_index >= LEVEL_COUNT) {
        level_index = LEVEL_COUNT - 1;
    }
    def = &level_definitions[level_index];

    memset(map, 0, sizeof(*map));
    map->index = level_index;
    map->name = def->name;
    map->height = def->height;
    map->width = (int)strlen(def->rows[0]);
    if (map->width > MAP_MAX_WIDTH) {
        map->width = MAP_MAX_WIDTH;
    }
    if (map->height > MAP_MAX_HEIGHT) {
        map->height = MAP_MAX_HEIGHT;
    }
    map->spawn_x = 2.5f;
    map->spawn_y = 2.5f;
    map->spawn_angle = 0.0f;

    for (y = 0; y < map->height; ++y) {
        const char *row = def->rows[y];
        for (x = 0; x < map->width; ++x) {
            char c = row[x];
            map->tiles[y][x] = char_to_wall(c);

            if (c == 'P') {
                map->spawn_x = (float)x + 0.5f;
                map->spawn_y = (float)y + 0.5f;
            } else if (c == 'h' || c == 'a') {
                if (map->pickup_count < MAP_MAX_PICKUPS) {
                    Pickup *p = &map->pickups[map->pickup_count++];
                    p->x = (float)x + 0.5f;
                    p->y = (float)y + 0.5f;
                    p->type = (c == 'h') ? PICKUP_HEALTH : PICKUP_AMMO;
                    p->active = true;
                    p->bob_phase = (float)x * 0.71f + (float)y * 1.37f;
                }
            }
        }
    }

    /* Face the open half of the sector instead of the nearest outer wall. */
    if (map->spawn_x > (float)map->width * 0.5f) {
        map->spawn_angle = PI;
    }

    map_build_reachable(map);
}

bool map_is_wall(const Map *map, int x, int y)
{
    if (x < 0 || y < 0 || x >= map->width || y >= map->height) {
        return true;
    }
    return map->tiles[y][x] != WALL_EMPTY;
}

bool map_is_solid_circle(const Map *map, float x, float y, float radius)
{
    int min_x = (int)floorf(x - radius);
    int max_x = (int)floorf(x + radius);
    int min_y = (int)floorf(y - radius);
    int max_y = (int)floorf(y + radius);
    int ix, iy;

    for (iy = min_y; iy <= max_y; ++iy) {
        for (ix = min_x; ix <= max_x; ++ix) {
            if (map_is_wall(map, ix, iy)) {
                return true;
            }
        }
    }
    return false;
}

/* ------------------------------------------------------------------------- */
/* Ray casting                                                               */
/* ------------------------------------------------------------------------- */

bool map_raycast(const Map *map, float ox, float oy,
                 float dx, float dy, float max_distance, RayHit *out)
{
    int map_x = (int)floorf(ox);
    int map_y = (int)floorf(oy);
    float delta_x, delta_y;
    float side_x, side_y;
    int step_x, step_y;
    int side = 0;
    int guard = 0;

    out->hit = false;
    out->distance = max_distance;
    out->side = 0;
    out->tile = WALL_EMPTY;
    out->wall_x = 0.0f;
    out->map_x = map_x;
    out->map_y = map_y;

    if (fabsf(dx) < 0.000001f) {
        delta_x = 1.0e30f;
    } else {
        delta_x = fabsf(1.0f / dx);
    }
    if (fabsf(dy) < 0.000001f) {
        delta_y = 1.0e30f;
    } else {
        delta_y = fabsf(1.0f / dy);
    }

    if (dx < 0.0f) {
        step_x = -1;
        side_x = (ox - (float)map_x) * delta_x;
    } else {
        step_x = 1;
        side_x = ((float)map_x + 1.0f - ox) * delta_x;
    }
    if (dy < 0.0f) {
        step_y = -1;
        side_y = (oy - (float)map_y) * delta_y;
    } else {
        step_y = 1;
        side_y = ((float)map_y + 1.0f - oy) * delta_y;
    }

    while (guard++ < 256) {
        float distance;

        if (side_x < side_y) {
            distance = side_x;
            side_x += delta_x;
            map_x += step_x;
            side = 0;
        } else {
            distance = side_y;
            side_y += delta_y;
            map_y += step_y;
            side = 1;
        }
        if (distance > max_distance) {
            return false;
        }
        if (map_x < 0 || map_y < 0 ||
            map_x >= map->width || map_y >= map->height) {
            return false;
        }
        if (map->tiles[map_y][map_x] != WALL_EMPTY) {
            float wall_x;
            out->hit = true;
            out->distance = distance;
            out->side = side;
            out->tile = map->tiles[map_y][map_x];
            out->map_x = map_x;
            out->map_y = map_y;

            if (side == 0) {
                wall_x = oy + distance * dy;
            } else {
                wall_x = ox + distance * dx;
            }
            wall_x -= floorf(wall_x);
            out->wall_x = wall_x;
            return true;
        }
    }
    return false;
}

bool map_line_of_sight(const Map *map, float x0, float y0,
                       float x1, float y1)
{
    float dx = x1 - x0;
    float dy = y1 - y0;
    float distance = sqrtf(dx * dx + dy * dy);
    RayHit hit;

    if (distance < 0.0001f) {
        return true;
    }
    dx /= distance;
    dy /= distance;
    if (!map_raycast(map, x0, y0, dx, dy, distance + 0.1f, &hit)) {
        return true;
    }
    return hit.distance >= distance - 0.12f;
}

bool map_random_spawn(const Map *map, float px, float py,
                      float min_distance, float *out_x, float *out_y)
{
    int attempt;
    int y, x;

    for (attempt = 0; attempt < 640; ++attempt) {
        float dx, dy;
        x = rand() % map->width;
        y = rand() % map->height;
        if (!map->reachable[y][x]) {
            continue;
        }
        dx = ((float)x + 0.5f) - px;
        dy = ((float)y + 0.5f) - py;
        if (dx * dx + dy * dy < min_distance * min_distance) {
            continue;
        }
        *out_x = (float)x + 0.5f;
        *out_y = (float)y + 0.5f;
        return true;
    }

    /* Fallback: any reachable floor cell. */
    for (y = 0; y < map->height; ++y) {
        for (x = 0; x < map->width; ++x) {
            if (map->reachable[y][x]) {
                *out_x = (float)x + 0.5f;
                *out_y = (float)y + 0.5f;
                return true;
            }
        }
    }
    return false;
}
