# Vision board

A browser editor for one vision board. The site opens straight on it. No build step and no dependencies.

    npm run dev      # http://localhost:3200

- `public/templates.js` the starting board and board sizes
- `public/art.js` stickers and sample pictures
- `public/render.js` board data to DOM, and the PNG export
- `public/app.js` editing, storage, options panel
- `public/board.css` look of everything on the board (also embedded in the export)

The board is saved in the browser's IndexedDB. Fonts come from Google Fonts, so the first visit needs internet. After that `public/sw.js` keeps a copy of the site and the fonts you have used, and the board opens and exports offline.
