# Space Invaders '26

A modern remake of the arcade classic, written in plain HTML, CSS and JavaScript. No frameworks, no build step, no dependencies.

**[▶ Play it online](https://guilliharold.github.io/space-invaders/)**, or download the repository and open `index.html`.

<!-- Add a screenshot or GIF here, e.g. ![Gameplay](docs/screenshot.png) -->

## Features

- **Classic invader gameplay** with marching alien waves, destructible bunkers and a UFO bonus ship
- **Boss waves** every fifth wave
- **Power-ups** dropped by destroyed enemies: Spread, Rapid, Shield, Slow-Mo and Bomb
- **Between-wave upgrades**: choose one of three random perks after each wave (Extra Life, Piercing Shots, Thrusters, Quick Trigger, Magnet, Power Stretch, Auto Shield, Steady Aim)
- **Three difficulty levels** (Easy, Normal, Hard), each with its own saved high score
- **Three colour themes**: Classic, Synthwave and Amber CRT
- **Optional CRT effect** with scanlines and vignette
- **Synthesised sound effects and music** using the Web Audio API, with separate on/off toggles
- **Keyboard-driven menus** with an attract-mode demo behind the main menu
- Settings and high scores are saved in your browser

## Getting started

There are two ways to play. Neither needs an install, a build step or a server.

### Option 1: Play online

Open the GitHub Pages link in any modern browser:

**https://guilliharold.github.io/space-invaders/**

### Option 2: Download and play locally

1. Download or clone this repository.
2. Open `index.html` in a modern browser.

If you prefer to serve it locally, any static server works, for example `python3 -m http.server`.

## Controls

| Action | Keys |
| --- | --- |
| Move | `←` `→` or `A` `D` |
| Shoot | `Space` |
| Pause | `P` or `Esc` |
| Menus | `↑` `↓` `←` `→` and `Enter` |

The game also pauses automatically when the window loses focus.

## Power-ups

| Pickup | Effect |
| --- | --- |
| **S** Spread | Three-way shot (timed) |
| **R** Rapid | Faster fire (timed) |
| **O** Shield | Absorbs one hit |
| **T** Slow-Mo | Slows the enemy (timed) |
| **B** Bomb | Clears enemy bullets and destroys up to 12 aliens; damages bosses |

Power-ups fall from destroyed enemies, so move into them to collect them.

## Project structure

```
index.html
css/
  style.css     Layout, themes, menu overlays and CRT effect
js/
  config.js     DOM references, themes, difficulties, saved settings, power-ups and perks
  audio.js      Sound effects and music
  menu.js       Menu screens and the upgrade screen
  game.js       Sprites, bunkers, game state, input, gameplay, rendering and main loop
```

The scripts share global variables and are loaded in the order above, so `config.js` must stay first and `game.js` last.

## Customising

- **Difficulty and balance:** edit `DIFFS` in `js/config.js`, plus the wave scaling in `startWave()` and the update loop in `js/game.js`.
- **Perks and power-ups:** edit `PERKS` and `POWERS` in `js/config.js`.
- **Themes:** add an entry to `THEMES` in `js/config.js`.

## Browser support

Any recent version of Chrome, Edge, Firefox or Safari. The styling uses `color-mix()`, so older browsers may show some colours differently.

## Disclaimer

Space Invaders is the intellectual property of Taito Corporation. This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by or sponsored by Taito, and no ownership of the Space Invaders name, characters or original game is claimed.

## License

The code in this repository is released under the [MIT License](LICENSE). The license covers only the original code in this project, not the Space Invaders name or any other third-party rights.
