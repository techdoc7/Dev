/*
 * renderer.c - a character-cell software renderer with a DDA raycaster.
 *
 * The back buffer is compared against the previously displayed front buffer;
 * only changed spans are sent to the terminal.  This avoids clearing and
 * therefore avoids most visible flicker.
 */
#include "renderer.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define PI 3.14159265358979323846f

typedef struct Camera {
    float dir_x;
    float dir_y;
    float plane_x;
    float plane_y;
    int horizon;
    int view_h;
} Camera;

/* ------------------------------------------------------------------------- */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------- */

static int clamp_int(int value, int low, int high)
{
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}

static float clamp_float(float value, float low, float high)
{
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}

static void fill_cells(Cell *cells, int count, unsigned char fg, unsigned char bg)
{
    int i;
    for (i = 0; i < count; ++i) {
        cells[i].ch = ' ';
        cells[i].fg = fg;
        cells[i].bg = bg;
    }
}

/* ------------------------------------------------------------------------- */
/* Lifecycle and screen buffer                                               */
/* ------------------------------------------------------------------------- */

static bool allocate_renderer(Renderer *renderer, int width, int height)
{
    int count;

    if (width < 1) {
        width = 1;
    }
    if (height < 1) {
        height = 1;
    }
    renderer->width = width;
    renderer->height = height;
    renderer->force_redraw = true;

    count = width * height;
    renderer->front = (Cell *)malloc((size_t)count * sizeof(Cell));
    renderer->back = (Cell *)malloc((size_t)count * sizeof(Cell));
    renderer->zbuffer = (float *)malloc((size_t)width * sizeof(float));
    renderer->output_capacity = count * 40 + 8192;
    renderer->output = (char *)malloc((size_t)renderer->output_capacity);

    if (renderer->front == NULL || renderer->back == NULL ||
        renderer->zbuffer == NULL || renderer->output == NULL) {
        renderer_shutdown(renderer);
        return false;
    }

    fill_cells(renderer->front, count, COL_DEFAULT_FG, COL_DEFAULT_BG);
    fill_cells(renderer->back, count, COL_DEFAULT_FG, COL_DEFAULT_BG);
    return true;
}

bool renderer_init(Renderer *renderer, int width, int height)
{
    memset(renderer, 0, sizeof(*renderer));
    return allocate_renderer(renderer, width, height);
}

bool renderer_resize(Renderer *renderer, int width, int height)
{
    if (width == renderer->width && height == renderer->height) {
        renderer->force_redraw = true;
        return true;
    }
    renderer_shutdown(renderer);
    return allocate_renderer(renderer, width, height);
}

void renderer_shutdown(Renderer *renderer)
{
    free(renderer->front);
    free(renderer->back);
    free(renderer->zbuffer);
    free(renderer->output);
    renderer->front = NULL;
    renderer->back = NULL;
    renderer->zbuffer = NULL;
    renderer->output = NULL;
    renderer->output_capacity = 0;
    renderer->width = 0;
    renderer->height = 0;
}

int renderer_view_height(const Renderer *renderer)
{
    int height = renderer->height - RENDER_HUD_ROWS;
    if (height < 6) {
        height = renderer->height;
    }
    return height;
}

void renderer_begin_frame(Renderer *renderer)
{
    fill_cells(renderer->back, renderer->width * renderer->height,
               COL_DEFAULT_FG, COL_DEFAULT_BG);
}

void renderer_clear(Renderer *renderer, unsigned char fg, unsigned char bg)
{
    fill_cells(renderer->back, renderer->width * renderer->height, fg, bg);
}

void renderer_put(Renderer *renderer, int x, int y, char ch,
                  unsigned char fg, unsigned char bg)
{
    Cell *cell;
    if (x < 0 || y < 0 || x >= renderer->width || y >= renderer->height) {
        return;
    }
    cell = &renderer->back[y * renderer->width + x];
    cell->ch = (unsigned char)ch;
    cell->fg = fg;
    cell->bg = bg;
}

void renderer_put_fg(Renderer *renderer, int x, int y, char ch,
                     unsigned char fg)
{
    Cell *cell;
    if (x < 0 || y < 0 || x >= renderer->width || y >= renderer->height) {
        return;
    }
    cell = &renderer->back[y * renderer->width + x];
    cell->ch = (unsigned char)ch;
    cell->fg = fg;
}

void renderer_text(Renderer *renderer, int x, int y, const char *text,
                   unsigned char fg, unsigned char bg)
{
    int i;
    if (text == NULL) {
        return;
    }
    for (i = 0; text[i] != '\0'; ++i) {
        renderer_put(renderer, x + i, y, text[i], fg, bg);
    }
}

void renderer_text_fg(Renderer *renderer, int x, int y, const char *text,
                      unsigned char fg)
{
    int i;
    if (text == NULL) {
        return;
    }
    for (i = 0; text[i] != '\0'; ++i) {
        renderer_put_fg(renderer, x + i, y, text[i], fg);
    }
}

void renderer_text_center(Renderer *renderer, int y, const char *text,
                          unsigned char fg, unsigned char bg)
{
    int length;
    if (text == NULL) {
        return;
    }
    length = (int)strlen(text);
    renderer_text(renderer, (renderer->width - length) / 2, y,
                  text, fg, bg);
}

void renderer_text_center_fg(Renderer *renderer, int y, const char *text,
                             unsigned char fg)
{
    int length;
    if (text == NULL) {
        return;
    }
    length = (int)strlen(text);
    renderer_text_fg(renderer, (renderer->width - length) / 2, y, text, fg);
}

void renderer_fill_rect(Renderer *renderer, int x, int y, int w, int h,
                        char ch, unsigned char fg, unsigned char bg)
{
    int ix, iy;
    for (iy = y; iy < y + h; ++iy) {
        for (ix = x; ix < x + w; ++ix) {
            renderer_put(renderer, ix, iy, ch, fg, bg);
        }
    }
}

void renderer_box(Renderer *renderer, int x, int y, int w, int h,
                  unsigned char line_fg, unsigned char fill_bg)
{
    int ix;
    if (w < 2 || h < 2) {
        return;
    }
    renderer_fill_rect(renderer, x + 1, y + 1, w - 2, h - 2,
                       ' ', line_fg, fill_bg);
    for (ix = x + 1; ix < x + w - 1; ++ix) {
        renderer_put(renderer, ix, y, '-', line_fg, fill_bg);
        renderer_put(renderer, ix, y + h - 1, '-', line_fg, fill_bg);
    }
    for (ix = y + 1; ix < y + h - 1; ++ix) {
        renderer_put(renderer, x, ix, '|', line_fg, fill_bg);
        renderer_put(renderer, x + w - 1, ix, '|', line_fg, fill_bg);
    }
    renderer_put(renderer, x, y, '+', line_fg, fill_bg);
    renderer_put(renderer, x + w - 1, y, '+', line_fg, fill_bg);
    renderer_put(renderer, x, y + h - 1, '+', line_fg, fill_bg);
    renderer_put(renderer, x + w - 1, y + h - 1, '+', line_fg, fill_bg);
}

/* ------------------------------------------------------------------------- */
/* ANSI presentation                                                         */
/* ------------------------------------------------------------------------- */

static void out_append(Renderer *renderer, int *length, const char *text)
{
    int n = (int)strlen(text);
    if (*length + n >= renderer->output_capacity) {
        return;
    }
    memcpy(renderer->output + *length, text, (size_t)n);
    *length += n;
    renderer->output[*length] = '\0';
}

static void out_cursor(Renderer *renderer, int *length, int row, int column)
{
    char buffer[32];
    snprintf(buffer, sizeof(buffer), "\x1b[%d;%dH", row + 1, column + 1);
    out_append(renderer, length, buffer);
}

static void out_color(Renderer *renderer, int *length,
                      unsigned char fg, unsigned char bg)
{
    char buffer[40];
    snprintf(buffer, sizeof(buffer), "\x1b[38;5;%u;48;5;%um",
             (unsigned int)fg, (unsigned int)bg);
    out_append(renderer, length, buffer);
}

void renderer_present(Renderer *renderer)
{
    int length = 0;
    int y;
    int last_fg = -1;
    int last_bg = -1;
    bool force = renderer->force_redraw;

    for (y = 0; y < renderer->height; ++y) {
        int x = 0;
        while (x < renderer->width) {
            int start;
            int end;

            while (x < renderer->width) {
                const Cell *cell = &renderer->back[y * renderer->width + x];
                const Cell *old = &renderer->front[y * renderer->width + x];
                if (force || cell->ch != old->ch ||
                    cell->fg != old->fg || cell->bg != old->bg) {
                    break;
                }
                ++x;
            }
            if (x >= renderer->width) {
                break;
            }

            start = x;
            while (x < renderer->width) {
                const Cell *cell = &renderer->back[y * renderer->width + x];
                const Cell *old = &renderer->front[y * renderer->width + x];
                if (!force && cell->ch == old->ch &&
                    cell->fg == old->fg && cell->bg == old->bg) {
                    break;
                }
                ++x;
            }
            end = x;

            out_cursor(renderer, &length, y, start);
            for (x = start; x < end; ++x) {
                const Cell *cell = &renderer->back[y * renderer->width + x];
                char ch = (char)cell->ch;
                if (ch == '\0') {
                    ch = ' ';
                }
                if ((int)cell->fg != last_fg || (int)cell->bg != last_bg) {
                    out_color(renderer, &length, cell->fg, cell->bg);
                    last_fg = cell->fg;
                    last_bg = cell->bg;
                }
                if (length + 1 < renderer->output_capacity) {
                    renderer->output[length++] = ch;
                }
            }
        }
    }

    if (length > 0) {
        out_append(renderer, &length, "\x1b[0m");
        fwrite(renderer->output, 1, (size_t)length, stdout);
        fflush(stdout);
    }

    {
        Cell *temporary = renderer->front;
        renderer->front = renderer->back;
        renderer->back = temporary;
    }
    renderer->force_redraw = false;
}

/* ------------------------------------------------------------------------- */
/* Raycast world                                                             */
/* ------------------------------------------------------------------------- */

static Camera make_camera(const Renderer *renderer, const Player *player)
{
    Camera camera;
    float plane_length = tanf(player->fov_deg * 0.5f * PI / 180.0f);
    int view_h = renderer_view_height(renderer);

    camera.dir_x = cosf(player->angle);
    camera.dir_y = sinf(player->angle);
    camera.plane_x = -camera.dir_y * plane_length;
    camera.plane_y = camera.dir_x * plane_length;
    camera.view_h = view_h;
    camera.horizon = view_h / 2 + (int)lroundf(player->bob_offset);
    camera.horizon = clamp_int(camera.horizon, 1, view_h - 2);
    return camera;
}

static int wall_tier(float distance, int side)
{
    int tier;
    if (distance < 3.2f) {
        tier = 0;
    } else if (distance < 6.4f) {
        tier = 1;
    } else if (distance < 11.0f) {
        tier = 2;
    } else {
        tier = 3;
    }
    if (side == 1 && tier < 3) {
        ++tier;
    }
    return tier;
}

static char tier_char(int tier, int variant)
{
    if (tier == 0) {
        return variant ? '@' : '#';
    }
    if (tier == 1) {
        return variant ? '+' : '-';
    }
    return variant ? ':' : '.';
}

static char wall_glyph(int tile, float u, float v, int tier)
{
    int variant;

    u = clamp_float(u, 0.0f, 0.9999f);
    v = clamp_float(v, 0.0f, 0.9999f);
    variant = ((int)(u * 31.0f) * 7 + (int)(v * 23.0f) * 13) & 1;

    switch (tile) {
    case WALL_BRICK:
        if (v < 0.06f || fabsf(v - 0.33f) < 0.035f ||
            fabsf(v - 0.66f) < 0.035f) {
            return tier >= 2 ? ':' : '-';
        }
        if (((int)(u * 4.0f + floorf(v * 3.0f) * 0.5f)) % 4 == 0 &&
            u - floorf(u * 4.0f + floorf(v * 3.0f) * 0.5f) * 0.25f < 0.03f) {
            return tier >= 2 ? ':' : '|';
        }
        return tier_char(tier, variant);

    case WALL_STONE:
        if (variant == 1 && ((int)(u * 19.0f) + (int)(v * 17.0f)) % 11 == 0) {
            return tier >= 2 ? ':' : '+';
        }
        return tier_char(tier, variant);

    case WALL_TECH:
        if (u < 0.035f || u > 0.965f || v < 0.045f || v > 0.955f) {
            return tier >= 2 ? ':' : '=';
        }
        if (fabsf(v - 0.5f) < 0.055f && fabsf(u - 0.5f) < 0.20f) {
            return '*';
        }
        if (((int)(u * 12.0f) + (int)(v * 9.0f)) % 7 == 0) {
            return tier >= 2 ? ':' : '+';
        }
        return tier_char(tier, variant);

    case WALL_CORE:
        if (((int)(u * 14.0f) + (int)(v * 10.0f)) % 5 == 0) {
            return tier >= 2 ? '+' : '*';
        }
        if (fabsf(u - 0.5f) < 0.07f) {
            return tier >= 2 ? ':' : '@';
        }
        return tier_char(tier, variant);

    default:
        return tier_char(tier, variant);
    }
}

static void wall_colors(int tile, int tier,
                        unsigned char *fg, unsigned char *bg)
{
    static const unsigned char brick_fg[4] = { 210, 203, 167, 131 };
    static const unsigned char brick_bg[4] = { 94, 52, 52, 234 };
    static const unsigned char stone_fg[4] = { 16, 16, 17, 238 };
    static const unsigned char stone_bg[4] = { 238, 237, 236, 234 };
    static const unsigned char tech_fg[4]  = { 51, 45, 39, 37 };
    static const unsigned char tech_bg[4]  = { 23, 17, 17, 234 };
    static const unsigned char core_fg[4]  = { 226, 220, 214, 178 };
    static const unsigned char core_bg[4]  = { 94, 58, 52, 234 };

    if (tier < 0) {
        tier = 0;
    } else if (tier > 3) {
        tier = 3;
    }

    switch (tile) {
    case WALL_BRICK:
        *fg = brick_fg[tier];
        *bg = brick_bg[tier];
        break;
    case WALL_STONE:
        *fg = stone_fg[tier];
        *bg = stone_bg[tier];
        break;
    case WALL_TECH:
        *fg = tech_fg[tier];
        *bg = tech_bg[tier];
        break;
    case WALL_CORE:
        *fg = core_fg[tier];
        *bg = core_bg[tier];
        break;
    default:
        *fg = 240;
        *bg = 234;
        break;
    }
}

static void draw_ceiling_and_floor(Renderer *renderer, const Camera *camera,
                                   const Player *player)
{
    int width = renderer->width;
    int view_h = camera->view_h;
    int horizon = camera->horizon;
    float ray_x0 = camera->dir_x - camera->plane_x;
    float ray_y0 = camera->dir_y - camera->plane_y;
    float ray_x1 = camera->dir_x + camera->plane_x;
    float ray_y1 = camera->dir_y + camera->plane_y;
    int y, x;

    /* Ceiling: dark service deck with panel seams and occasional lamps. */
    for (y = 0; y < horizon; ++y) {
        float row_distance = (0.5f * (float)view_h) /
                             ((float)(horizon - y) + 0.5f);
        float step_x = row_distance * (ray_x1 - ray_x0) / (float)width;
        float step_y = row_distance * (ray_y1 - ray_y0) / (float)width;
        float world_x = player->x + row_distance * ray_x0;
        float world_y = player->y + row_distance * ray_y0;

        for (x = 0; x < width; ++x) {
            int gx = (int)floorf(world_x * 2.0f);
            int gy = (int)floorf(world_y * 2.0f);
            unsigned char fg;
            unsigned char bg;
            char glyph = ' ';

            if (row_distance < 4.5f) {
                fg = 242;
                bg = 17;
            } else if (row_distance < 11.0f) {
                fg = 239;
                bg = 17;
            } else {
                fg = 236;
                bg = 234;
            }

            if (gx % 16 == 0 && gy % 16 == 0) {
                glyph = '*';
                fg = 226;
            } else if (gx % 8 == 0 && gy % 8 == 0) {
                glyph = '+';
                fg = 244;
            } else if (gx % 8 == 0) {
                glyph = '-';
            } else if (gy % 8 == 0) {
                glyph = '|';
            } else if (((gx + gy) & 1) != 0) {
                glyph = '.';
            }

            renderer_put(renderer, x, y, glyph, fg, bg);
            world_x += step_x;
            world_y += step_y;
        }
    }

    /* Floor: industrial checker plate with a subtle perspective grid. */
    for (y = horizon; y < view_h; ++y) {
        float row_distance = (0.5f * (float)view_h) /
                             ((float)(y - horizon) + 0.5f);
        float step_x = row_distance * (ray_x1 - ray_x0) / (float)width;
        float step_y = row_distance * (ray_y1 - ray_y0) / (float)width;
        float world_x = player->x + row_distance * ray_x0;
        float world_y = player->y + row_distance * ray_y0;

        for (x = 0; x < width; ++x) {
            int gx = (int)floorf(world_x * 2.0f);
            int gy = (int)floorf(world_y * 2.0f);
            unsigned char fg;
            unsigned char bg;
            char glyph = ' ';

            if (row_distance < 3.0f) {
                fg = 245;
                bg = 235;
            } else if (row_distance < 8.0f) {
                fg = 241;
                bg = 234;
            } else if (row_distance < 16.0f) {
                fg = 238;
                bg = 233;
            } else {
                fg = 235;
                bg = 232;
            }

            if (gx % 8 == 0 && gy % 8 == 0) {
                glyph = '+';
                fg = (row_distance < 7.0f) ? 250 : 240;
            } else if (gx % 8 == 0) {
                glyph = '-';
                fg = (row_distance < 7.0f) ? 248 : 239;
            } else if (gy % 8 == 0) {
                glyph = '|';
                fg = (row_distance < 7.0f) ? 248 : 239;
            } else if (((gx + gy) & 1) != 0) {
                glyph = '.';
            }

            renderer_put(renderer, x, y, glyph, fg, bg);
            world_x += step_x;
            world_y += step_y;
        }
    }
}

static void draw_walls(Renderer *renderer, const Camera *camera,
                       const Map *map, const Player *player)
{
    int x;
    int width = renderer->width;
    int view_h = camera->view_h;
    int horizon = camera->horizon;

    for (x = 0; x < width; ++x) {
        float camera_x = 2.0f * (float)x / (float)width - 1.0f;
        float ray_x = camera->dir_x + camera->plane_x * camera_x;
        float ray_y = camera->dir_y + camera->plane_y * camera_x;
        RayHit hit;

        if (!map_raycast(map, player->x, player->y, ray_x, ray_y, 40.0f, &hit)) {
            renderer->zbuffer[x] = 1.0e30f;
            continue;
        }

        renderer->zbuffer[x] = hit.distance;
        {
            float distance = hit.distance;
            int line_height;
            int draw_start;
            int draw_end;
            int y;
            int tier;

            if (distance < 0.08f) {
                distance = 0.08f;
            }
            line_height = (int)((float)view_h * 0.95f / distance);
            if (line_height < 1) {
                line_height = 1;
            }
            draw_start = horizon - line_height / 2;
            draw_end = draw_start + line_height;
            tier = wall_tier(distance, hit.side);

            for (y = draw_start; y < draw_end; ++y) {
                float v;
                char glyph;
                unsigned char fg, bg;

                if (y < 0 || y >= view_h) {
                    continue;
                }
                v = (float)(y - draw_start) / (float)line_height;
                glyph = wall_glyph(hit.tile, hit.wall_x, v, tier);
                wall_colors(hit.tile, tier, &fg, &bg);
                renderer_put(renderer, x, y, glyph, fg, bg);
            }
        }
    }
}

/* ------------------------------------------------------------------------- */
/* Billboards: enemies and pickups                                           */
/* ------------------------------------------------------------------------- */

static const char *basic_art[8] = {
    "   ___   ",
    "  /o o\\  ",
    " |  ^  | ",
    " | --- | ",
    "  \\ | /  ",
    "   /|\\   ",
    "  / | \\  ",
    "    |    "
};

static const char *fast_art[8] = {
    "   /\\    ",
    "  /oo\\   ",
    "  \\  /   ",
    " /|##|\\  ",
    "  |##|   ",
    "  /  \\   ",
    " /    \\  ",
    "   /\\    "
};

static const char *heavy_art[8] = {
    " /#####\\ ",
    "| @   @ |",
    "|  ___  |",
    "| |###| |",
    " \\#####/ ",
    " /|   |\\ ",
    "  |   |  ",
    " /|   |\\ "
};

static const char *corpse_art[3] = {
    "  ___  ",
    " /xxx\\ ",
    "  ---  "
};

static const char *health_art[3] = {
    "  +  ",
    "[H+]",
    "  +  "
};

static const char *ammo_art[3] = {
    "  =  ",
    "[AA]",
    "  =  "
};

static bool project_point(const Camera *camera, const Player *player,
                          float world_x, float world_y,
                          float *out_tx, float *out_ty)
{
    float dx = world_x - player->x;
    float dy = world_y - player->y;
    float determinant = camera->plane_x * camera->dir_y -
                        camera->dir_x * camera->plane_y;
    float inverse;

    if (fabsf(determinant) < 0.00001f) {
        return false;
    }
    inverse = 1.0f / determinant;
    *out_tx = inverse * (camera->dir_y * dx - camera->dir_x * dy);
    *out_ty = inverse * (-camera->plane_y * dx + camera->plane_x * dy);
    return *out_ty > 0.12f;
}

static void draw_billboard(Renderer *renderer, const Camera *camera,
                           float transform_x, float transform_y,
                           const char *const *art, int art_width, int art_height,
                           float height_scale, float lift, float bob_rows,
                           unsigned char fg)
{
    int view_h = camera->view_h;
    int width = renderer->width;
    int screen_x;
    int sprite_height;
    int sprite_width;
    int left;
    int top;
    int feet;
    int y, x;

    if (transform_y <= 0.12f) {
        return;
    }
    screen_x = (int)((float)width * 0.5f *
                     (1.0f + transform_x / transform_y));
    sprite_height = (int)((float)view_h * 0.95f / transform_y * height_scale);
    if (sprite_height < 1) {
        return;
    }
    sprite_width = (int)((float)sprite_height *
                         ((float)art_width / (float)art_height) * 0.55f);
    if (sprite_width < 1) {
        sprite_width = 1;
    }

    feet = camera->horizon + (int)((float)view_h * 0.95f /
                                  transform_y * 0.5f);
    top = feet - sprite_height - (int)(lift * (float)view_h *
                                      0.95f / transform_y) +
          (int)bob_rows;
    left = screen_x - sprite_width / 2;

    for (x = left; x < left + sprite_width; ++x) {
        int texture_x;
        if (x < 0 || x >= width) {
            continue;
        }
        if (transform_y >= renderer->zbuffer[x]) {
            continue;
        }
        texture_x = (x - left) * art_width / sprite_width;
        if (texture_x < 0 || texture_x >= art_width) {
            continue;
        }

        for (y = top; y < top + sprite_height; ++y) {
            int texture_y;
            const char *row;
            char glyph;
            if (y < 0 || y >= view_h) {
                continue;
            }
            texture_y = (y - top) * art_height / sprite_height;
            if (texture_y < 0 || texture_y >= art_height) {
                continue;
            }
            row = art[texture_y];
            if ((int)strlen(row) <= texture_x) {
                continue;
            }
            glyph = row[texture_x];
            if (glyph == ' ' || glyph == '\0') {
                continue;
            }
            renderer_put_fg(renderer, x, y, glyph, fg);
        }
    }
}

static unsigned char enemy_color(const Enemy *enemy, float distance)
{
    static const unsigned char colors[ENEMY_TYPE_COUNT][4] = {
        { 46, 40, 34, 28 },
        { 201, 200, 164, 127 },
        { 196, 160, 124, 88 }
    };
    int tier;
    int type = (int)enemy->type;

    if (enemy->hit_flash > 0.0f) {
        return COL_WHITE;
    }
    if (type < 0 || type >= ENEMY_TYPE_COUNT) {
        type = 0;
    }
    if (distance < 3.2f) {
        tier = 0;
    } else if (distance < 6.4f) {
        tier = 1;
    } else if (distance < 11.0f) {
        tier = 2;
    } else {
        tier = 3;
    }
    return colors[type][tier];
}

static void draw_enemies(Renderer *renderer, const Camera *camera,
                         const Player *player, const EnemyManager *enemies)
{
    int i;
    for (i = 0; i < MAX_ENEMIES; ++i) {
        const Enemy *enemy = &enemies->enemies[i];
        float tx, ty;
        float bob;

        if (!enemy->active) {
            continue;
        }
        if (!project_point(camera, player, enemy->x, enemy->y, &tx, &ty)) {
            continue;
        }
        if (ty > 30.0f) {
            continue;
        }

        if (enemy->state == ENEMY_DYING) {
            draw_billboard(renderer, camera, tx, ty,
                           corpse_art, 7, 3,
                           0.18f, 0.0f, 0.0f, 240);
            continue;
        }

        bob = sinf(enemy->bob_phase) * 0.45f;
        if (enemy->type == ENEMY_BASIC) {
            draw_billboard(renderer, camera, tx, ty,
                           basic_art, 9, 8, 0.82f, 0.02f, bob,
                           enemy_color(enemy, ty));
        } else if (enemy->type == ENEMY_FAST) {
            draw_billboard(renderer, camera, tx, ty,
                           fast_art, 9, 8, 0.80f, 0.02f, bob,
                           enemy_color(enemy, ty));
        } else {
            draw_billboard(renderer, camera, tx, ty,
                           heavy_art, 9, 8, 0.86f, 0.02f, bob,
                           enemy_color(enemy, ty));
        }
    }
}

static void draw_pickups(Renderer *renderer, const Camera *camera,
                         const Player *player, const Map *map, float time)
{
    int i;
    for (i = 0; i < map->pickup_count; ++i) {
        const Pickup *pickup = &map->pickups[i];
        float tx, ty;
        float bob;
        unsigned char color;

        if (!pickup->active) {
            continue;
        }
        if (!project_point(camera, player, pickup->x, pickup->y, &tx, &ty)) {
            continue;
        }
        if (ty > 18.0f) {
            continue;
        }
        bob = sinf(time * 2.4f + pickup->bob_phase) * 0.7f;

        if (pickup->type == PICKUP_HEALTH) {
            color = ((int)(time * 4.0f + pickup->bob_phase) & 1) ?
                    COL_GOOD : 82;
            draw_billboard(renderer, camera, tx, ty,
                           health_art, 5, 3, 0.32f, 0.13f, bob, color);
        } else {
            color = ((int)(time * 4.0f + pickup->bob_phase) & 1) ?
                    COL_WARN : 214;
            draw_billboard(renderer, camera, tx, ty,
                           ammo_art, 5, 3, 0.32f, 0.13f, bob, color);
        }
    }
}

void renderer_draw_world(Renderer *renderer, const Map *map,
                         const Player *player, const EnemyManager *enemies,
                         float time)
{
    Camera camera = make_camera(renderer, player);

    draw_ceiling_and_floor(renderer, &camera, player);
    draw_walls(renderer, &camera, map, player);
    draw_enemies(renderer, &camera, player, enemies);
    draw_pickups(renderer, &camera, player, map, time);
}

/* ------------------------------------------------------------------------- */
/* First-person weapon                                                       */
/* ------------------------------------------------------------------------- */

static const char *gun_art[9] = {
    "        .-------------------.        ",
    "       /_____________________\\       ",
    "      /  ____         ____    \\      ",
    "     /  |    |       |    |    \\     ",
    "    /___|____|_______|____|_____\\    ",
    "   |    |    |       |    |      |   ",
    "   |____|____|_______|____|______|   ",
    "      /    /             \\    \\      ",
    "     /____/               \\____\\     "
};

static unsigned char gun_color(char c)
{
    if (c == '_') {
        return 245;
    }
    if (c == '.' || c == '-') {
        return 252;
    }
    if (c == '|' || c == '/' || c == '\\') {
        return 243;
    }
    return 250;
}

void renderer_draw_weapon(Renderer *renderer, const Weapon *weapon,
                          const Player *player)
{
    int view_h = renderer_view_height(renderer);
    int gun_width = 37;
    int gun_height = 9;
    int reload_drop = 0;
    int x0, y0, line;

    if (view_h < 12 || renderer->width < gun_width) {
        return;
    }

    if (weapon->reloading) {
        float progress = weapon_reload_progress(weapon);
        reload_drop = (int)(sinf(progress * PI) * 5.0f);
    }

    x0 = renderer->width / 2 - gun_width / 2 +
         (int)(sinf(player->bob_phase) * 1.1f);
    y0 = view_h - gun_height +
         (int)(player->bob_offset * 0.5f) +
         (int)(weapon->recoil * 1.8f) + reload_drop;

    if (weapon->muzzle_flash > 0.0f) {
        static const char *flash_a[3] = {
            "      \\  |  /      ",
            "    --  ( * )  --    ",
            "      /  |  \\      "
        };
        static const char *flash_b[3] = {
            "       \\ | /       ",
            "    --- (***) ---    ",
            "       / | \\       "
        };
        const char *const *flash =
            (weapon->muzzle_flash > 0.032f) ? flash_a : flash_b;
        int flash_x = renderer->width / 2 - 10;
        int flash_y = y0 - 3;
        int fy;
        for (fy = 0; fy < 3; ++fy) {
            int fx;
            for (fx = 0; flash[fy][fx] != '\0'; ++fx) {
                if (flash[fy][fx] != ' ') {
                    renderer_put_fg(renderer, flash_x + fx, flash_y + fy,
                                    flash[fy][fx],
                                    fy == 1 ? COL_WHITE : COL_WARN);
                }
            }
        }
    }

    for (line = 0; line < gun_height; ++line) {
        int column;
        const char *row = gun_art[line];
        for (column = 0; row[column] != '\0'; ++column) {
            char c = row[column];
            if (c != ' ') {
                renderer_put_fg(renderer, x0 + column, y0 + line, c,
                                gun_color(c));
            }
        }
    }
}
