# Steam Wishlist Organizer

A fast, zero-dependency, keyboard-driven browser extension (Firefox, Chrome, Edge, Brave, and Opera) for triaging and organizing your Steam wishlist using **native Steam wishlist categories**.

Browse your wishlist one game at a time with full screenshots, review scores, prices/discounts, tags, and release dates—then remove games (with an optional confirmation prompt) or assign them to your real Steam categories in a single keypress.

## Features

- **Native Steam Wishlist Categories:** Reads your real Steam wishlist categories, toggles assignments on/off in real time, and lets you create new Steam categories inline.
- **Zero Setup & 100% Local:** Uses your existing logged-in `store.steampowered.com` browser session directly. No passwords, no Steam Web API keys, no external servers, and no tracking.
- **Instant Transitions:** Fetches store metadata in batches via `IStoreBrowseService` and preloads screenshots for the next 6 upcoming games in the background.
- **Focus Mode + Sidebar Queue:** Large single-game showcase with screenshot navigation alongside a synchronized left sidebar displaying your currently filtered games list.
- **List View:** Switch to a fast grid view at any time to browse, search, filter, and bulk-categorize.
- **Safe Removal + Undo:** Confirmation dialog before removing games (can be turned off in the toolbar or modal) plus full `Z` / `Ctrl+Z` undo support.
- **Flexible Filters & Sorting:** Filter by *All Games*, *Uncategorized Only*, or any specific Steam category; sort by Steam rank, review score, discount %, date added, or release date.
- **Bilingual UI (`EN` / `TR`):** English by default, with an instant Turkish (`TR`) language switcher built into the toolbar.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `←` / `→` | Previous / next screenshot |
| `Space` / `Enter` / `↓` | Next game |
| `↑` | Previous game |
| `X` / `Delete` | Remove game from Steam wishlist |
| `1` – `9` | Toggle Steam wishlist category |
| `Z` / `Ctrl+Z` | Undo last action |
| `L` | Switch between Focus Mode and List View |

## Installation

### Firefox (Recommended)
- **Firefox Add-ons (AMO):** *(Store link coming soon)*
- **Manual / Temporary Install:**
  1. Download the repository or `steam-wishlist-organizer-v*-firefox.zip` from **Releases**.
  2. Open `about:debugging#/runtime/this-firefox`.
  3. Click **Load Temporary Add-on...** and select `manifest.json` (or the `.zip` file).
  4. If prompted, click **Grant Steam Permissions** so Firefox allows access to `store.steampowered.com` and `api.steampowered.com`.

### Chrome / Edge / Brave / Opera (Manual Install)
> **Why manual install?** This is a free, open-source project and is not listed on the paid Chrome Web Store. Because Chromium browsers block 1-click extension installs from third-party websites for security, loading the unpacked folder directly in Developer Mode is the safest, 100% transparent way to install it.

1. Download **`steam-wishlist-organizer-v*-chrome.zip`** from the **Releases** page (or click **Code → Download ZIP** on this repository) and extract it to a permanent folder on your computer.
2. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
   - Opera: `opera://extensions`
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted folder (the folder containing `manifest.json`).
5. Make sure you are signed in to `store.steampowered.com`, then click the **Steam Wishlist Organizer** icon in your toolbar (or the **⚡ Quick Organizer** button on your Steam wishlist page).

## Packaging Releases

No Node.js or build tools are required. On Windows, run:

```powershell
.\package.ps1
```

This generates clean, browser-specific archives in `dist/`:
- `dist/steam-wishlist-organizer-v*-firefox.zip` (for Firefox Add-ons / AMO)
- `dist/steam-wishlist-organizer-v*-chrome.zip` (for GitHub Releases / Chrome manual install)

## Privacy & Security

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

- All requests go **strictly** between your browser and official Steam domains (`store.steampowered.com`, `api.steampowered.com`, `steamstatic.com`).
- Your Steam session cookie is read locally only to authenticate your own Steam API requests and is never stored externally or sent anywhere else.
- Preferences (UI language, sort order, confirmation prompt, auto-advance toggle) are stored locally via `storage.local`.

## Project Structure

```text
├── manifest.json       # Manifest V3 configuration
├── background.js       # Opens or focuses the organizer tab
├── content-steam.js    # Injects a quick-launch button on Steam wishlist pages
├── app.html            # Main organizer workspace UI
├── styles.css          # Steam-inspired dark theme (4px Gestalt spacing system)
├── package.ps1         # Builds clean Firefox & Chrome ZIP archives
├── PRIVACY.md          # Privacy policy
├── icons/              # Extension icons (16, 48, 128 px)
└── src/
    ├── app.js          # UI state, Focus Mode + sidebar, List View, shortcuts, undo
    ├── steamApi.js     # Steam session, IWishlistService & IStoreBrowseService client
    ├── preloader.js    # Background screenshot preloader
    └── i18n.js         # English (default) & Turkish translations
```

## Disclaimer

Steam Wishlist Organizer is an unofficial, independent project and is not affiliated with or endorsed by Valve Corporation or Steam.

## License

MIT — see [LICENSE](LICENSE).
