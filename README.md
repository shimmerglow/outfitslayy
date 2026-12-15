# OutfitSlayy

A phone-first wardrobe, styling playground and outfit diary, built as an installable web app (PWA).

- **Wardrobe**: add pieces from a photo. The background is removed on the phone, with a touch-up brush. Filter by colour, type, material, occasion, season, styling difficulty and care, and sort by wear, favourites or difficulty.
- **Playground**: layer your own pieces on your avatar, a dress form or a figure. Drag, pinch, tuck, reorder, swap, add notes.
- **Diary**: plan looks by day, mark what you wore, and send days to Google Calendar or any calendar app.
- **Private**: everything is stored in the browser's IndexedDB on the device. Nothing is uploaded. Backup export and import move it to another device.

No build step. Serve the folder over HTTPS (GitHub Pages works).

Background removal uses [@imgly/background-removal](https://github.com/imgly/background-removal-js) 1.4.5 (AGPL-3.0) with its small ISNet model, bundled in `vendor/bgr`. Because of that library, this project is licensed under AGPL-3.0 (see LICENSE.md).
