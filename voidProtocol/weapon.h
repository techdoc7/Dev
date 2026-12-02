/*
 * weapon.h - ammunition, firing cadence and reload state.
 */
#ifndef WEAPON_H
#define WEAPON_H

#include <stdbool.h>

#define WEAPON_MAG_SIZE 12

typedef struct Weapon {
    int mag;
    int reserve;
    int mag_size;
    int damage;
    float cooldown;
    float fire_interval;
    float shoot_anim;
    float muzzle_flash;
    float reload_timer;
    float reload_duration;
    float recoil;
    bool reloading;
} Weapon;

void weapon_init(Weapon *weapon);
void weapon_reset(Weapon *weapon);
void weapon_update(Weapon *weapon, float dt);

/* Returns true when a round was actually fired. */
bool weapon_fire(Weapon *weapon);
void weapon_start_reload(Weapon *weapon);
void weapon_add_ammo(Weapon *weapon, int amount);

/* 0..1 during a reload, otherwise 0. */
float weapon_reload_progress(const Weapon *weapon);

#endif /* WEAPON_H */
