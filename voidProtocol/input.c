/*
 * input.c - platform keyboard input and terminal setup.
 *
 * Windows uses ReadConsoleInput so key releases, arrow keys and Shift are
 * available.  POSIX terminals use a non-blocking raw read with short hold
 * timers (terminal protocols do not report key releases).
 */
#include "input.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#ifndef ENABLE_VIRTUAL_TERMINAL_PROCESSING
#define ENABLE_VIRTUAL_TERMINAL_PROCESSING 0x0004
#endif
#ifndef ENABLE_QUICK_EDIT_MODE
#define ENABLE_QUICK_EDIT_MODE 0x0040
#endif

static HANDLE g_input_handle = INVALID_HANDLE_VALUE;
static HANDLE g_output_handle = INVALID_HANDLE_VALUE;
static DWORD g_old_input_mode = 0;
static DWORD g_old_output_mode = 0;
static bool g_windows_ready = false;
static LARGE_INTEGER g_perf_frequency;
static bool g_perf_ready = false;
static SMALL_RECT g_old_window;
static COORD g_old_cursor;
static bool g_have_window_state = false;

/*
 * Classic conhost can keep a large scrollback buffer while showing only its
 * bottom rows.  ANSI cursor positions are buffer-relative, so move the
 * viewport to the buffer origin before drawing.  The original window is
 * restored on shutdown.
 */
static void windows_align_console_origin(void)
{
    CONSOLE_SCREEN_BUFFER_INFO info;
    SMALL_RECT window;

    if (!GetConsoleScreenBufferInfo(g_output_handle, &info)) {
        return;
    }
    if (info.srWindow.Left == 0 && info.srWindow.Top == 0) {
        return;
    }
    window.Left = 0;
    window.Top = 0;
    window.Right = (SHORT)(info.srWindow.Right - info.srWindow.Left);
    window.Bottom = (SHORT)(info.srWindow.Bottom - info.srWindow.Top);
    if (window.Right >= info.dwSize.X || window.Bottom >= info.dwSize.Y) {
        return;
    }
    SetConsoleWindowInfo(g_output_handle, TRUE, &window);
}

#else /* POSIX */

#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <sys/ioctl.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

static struct termios g_old_termios;
static int g_old_flags = 0;
static bool g_posix_ready = false;
static double g_hold_until[KEY_COUNT];

static void restore_terminal_from_signal(int signal_number)
{
    static const char leave[] =
        "\x1b[0m\x1b[?7h\x1b[?25h\x1b[?1049l";
    write(STDOUT_FILENO, leave, sizeof(leave) - 1);
    if (g_posix_ready) {
        tcsetattr(STDIN_FILENO, TCSANOW, &g_old_termios);
        fcntl(STDIN_FILENO, F_SETFL, g_old_flags);
    }
    _exit(128 + signal_number);
}

#endif

static const char *ANSI_ENTER =
    "\x1b[?1049h"   /* alternate screen */
    "\x1b[?25l"     /* hide cursor */
    "\x1b[?7l"      /* disable autowrap */
    "\x1b[2J\x1b[H";
static const char *ANSI_LEAVE =
    "\x1b[0m"
    "\x1b[?7h"      /* restore autowrap */
    "\x1b[?25h"     /* show cursor */
    "\x1b[?1049l";  /* leave alternate screen */

static void terminal_size(int *width, int *height)
{
#ifdef _WIN32
    CONSOLE_SCREEN_BUFFER_INFO info;
    if (g_output_handle != INVALID_HANDLE_VALUE &&
        GetConsoleScreenBufferInfo(g_output_handle, &info)) {
        *width = info.srWindow.Right - info.srWindow.Left + 1;
        *height = info.srWindow.Bottom - info.srWindow.Top + 1;
        return;
    }
#else
    struct winsize ws;
    if (ioctl(STDOUT_FILENO, TIOCGWINSZ, &ws) == 0 &&
        ws.ws_col > 0 && ws.ws_row > 0) {
        *width = (int)ws.ws_col;
        *height = (int)ws.ws_row;
        return;
    }
#endif
    *width = 120;
    *height = 40;
}

static void refresh_terminal_size(InputState *input)
{
    int width = 0;
    int height = 0;
    terminal_size(&width, &height);
    if (width != input->width || height != input->height) {
        input->width = width;
        input->height = height;
        input->resized = true;
#ifdef _WIN32
        windows_align_console_origin();
#endif
    }
}

bool input_init(InputState *input)
{
    memset(input, 0, sizeof(*input));
    setvbuf(stdout, NULL, _IOFBF, 1 << 16);

#ifdef _WIN32
    g_input_handle = GetStdHandle(STD_INPUT_HANDLE);
    g_output_handle = GetStdHandle(STD_OUTPUT_HANDLE);
    if (g_input_handle == INVALID_HANDLE_VALUE ||
        g_output_handle == INVALID_HANDLE_VALUE) {
        return false;
    }

    if (!GetConsoleMode(g_input_handle, &g_old_input_mode) ||
        !GetConsoleMode(g_output_handle, &g_old_output_mode)) {
        return false;
    }

    {
        DWORD output_mode = g_old_output_mode;
        output_mode |= ENABLE_PROCESSED_OUTPUT;
        output_mode |= ENABLE_VIRTUAL_TERMINAL_PROCESSING;
        if (!SetConsoleMode(g_output_handle, output_mode)) {
            return false;
        }
    }

    {
        DWORD input_mode = g_old_input_mode;
        input_mode &= ~(ENABLE_ECHO_INPUT | ENABLE_LINE_INPUT |
                        ENABLE_MOUSE_INPUT | ENABLE_PROCESSED_INPUT);
        input_mode |= ENABLE_EXTENDED_FLAGS;
        input_mode &= ~ENABLE_QUICK_EDIT_MODE;
        if (!SetConsoleMode(g_input_handle, input_mode)) {
            SetConsoleMode(g_output_handle, g_old_output_mode);
            return false;
        }
    }

    FlushConsoleInputBuffer(g_input_handle);
    SetConsoleTitleA("VOID PROTOCOL - Terminal FPS");
    {
        CONSOLE_SCREEN_BUFFER_INFO info;
        if (GetConsoleScreenBufferInfo(g_output_handle, &info)) {
            g_old_window = info.srWindow;
            g_old_cursor = info.dwCursorPosition;
            g_have_window_state = true;
        }
    }
    windows_align_console_origin();
    QueryPerformanceFrequency(&g_perf_frequency);
    g_perf_ready = true;
    g_windows_ready = true;

#else
    if (tcgetattr(STDIN_FILENO, &g_old_termios) != 0) {
        return false;
    }
    {
        struct termios raw = g_old_termios;
        raw.c_lflag &= (tcflag_t)~(ICANON | ECHO);
        raw.c_iflag &= (tcflag_t)~(IXON | ICRNL);
        raw.c_cc[VMIN] = 0;
        raw.c_cc[VTIME] = 0;
        if (tcsetattr(STDIN_FILENO, TCSANOW, &raw) != 0) {
            return false;
        }
    }
    g_old_flags = fcntl(STDIN_FILENO, F_GETFL, 0);
    fcntl(STDIN_FILENO, F_SETFL, g_old_flags | O_NONBLOCK);
    signal(SIGINT, restore_terminal_from_signal);
    signal(SIGTERM, restore_terminal_from_signal);
    g_posix_ready = true;
#endif

    fputs(ANSI_ENTER, stdout);
    fflush(stdout);
#ifdef _WIN32
    windows_align_console_origin();
#endif
    refresh_terminal_size(input);
    input->resized = false;
    return true;
}

void input_shutdown(InputState *input)
{
    (void)input;
    fputs(ANSI_LEAVE, stdout);
    fflush(stdout);

#ifdef _WIN32
    if (g_have_window_state) {
        SetConsoleWindowInfo(g_output_handle, TRUE, &g_old_window);
        SetConsoleCursorPosition(g_output_handle, g_old_cursor);
        g_have_window_state = false;
    }
    if (g_windows_ready) {
        SetConsoleMode(g_input_handle, g_old_input_mode);
        SetConsoleMode(g_output_handle, g_old_output_mode);
        g_windows_ready = false;
    }
#else
    if (g_posix_ready) {
        tcsetattr(STDIN_FILENO, TCSANOW, &g_old_termios);
        fcntl(STDIN_FILENO, F_SETFL, g_old_flags);
        g_posix_ready = false;
    }
#endif
}

#ifdef _WIN32
static int map_windows_key(WORD virtual_key, char ascii)
{
    if (ascii != 0) {
        char c = ascii;
        if (c >= 'a' && c <= 'z') {
            c = (char)(c - 'a' + 'A');
        }
        switch (c) {
        case 'W': return KEY_W;
        case 'A': return KEY_A;
        case 'S': return KEY_S;
        case 'D': return KEY_D;
        case 'R': return KEY_R;
        case 'Q': return KEY_Q;
        case 'M': return KEY_M;
        case '[': return KEY_LEFT_BRACKET;
        case ']': return KEY_RIGHT_BRACKET;
        case ' ': return KEY_SPACE;
        case '\r':
        case '\n': return KEY_ENTER;
        case 27: return KEY_ESCAPE;
        default: break;
        }
    }

    if (virtual_key >= 'A' && virtual_key <= 'Z') {
        switch (virtual_key) {
        case 'W': return KEY_W;
        case 'A': return KEY_A;
        case 'S': return KEY_S;
        case 'D': return KEY_D;
        case 'R': return KEY_R;
        case 'Q': return KEY_Q;
        case 'M': return KEY_M;
        default: break;
        }
    }

    switch (virtual_key) {
    case VK_UP:     return KEY_UP;
    case VK_DOWN:   return KEY_DOWN;
    case VK_LEFT:   return KEY_LEFT;
    case VK_RIGHT:  return KEY_RIGHT;
    case VK_SPACE:  return KEY_SPACE;
    case VK_RETURN: return KEY_ENTER;
    case VK_ESCAPE: return KEY_ESCAPE;
    case VK_OEM_4:  return KEY_LEFT_BRACKET;
    case VK_OEM_6:  return KEY_RIGHT_BRACKET;
    default:        return KEY_NONE;
    }
}
#endif

void input_poll(InputState *input)
{
    int i;

    input->resized = false;
    for (i = 0; i < KEY_COUNT; ++i) {
        input->pressed[i] = false;
        input->released[i] = false;
    }

#ifdef _WIN32
    {
        DWORD available = 0;
        while (GetNumberOfConsoleInputEvents(g_input_handle, &available) &&
               available > 0) {
            INPUT_RECORD record;
            DWORD read_count = 0;
            if (!ReadConsoleInputA(g_input_handle, &record, 1, &read_count) ||
                read_count == 0) {
                break;
            }

            if (record.EventType == KEY_EVENT) {
                const KEY_EVENT_RECORD *key = &record.Event.KeyEvent;
                int mapped = map_windows_key(key->wVirtualKeyCode,
                                             key->uChar.AsciiChar);
                if (mapped != KEY_NONE) {
                    if (key->bKeyDown) {
                        if (!input->down[mapped]) {
                            input->pressed[mapped] = true;
                        }
                        input->down[mapped] = true;
                    } else {
                        if (input->down[mapped]) {
                            input->released[mapped] = true;
                        }
                        input->down[mapped] = false;
                    }
                }
            } else if (record.EventType == WINDOW_BUFFER_SIZE_EVENT) {
                refresh_terminal_size(input);
            } else if (record.EventType == FOCUS_EVENT) {
                if (!record.Event.FocusEvent.bSetFocus) {
                    for (i = 0; i < KEY_COUNT; ++i) {
                        input->down[i] = false;
                    }
                }
            }
        }
    }

    {
        bool shift = (GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0;
        if (shift && !input->down[KEY_SHIFT]) {
            input->pressed[KEY_SHIFT] = true;
        } else if (!shift && input->down[KEY_SHIFT]) {
            input->released[KEY_SHIFT] = true;
        }
        input->down[KEY_SHIFT] = shift;
    }
    refresh_terminal_size(input);

#else
    {
        double now = input_now_seconds();
        unsigned char buffer[128];
        ssize_t count;

        for (i = 0; i < KEY_COUNT; ++i) {
            if (input->down[i] && g_hold_until[i] <= now) {
                input->down[i] = false;
                input->released[i] = true;
            }
        }

        while ((count = read(STDIN_FILENO, buffer, sizeof(buffer))) > 0) {
            ssize_t p;
            for (p = 0; p < count; ++p) {
                unsigned char c = buffer[p];
                int key = KEY_NONE;
                bool uppercase = false;

                if (c == 27) {
                    if (p + 2 < count && buffer[p + 1] == '[') {
                        switch (buffer[p + 2]) {
                        case 'A': key = KEY_UP; break;
                        case 'B': key = KEY_DOWN; break;
                        case 'C': key = KEY_RIGHT; break;
                        case 'D': key = KEY_LEFT; break;
                        default: break;
                        }
                        if (key != KEY_NONE) {
                            p += 2;
                        }
                    }
                    if (key == KEY_NONE) {
                        key = KEY_ESCAPE;
                    }
                } else if (c == '\r' || c == '\n') {
                    key = KEY_ENTER;
                } else if (c == ' ') {
                    key = KEY_SPACE;
                } else if (c == '[') {
                    key = KEY_LEFT_BRACKET;
                } else if (c == ']') {
                    key = KEY_RIGHT_BRACKET;
                } else if (c >= 'A' && c <= 'Z') {
                    uppercase = true;
                    c = (unsigned char)(c - 'A' + 'a');
                }

                if (key == KEY_NONE) {
                    switch (c) {
                    case 'w': key = KEY_W; break;
                    case 'a': key = KEY_A; break;
                    case 's': key = KEY_S; break;
                    case 'd': key = KEY_D; break;
                    case 'r': key = KEY_R; break;
                    case 'q': key = KEY_Q; break;
                    case 'm': key = KEY_M; break;
                    default: break;
                    }
                }

                if (uppercase) {
                    if (!input->down[KEY_SHIFT]) {
                        input->pressed[KEY_SHIFT] = true;
                    }
                    input->down[KEY_SHIFT] = true;
                    g_hold_until[KEY_SHIFT] = now + 0.22;
                }

                if (key != KEY_NONE) {
                    if (!input->down[key]) {
                        input->pressed[key] = true;
                    }
                    input->down[key] = true;
                    g_hold_until[key] = now + 0.22;
                }
            }
        }
        (void)errno;
    }

    refresh_terminal_size(input);
#endif
}

bool input_down(const InputState *input, KeyCode key)
{
    return key >= 0 && key < KEY_COUNT && input->down[key];
}

bool input_pressed(const InputState *input, KeyCode key)
{
    return key >= 0 && key < KEY_COUNT && input->pressed[key];
}

bool input_released(const InputState *input, KeyCode key)
{
    return key >= 0 && key < KEY_COUNT && input->released[key];
}

double input_now_seconds(void)
{
#ifdef _WIN32
    LARGE_INTEGER counter;
    if (!g_perf_ready) {
        QueryPerformanceFrequency(&g_perf_frequency);
        g_perf_ready = true;
    }
    QueryPerformanceCounter(&counter);
    return (double)counter.QuadPart / (double)g_perf_frequency.QuadPart;
#else
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec / 1000000000.0;
#endif
}

void input_sleep_ms(int milliseconds)
{
    if (milliseconds <= 0) {
        return;
    }
#ifdef _WIN32
    Sleep((DWORD)milliseconds);
#else
    {
        struct timespec ts;
        ts.tv_sec = milliseconds / 1000;
        ts.tv_nsec = (long)(milliseconds % 1000) * 1000000L;
        nanosleep(&ts, NULL);
    }
#endif
}
