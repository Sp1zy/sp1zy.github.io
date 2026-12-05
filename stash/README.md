# Arkiv: encrypted document & media vault

**Live:** https://sp1zy.github.io/stash/ (on iPhone: open in Safari → Share → Add to Home Screen)

Arkiv is secure storage for important documents, photos and videos: ID cards, passports, contracts, receipts, insurance papers and work photos. It's an installable web app (PWA). Everything is encrypted on the device, and nothing is sent to a server.

## How the encryption works

| Piece | What it does |
| --- | --- |
| **Vault key** | A random AES-256-GCM key (Web Crypto API) encrypts every file, thumbnail and the metadata (names, albums, stars). |
| **PIN** | A 6-digit PIN is stretched with PBKDF2-SHA256 (600 000 rounds) into a key that *wraps* the vault key. Only the wrapped key, the salt and the settings are stored. |
| **Face ID** | Optional. A passkey with the WebAuthn **PRF** extension returns a secret only after a biometric check. That secret (through HKDF) wraps a second copy of the vault key. |
| **Storage** | Encrypted records are stored as Blobs in IndexedDB, so big vaults stay on disk instead of in memory. |
| **Backups** | An `.arkiv` file holds `"STASHBK1"`, the header length, a header JSON (with the PIN-wrapped key) and then each record's IV and ciphertext. A backup restores as-is on a new device, or merges into an existing vault by re-encrypting under that vault's key. |

Wrong PINs are rate-limited (a growing timeout after 5 tries). The app locks when you leave it, and decrypted files exist only as in-memory object URLs while the vault is unlocked.

## Features

- Import scans, photos and videos (thumbnails are made on the device), with a date-grouped library, filters and stars
- Swipe viewer with info panel, save/share a decrypted copy, move to album, delete with undo
- Albums (Identity documents, Contracts, Receipts by default), including a **Confidential** album that asks for the PIN again
- **Review**: full-screen vertical swipe through files (Highlights / Latest, double-tap to star, videos autoplay)
- **Recently deleted**: deleted items stay for 30 days, then are wiped automatically; restore or delete forever
- **Duress PIN**: a second PIN opens a separate vault with its own key and metadata. Both PINs are checked in parallel, so they take the same time, and nothing in the separate vault reveals the real one
- Bulk select, change PIN, storage usage, ask the browser not to clear stored data, erase vault
- Works offline through a service worker

## Files

- `index.html`: markup and styles
- `app.js`: the app (crypto, storage, UI)
- `sw.js`: offline cache for the app shell
- `manifest.webmanifest`: install metadata and icons

## Notes

- The project was first built as "Stash". Internal storage names (`stash.v2`, `stash-vault`) and the `/stash/` URL are kept so existing installs and backups keep working.

## Limits

- A web app can't delete photos from the system gallery, so after an import Arkiv asks you to delete the originals yourself.
- Max 750 MB per file for now.
- There's no PIN recovery. That's the point of the design, so keep backups.
