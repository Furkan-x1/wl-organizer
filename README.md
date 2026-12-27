# Steam Wishlist Organizer

A fast, zero-dependency, keyboard-driven browser extension (Chrome, Edge, Brave, Opera, and Firefox) for triaging and organizing your Steam wishlist using **native Steam wishlist categories**.

Browse your wishlist one game at a time with full screenshots, review scores, prices/discounts, tags, and release dates—then remove games or assign them to your real Steam categories in a single keypress.

## Features

- **Native Steam Wishlist Categories:** Reads your real Steam wishlist categories, toggles assignments on/off in real time, and lets you create new Steam categories inline.
- **Zero Setup & 100% Local:** Uses your existing logged-in `store.steampowered.com` browser session directly. No passwords, no Steam Web API keys, no external servers, and no tracking.
- **Instant Transitions:** Fetches store metadata in batches via `IStoreBrowseService` and preloads screenshots for the next 6 upcoming games in the background.
- **Focus Mode + Sidebar Queue:** Large single-game showcase with screenshot navigation alongside a synchronized left sidebar displaying your currently filtered games list.
- **List View:** Switch to a fast grid view at any time to browse, search, filter, and bulk-categorize.
- **Flexible Filters & Sorting:** Filter by *All Games*, *Uncategorized Only*, or any specific Steam category; sort by Steam rank, review score, discount %, date added, or release date.
- **Full Undo Support:** Press `Z` (or `Ctrl+Z`) to re-add an accidentally removed game (including its categories) or revert a category toggle directly on Steam.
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

No build step or package manager is required.

### Chrome / Edge / Brave / Opera
1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select this repository folder.
5. Make sure you are signed into `store.steampowered.com`, then click the extension icon in your toolbar (or click the **⚡ Quick Organizer** button on your Steam wishlist page).

### Firefox
1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select `manifest.json` from this folder.
4. Make sure you are signed into `store.steampowered.com`, then click the extension icon in your toolbar.
5. If prompted, click **Grant Steam Permissions** so Firefox allows the extension to communicate with `store.steampowered.com` and `api.steampowered.com`.

## Privacy & Security

- All requests go **strictly** between your browser and official Steam domains (`store.steampowered.com`, `api.steampowered.com`, `steamstatic.com`).
- Your Steam session cookie is read locally only to authenticate your own Steam API requests and is never stored externally or sent anywhere else.
- Preferences (UI language, sort order, auto-advance toggle) are stored locally in `chrome.storage.local` / `browser.storage.local`.

## Project Structure

```text
├── manifest.json       # Manifest V3 configuration (Chrome / Edge / Firefox)
├── background.js       # Opens or focuses the organizer tab
├── content-steam.js    # Injects a quick-launch button on Steam wishlist pages
├── app.html            # Main organizer workspace UI
├── styles.css          # Steam-inspired dark theme & responsive layout
├── icons/              # Extension icons (16, 48, 128 px)
└── src/
    ├── app.js          # UI state, Focus Mode + sidebar, List View, shortcuts, undo
    ├── steamApi.js     # Steam session, IWishlistService & IStoreBrowseService client
    ├── preloader.js    # Background screenshot preloader
    └── i18n.js         # English (default) & Turkish translations
```

## License

MIT — see [LICENSE](LICENSE).
