/*
 * renderer.h - ANSI screen buffer, raycast world renderer and HUD helpers.
 */
#ifndef RENDERER_H
#define RENDERER_H

#include <stdbool.h>
#include "map.h"
#include "player.h"
#include "enemy.h"
#include "weapon.h"

#define RENDER_HUD_ROWS 3

/* A small semantic slice of the xterm-256 palette. */
#define COL_DEFAULT_FG   252
#define COL_DEFAULT_BG   232
#define COL_DIM          240
#define COL_DIMMER       237
#define COL_WHITE        231
#define COL_ACCENT       51
#define COL_ACCENT_DIM   37
#define COL_GOOD         46
#define COL_GOOD_DIM     34
#define COL_WARN         220
#define COL_WARN_DIM     178
#define COL_DANGER       196
#define COL_DANGER_DIM   124
#define COL_PANEL        234
#define COL_PANEL_DARK   17
#define COL_PANEL_LINE   24
#define COL_MENU_FG      250
#define COL_MENU_BG      232
#define COL_MENU_LINE    45

typedef struct Cell {
    unsigned char ch;
    unsigned char fg;
    unsigned char bg;
} Cell;

typedef struct Renderer {
    int width;
    int height;
    Cell *front;
    Cell *back;
    float *zbuffer;
    char *output;
    int output_capacity;
    bool force_redraw;
} Renderer;

bool renderer_init(Renderer *renderer, int width, int height);
bool renderer_resize(Renderer *renderer, int width, int height);
void renderer_shutdown(Renderer *renderer);

int renderer_view_height(const Renderer *renderer);

void renderer_begin_frame(Renderer *renderer);
void renderer_present(Renderer *renderer);

void renderer_clear(Renderer *renderer, unsigned char fg, unsigned char bg);
void renderer_fill_rect(Renderer *renderer, int x, int y, int w, int h,
                        char ch, unsigned char fg, unsigned char bg);
void renderer_put(Renderer *renderer, int x, int y, char ch,
                  unsigned char fg, unsigned char bg);
void renderer_put_fg(Renderer *renderer, int x, int y, char ch,
                     unsigned char fg);
void renderer_text(Renderer *renderer, int x, int y, const char *text,
                   unsigned char fg, unsigned char bg);
void renderer_text_fg(Renderer *renderer, int x, int y, const char *text,
                      unsigned char fg);
void renderer_text_center(Renderer *renderer, int y, const char *text,
                          unsigned char fg, unsigned char bg);
void renderer_text_center_fg(Renderer *renderer, int y, const char *text,
                             unsigned char fg);
void renderer_box(Renderer *renderer, int x, int y, int w, int h,
                  unsigned char line_fg, unsigned char fill_bg);

void renderer_draw_world(Renderer *renderer, const Map *map,
                         const Player *player, const EnemyManager *enemies,
                         float time);
void renderer_draw_weapon(Renderer *renderer, const Weapon *weapon,
                          const Player *player);

#endif /* RENDERER_H */
