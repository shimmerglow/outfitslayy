# Lens (camera web app)

An installable camera in `/camera/`, separate from OutfitSlayy (its own manifest, scope, service worker and storage).

**Modes**
- **Photo / Video**: aspect 4:3, 16:9, 1:1, 3:2 or full frame. Resolution, frame rate, bitrate, codec (H.264 or HEVC where supported), JPEG/PNG/WebP and quality are in Settings. Zoom uses the camera's own zoom where the browser allows it, otherwise a digital crop. On iPhone, 0.5× switches to the Ultra Wide lens.
- **Both ways**: one shot gives a landscape and a portrait version, cropped from the same frame. Video records two clips at once.
- **Front + Back**: picture-in-picture or split. If the browser runs both cameras at once, photo and video work live. If not (likely on iPhone), photos are taken back then front about a second apart and combined. Video is off in that case.

**Saving**: captures stay in the app (IndexedDB) until you open the gallery and tap Save / Share, then "Save Image" or "Save Video".

**Install**: open `https://<your-pages-domain>/camera/` in Safari, Share, Add to Home Screen. Needs HTTPS.

**Limits on iPhone**: a web page gets the camera's video feed, not Apple's photo pipeline. No 48 MP, ProRAW, Night mode, Deep Fusion, Portrait blur, Cinematic, ProRes, Dolby Vision or location data. Photo resolution is capped at what Safari gives the video feed.

## Open questions for you
- What should a "Both ways" pair be for: Stories plus feed (9:16 + 4:5), or YouTube plus Shorts (16:9 + 9:16)? The defaults are a guess.
- In Front + Back, should your face be the small window, or would a side-by-side "reaction" layout suit what you shoot?
- Lens is a working name. What would you call it on your home screen?
