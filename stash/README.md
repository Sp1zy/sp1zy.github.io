# Stash: encrypted photo & video vault

**Live:** https://sp1zy.github.io/stash/ (on iPhone: open in Safari → Share → Add to Home Screen)

Stash is a private vault for photos and videos, kept out of your phone's gallery. It's an installable web app (PWA). Everything is encrypted on the device, and nothing is sent to a server.

## How the encryption works

| Piece | What it does |
| --- | --- |
| **Vault key** | A random AES-256-GCM key (Web Crypto API) encrypts every file, thumbnail and the metadata (names, albums, favorites). |
| **PIN** | A 6-digit PIN is stretched with PBKDF2-SHA256 (600 000 rounds) into a key that *wraps* the vault key. Only the wrapped key, the salt and the settings are stored. |
| **Face ID** | Optional. A passkey with the WebAuthn **PRF** extension returns a secret only after a biometric check. That secret (through HKDF) wraps a second copy of the vault key. |
| **Storage** | Encrypted records are stored as Blobs in IndexedDB, so big vaults stay on disk instead of in memory. |
| **Backups** | A `.stash` file holds `"STASHBK1"`, the header length, a header JSON (with the PIN-wrapped key) and then each record's IV and ciphertext. A backup restores as-is on a new device, or merges into an existing vault by re-encrypting under that vault's key. |

Wrong PINs are rate-limited (a growing timeout after 5 tries). The app locks when you leave it, and decrypted files exist only as in-memory object URLs while the vault is unlocked.

## Features

- Import photos and videos (thumbnails are made on the device), with date-grouped library, filters and favorites
- Swipe viewer with info panel, save/share a decrypted copy, move to album, delete with undo
- Albums, including a **Private** album that asks for the PIN again
- **Feed**: a TikTok-style vertical swipe through photos and videos (For you / Latest, double-tap to like, autoplay)
- **Recently deleted**: deleted items stay for 30 days, then are wiped automatically; restore or delete forever
- **Decoy PIN**: a second PIN opens a separate vault with its own key and metadata. Both PINs are checked in parallel, so they take the same time and nothing in the decoy vault reveals the real one
- Bulk select, change PIN, storage usage, ask the browser not to clear stored data, erase vault
- Works offline through a service worker

## Files

- `index.html`: markup and styles
- `app.js`: the app (crypto, storage, UI)
- `sw.js`: offline cache for the app shell
- `manifest.webmanifest`: install metadata and icons

## Limits

- A web app can't delete photos from the system gallery, so after an import Stash asks you to delete the originals yourself.
- Max 750 MB per file for now.
- There's no PIN recovery. That's the point of the design, so keep backups.
