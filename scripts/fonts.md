# The brand font catalogue

`src/fontmap.js` (what the server may fetch) and `public/fonts.json` (what the picker lists) are generated from the
open-source `google-font-metadata` package: every Google Fonts family that has Latin letters, at its regular weight.
To refresh them, install that package and rebuild both files from its `data/google-fonts-v2.json`:
id -> the Latin woff2 path under `https://fonts.gstatic.com/s/`, and `[id, family, category]` for the list.
All faces in the catalogue are open source (mostly the SIL Open Font Licence).
