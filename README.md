# ubetterpay

Static site. Serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1`.
Open http://127.0.0.1:8000/ for a clean session or use /#film in a fresh browser profile for sample data. Other local fixtures include /#many and /#demo.

- Edit index.html, assets/invoice.css and assets/invoice.js.
- Deploy index.html, assets/, pdf-assets/ (including licenses), favicon.png, og-image.png, sitemap.xml and robots.txt together. Serve JavaScript, JSON and TTF with correct MIME types. Enable HTTP compression and revalidation for unversioned assets.
- The editor loads BDO first, then preloads pdf-lib and fontkit when idle. Exports request additional font subsets only for characters missing from BDO. File URL previews fall back to pdf-assets/noto.js because fetch cannot reliably read local TTF files.
- Font subsets are checked in. To rebuild after replacing noto.js, install fonttools==4.69.1 and run `python3 tools/split_fonts.py`. No build step is needed for normal edits.
- Browser storage is origin-specific. Changing host, port or browser profile creates a separate library.

## Regression checks

Run `node tests/invoice.cjs` with Playwright available in the Node environment and Chrome installed, against the local server above. A different localhost URL may be supplied as the first argument. Tests use a fresh context. Before publishing, also inspect exported PDFs and check mobile Safari on a device.
