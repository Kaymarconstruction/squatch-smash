# Squatch Smash v1 — Chipee Originals

Rampage-style neon tower-smasher starring **Squatch**. Vanilla ES modules + Canvas2D + WebAudio, no build step.
Uses all 14 approved Squatch Smash v1 art PNGs (Game Art Director, 18 Dec 2026) from `art/`.

## Run locally

```bash
cd web && python3 -m http.server 8817
# open http://localhost:8817/
```

## Controls

| Action | Keyboard | Touch / bezel |
|---|---|---|
| Move, climb, jump | Arrows or WASD (Up at a tower = grab & climb, Up on ground = jump) | D-pad, drag on screen |
| Smash (wind-up then hit) | Space, Z, J | A / SMASH button, tap screen |
| Roar shockwave (6 s cooldown) | X, K, Shift | B / ROAR button |
| Start | Enter / Space | START, tap |
| Pause | P | START |
| How to play / art gallery (title) | H / A | SELECT |
| Screen 480x320 / round 466x466 | V | SCREEN button |
| Bezel | – | BEZEL button |
| Mute / music | M / B | SOUND / MUSIC buttons |
| Exit to title | Esc | EXIT |

## Gameplay

- Climb skyscraper faces, smash windows and walls through intact -> cracked -> smashed states (smash_fx bursts, debris, screen shake).
- Combos raise the multiplier (x2 at 6, x3 at 12). A tower collapses when its structural integrity hits 0%; clear every tower to advance.
- Roar clears nearby drones, fixer bots, falling hazards and bolts.
- Drone cops shoot zap bolts, fixer bots repair damaged tiles, falling hazards (cactus pot, AC unit, plasma barrel, I-beam) drop with a warning marker.
- Pickups: Mega Rage Fist (rage mode: 2x damage, bigger smash), Neon Pizza (heal), Slime Shield, 1UP Beanie.
- 5-level campaign: Downtown, Midtown Neon, Harbour Heights, Financial Spires, Megacorp Boss Tower (armoured, taller, security alert at 50%).
- High score saved in localStorage (`squatch_smash_hiscore`).

## Deploy

Render Static Site, no build command, publish path `.`.
