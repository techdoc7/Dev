/*
 * weapon.c - weapon timing and ammunition handling.
 */
#include "weapon.h"

#include <string.h>

void weapon_init(Weapon *weapon)
{
    memset(weapon, 0, sizeof(*weapon));
    weapon->mag_size = WEAPON_MAG_SIZE;
    weapon->mag = WEAPON_MAG_SIZE;
    weapon->reserve = 48;
    weapon->damage = 24;
    weapon->fire_interval = 0.17f;
    weapon->reload_duration = 1.25f;
}

void weapon_reset(Weapon *weapon)
{
    weapon_init(weapon);
}

void weapon_update(Weapon *weapon, float dt)
{
    if (weapon->cooldown > 0.0f) {
        weapon->cooldown -= dt;
        if (weapon->cooldown < 0.0f) {
            weapon->cooldown = 0.0f;
        }
    }
    if (weapon->shoot_anim > 0.0f) {
        weapon->shoot_anim -= dt;
        if (weapon->shoot_anim < 0.0f) {
            weapon->shoot_anim = 0.0f;
        }
    }
    if (weapon->muzzle_flash > 0.0f) {
        weapon->muzzle_flash -= dt;
        if (weapon->muzzle_flash < 0.0f) {
            weapon->muzzle_flash = 0.0f;
        }
    }
    if (weapon->recoil > 0.0f) {
        weapon->recoil -= dt * 5.5f;
        if (weapon->recoil < 0.0f) {
            weapon->recoil = 0.0f;
        }
    }

    if (weapon->reloading) {
        weapon->reload_timer -= dt;
        if (weapon->reload_timer <= 0.0f) {
            int needed = weapon->mag_size - weapon->mag;
            int loaded = needed < weapon->reserve ? needed : weapon->reserve;
            weapon->mag += loaded;
            weapon->reserve -= loaded;
            weapon->reloading = false;
            weapon->reload_timer = 0.0f;
        }
    }
}

bool weapon_fire(Weapon *weapon)
{
    if (weapon->reloading || weapon->cooldown > 0.0f) {
        return false;
    }
    if (weapon->mag <= 0) {
        if (weapon->reserve > 0) {
            weapon_start_reload(weapon);
        }
        return false;
    }

    weapon->mag--;
    weapon->cooldown = weapon->fire_interval;
    weapon->shoot_anim = 0.09f;
    weapon->muzzle_flash = 0.065f;
    weapon->recoil = 1.0f;
    return true;
}

void weapon_start_reload(Weapon *weapon)
{
    if (weapon->reloading || weapon->mag >= weapon->mag_size ||
        weapon->reserve <= 0) {
        return;
    }
    weapon->reloading = true;
    weapon->reload_timer = weapon->reload_duration;
    weapon->cooldown = 0.0f;
}

void weapon_add_ammo(Weapon *weapon, int amount)
{
    if (amount <= 0) {
        return;
    }
    weapon->reserve += amount;
    if (weapon->reserve > 999) {
        weapon->reserve = 999;
    }
}

float weapon_reload_progress(const Weapon *weapon)
{
    if (!weapon->reloading || weapon->reload_duration <= 0.0f) {
        return 0.0f;
    }
    return 1.0f - (weapon->reload_timer / weapon->reload_duration);
}
