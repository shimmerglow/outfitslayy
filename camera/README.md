# Lens (camera web app)

An installable camera in `/camera/`, separate from OutfitSlayy (its own manifest, scope, service worker and storage).

**Modes**
- **Photo / Video**: aspect 4:3, 16:9, 1:1, 3:2 or full frame. Resolution, frame rate, bitrate, codec (H.264 or HEVC where supported), JPEG/PNG/WebP and quality are in Settings. Zoom uses the camera's own zoom where the browser allows it, otherwise a digital crop. On iPhone, 0.5× switches to the Ultra Wide lens.
- **Both ways**: one shot gives a landscape and a portrait version, cropped from the same frame. Video records two clips at once.
- **Front + Back**: picture-in-picture or split. If the browser runs both cameras at once, photo and video work live. If not (likely on iPhone), photos are taken back then front about a second apart and combined. Video is off in that case.

**Saving**: captures stay in the app (IndexedDB) until you open the gallery and tap Save / Share, then "Save Image" or "Save Video".

**Install**: open `https://<your-pages-domain>/camera/` in Safari, Share, Add to Home Screen. Needs HTTPS.

**Getting past the web camera's limits**
- **HQ button**: the shutter opens the iPhone's own camera, so the shot gets Apple's processing. Lens keeps the original file untouched, and in Both ways or Front + Back it crops or combines that original. HQ is photo-only for Both ways and Front + Back.
- **Import** (in the gallery): bring in photos shot in the Camera app, including 48 MP ones, to crop both ways or combine (pick the back photo, then the front one).
- **Night (☾)**: stacks 8 or 16 live frames, lines them up against hand shake, averages out noise, and lifts dark scenes. Moving things fall back to a single frame to avoid ghosting.
- iOS won't let a web page make an image larger than about 16.7 million pixels, so crops and combined photos from 48 MP originals come out at up to about 16 MP. The original is kept at full size.
- Still out of reach for any web app: ProRAW, ProRes, Dolby Vision, Cinematic video, and controlling Apple's camera settings from Lens.

## Open questions for you
- What should a "Both ways" pair be for: Stories plus feed (9:16 + 4:5), or YouTube plus Shorts (16:9 + 9:16)? The defaults are a guess.
- In Front + Back, should your face be the small window, or would a side-by-side "reaction" layout suit what you shoot?
- Lens is a working name. What would you call it on your home screen?
