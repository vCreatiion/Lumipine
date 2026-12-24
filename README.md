<p align="center"><img src="app/icon.png" width="120" alt="Lumipine icon"></p>
<h1 align="center">Lumipine</h1>
<p align="center">Customizable widgets, themes and a game launcher for your Windows desktop.</p>

![Theme gallery](screenshots/home.png)

## Download

1. Open **Releases** on the right side of this page and download `Lumipine-Windows.zip`.
2. Unzip it anywhere.
3. Run `Lumipine.exe`.

Windows may show a "Windows protected your PC" message because the app isn't code-signed. You can read all of the code here or build it yourself.

## What it does

- **Widgets:** clocks, weather, to-do, notes, Spotify, Apple Music, lofi radio, Discord, web, system stats and more.
- **Launcher:** Steam, Epic, GOG, Ubisoft, emulated games and programs in one library.
- **Mod manager:** browse Thunderstore, Nexus Mods, GameBanana and Modrinth. Install, turn off, update or delete mods.
- **Watch:** find shows, movies and anime, track episodes, see which are filler, and play public-domain films.
- **RuneScape:** a RuneLite and Jagex Launcher widget with a plugin menu, plus a wiki lookup with live prices.
- **Make it yours:** themes, wallpapers, icon packs, folder designs, hotkeys, a dock and multi-monitor layouts.

| Mods | RuneLite | RuneScape Wiki |
|---|---|---|
| ![Mods](screenshots/mods.png) | ![RuneLite](screenshots/runelite.png) | ![Wiki](screenshots/wiki.png) |

![Backgrounds](screenshots/backgrounds.png)

Names and pictures of mods and wiki pages in the screenshots are samples.

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm start        # run it
npm run build    # make the Windows app in dist/
```

GitHub also builds it on every push to `main`. To publish a new download, open **Releases**, choose **Draft a new release**, type a new tag such as `v19` and publish. The download is added a few minutes later.

## Where things are

| Path | What it is |
|---|---|
| `app/main.js` | Windows, tray, launching games and saving settings |
| `app/widget.html`, `widget.js`, `launcher.js` | The widgets |
| `app/panel*.js`, `panel.html` | The control panel |
| `app/modman.js`, `mods.js` | Mod manager |
| `app/catalog.js`, `watch.js` | Watch tab |
| `app/rune*.js`, `wiki.js` | RuneLite and RuneScape Wiki widgets |
| `app/themes/` | Backgrounds |

Your own settings are never in this folder. They are saved in `%APPDATA%\DeskWidgets`.

## Credits

See [THIRD-PARTY.md](THIRD-PARTY.md).
