# Static files of the LSA demo page

`index.html`: the demo page served at `/` by `lews.lsa.service` (class map overlay, district outlines, click -> `/point`).

`leaflet.js`, `leaflet.css`, `leaflet_LICENSE.txt`: Leaflet 1.9.3 (BSD 2-Clause), byte-equal copies of
`frontend/lews_ui/static/` (the backend never reads the frontend folder). SRI: `leaflet.js`
sha256-WBkoXOwTeyKclOHuWtc+i2uENFpDZ9YPdf5Hf+D7ewM=, `leaflet.css` sha256-kLaT2GOSpHechhsozzB+flnD+zUyjE2LlfWPgU04xyI=.
No CDN, no tile service.
