/*
 * input.h - keyboard state, terminal lifecycle and frame timing.
 */
#ifndef INPUT_H
#define INPUT_H

#include <stdbool.h>

typedef enum KeyCode {
    KEY_NONE = -1,
    KEY_W = 0,
    KEY_A,
    KEY_S,
    KEY_D,
    KEY_UP,
    KEY_DOWN,
    KEY_LEFT,
    KEY_RIGHT,
    KEY_SPACE,
    KEY_R,
    KEY_ESCAPE,
    KEY_ENTER,
    KEY_SHIFT,
    KEY_Q,
    KEY_M,
    KEY_LEFT_BRACKET,
    KEY_RIGHT_BRACKET,
    KEY_COUNT
} KeyCode;

typedef struct InputState {
    bool down[KEY_COUNT];
    bool pressed[KEY_COUNT];
    bool released[KEY_COUNT];
    int width;
    int height;
    bool resized;
} InputState;

bool input_init(InputState *input);
void input_shutdown(InputState *input);
void input_poll(InputState *input);

bool input_down(const InputState *input, KeyCode key);
bool input_pressed(const InputState *input, KeyCode key);
bool input_released(const InputState *input, KeyCode key);

double input_now_seconds(void);
void input_sleep_ms(int milliseconds);

#endif /* INPUT_H */
