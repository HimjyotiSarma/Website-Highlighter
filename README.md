# Website Highlight Saver (Chrome Extension – MV3)

## Features

- Select text on any page → small tooltip asks to **Save highlight?**
- On save: highlight is applied inline and stored in `chrome.storage.local`.
- Restores highlights automatically when you revisit the page.
- Duplicate protection (by URL + serialized range).
- Popup shows a scrollable list of all highlights with **Open Page** and **Delete**.
- **Optional**: provide OpenAI API key for a quick AI summary. If no key, a local summary (joined text) is shown.

## Installation (Dev)

1. Save this folder.
2. Open Chrome → `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this folder.
3. Pin the extension. On any webpage, select text → click **Save**.

## Notes

- No server required; everything is stored locally.
- Range serialization uses XPath + offsets and falls back to CSS selector + text search.
- For production-grade resilience, consider content hashing (DOM text context) and migration logic if DOM changes.
