# VOID PROTOCOL - terminal raycasting FPS
#
# Targets:
#   make            build the game
#   make run        build and launch
#   make selftest   build and run the headless validation suite
#   make clean      remove objects and binaries

CC      := gcc
CFLAGS  ?= -std=c99 -O2 -Wall -Wextra
LDFLAGS ?=
LDLIBS  ?= -lm

ifeq ($(OS),Windows_NT)
EXE := .exe
RUN_PREFIX :=
else
EXE :=
RUN_PREFIX := ./
endif

TARGET := voidprotocol$(EXE)
OBJS   := main.o game.o renderer.o player.o enemy.o weapon.o map.o input.o

.PHONY: all run selftest clean

all: $(TARGET)

$(TARGET): $(OBJS)
	$(CC) $(CFLAGS) $(LDFLAGS) -o $@ $(OBJS) $(LDLIBS)

main.o: main.c game.h input.h renderer.h
game.o: game.c game.h renderer.h
renderer.o: renderer.c renderer.h map.h player.h enemy.h weapon.h
player.o: player.c player.h map.h
enemy.o: enemy.c enemy.h map.h player.h
weapon.o: weapon.c weapon.h
map.o: map.c map.h
input.o: input.c input.h

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

run: $(TARGET)
	$(RUN_PREFIX)$(TARGET)

selftest: $(TARGET)
	$(RUN_PREFIX)$(TARGET) --selftest

clean:
	-$(RM) $(OBJS) $(TARGET) voidprotocol voidprotocol.exe
