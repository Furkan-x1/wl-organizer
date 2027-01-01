# Privacy Policy — Steam Wishlist Organizer

**Last updated:** January 2027

Steam Wishlist Organizer is an open-source, 100% client-side browser extension. Your privacy is respected by design: **no personal data is collected, logged, shared, or transmitted to any third-party server.**

## Data Access & Usage

1. **Steam Session Cookies (`cookies` permission):**
   - The extension reads only the `steamLoginSecure` and `sessionid` cookies for `https://store.steampowered.com/` strictly inside your local browser.
   - These values are used solely to authenticate direct API requests from your browser to official Steam endpoints (`https://api.steampowered.com/` and `https://store.steampowered.com/`) so you can view your wishlist, assign native Steam wishlist categories, and remove games.
   - Your cookies and tokens are never stored persistently by the extension and are never sent anywhere other than official Steam domains.

2. **Local Preferences (`storage` permission):**
   - Your UI preferences (selected language, sort order, remove confirmation toggle, and auto-advance toggle) are saved locally in your browser via `storage.local`.

3. **Network Requests (`host_permissions`):**
   - All network traffic goes exclusively to official Valve/Steam domains (`store.steampowered.com`, `api.steampowered.com`, and `*.steamstatic.com` for game images/screenshots).
   - There are no analytics, crash reporters, ads, telemetry, or external backend servers.

## Disclaimer

Steam Wishlist Organizer is an independent, unofficial project and is not affiliated with, endorsed by, or sponsored by Valve Corporation or Steam.

## Contact

If you have any questions or privacy concerns, please open an issue in this repository.
