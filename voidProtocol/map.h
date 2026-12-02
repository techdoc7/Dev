/*
 * map.h - level storage, collision queries and DDA ray casting.
 */
#ifndef MAP_H
#define MAP_H

#include <stdbool.h>

#define MAP_MAX_WIDTH  32
#define MAP_MAX_HEIGHT 24
#define MAP_MAX_PICKUPS 24
#define LEVEL_COUNT 3

/* Wall material identifiers.  Zero is always walkable floor. */
enum WallType {
    WALL_EMPTY = 0,
    WALL_BRICK = 1,
    WALL_STONE = 2,
    WALL_TECH  = 3,
    WALL_CORE  = 4
};

typedef enum PickupType {
    PICKUP_HEALTH = 0,
    PICKUP_AMMO   = 1
} PickupType;

typedef struct Pickup {
    float x;
    float y;
    PickupType type;
    bool active;
    float bob_phase;
} Pickup;

typedef struct Map {
    int width;
    int height;
    unsigned char tiles[MAP_MAX_HEIGHT][MAP_MAX_WIDTH];
    bool reachable[MAP_MAX_HEIGHT][MAP_MAX_WIDTH];
    float spawn_x;
    float spawn_y;
    float spawn_angle;
    Pickup pickups[MAP_MAX_PICKUPS];
    int pickup_count;
    const char *name;
    int index;
} Map;

/* A DDA ray hit.  distance is perpendicular-free world distance. */
typedef struct RayHit {
    bool hit;
    float distance;
    int side;       /* 0 = x side, 1 = y side */
    int tile;       /* WallType */
    float wall_x;   /* 0..1 coordinate along the hit wall */
    int map_x;
    int map_y;
} RayHit;

void map_load(Map *map, int level_index);

bool map_is_wall(const Map *map, int x, int y);
bool map_is_solid_circle(const Map *map, float x, float y, float radius);

/* Cast a ray through the grid.  Returns true when a wall is hit. */
bool map_raycast(const Map *map, float ox, float oy,
                 float dx, float dy, float max_distance, RayHit *out);

/* True when no wall blocks the segment between the two points. */
bool map_line_of_sight(const Map *map, float x0, float y0,
                       float x1, float y1);

/* Pick a random reachable floor cell at least min_distance from (px,py). */
bool map_random_spawn(const Map *map, float px, float py,
                      float min_distance, float *out_x, float *out_y);

#endif /* MAP_H */
