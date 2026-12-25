# God's Tear

Mobile tower defence at a picnic: ants attack a loaf of bread and your toy soldiers defend it.
The repository holds both versions of the game, each in its own folder.

**▶ Play version 2 in your browser: <https://eren-ozcan.github.io/gods-tear/>** (no install, no account,
progress saved in the browser; the game is in Turkish)

<p align="center">
  <img src="docs/readme/menu.jpg" alt="Title screen with three difficulty levels" width="240"/>
  <img src="docs/readme/gameplay.gif" alt="Ants attack the bread on a picnic cloth while toy soldiers shoot at them" width="240"/>
  <img src="docs/readme/wave-12.jpg" alt="Wave 12 of 25: the Tear power slows a group of ants" width="240"/>
</p>

## What you do

- **Place soldiers** on the picnic cloth: rifleman, flamethrower, sniper and mortar, each with three levels.
- **Protect the loaf.** An ant that bites carries a crumb to its nest; stop it on the way and the crumb returns.
- **Use divine powers:** the Tear damages and slows a group, Lightning chains between the strongest ants, the Shield
  makes the bread untouchable for a few seconds.
- **Survive 25 waves** with three boss fights, then go on in endless mode.

Everything on screen is drawn in code and every sound is synthesised; there are no image or audio files besides the app
icons.

**Status:** version 2 is playable from start to finish. It is not in any store.

## Versions

| Folder | What it is |
|---|---|
| [`v1/`](v1) | First prototype, "Ekmek Kalesi": a single HTML file, open it in a browser |
| [`v2/`](v2) | Rewrite, "God's Tear: Ekmek Savaşı": 25 waves, divine powers, PWA, ready for Capacitor |

The games are in Turkish. How to play, run and build version 2 is in [`v2/README.md`](v2/README.md).

The demo is `v2/www` as it is, published by [`.github/workflows/demo.yml`](.github/workflows/demo.yml). To run it locally:

```sh
cd v2
npm start        # http://localhost:8080
npm run sim      # a bot plays the real rules and prints the balance per difficulty
```

## Türkçe

Piknikte geçen bir mobil kule savunma oyunu: karıncalar ekmeğe saldırır, oyuncak askerler korur.
`v1/` tek dosyalık ilk prototip, `v2/` baştan yazılmış sürümdür.
Tarayıcıda oyna: <https://eren-ozcan.github.io/gods-tear/>
