# Pharmacy RouteFlow

Pharmacy RouteFlow is a lightweight delivery dispatch prototype for independent pharmacies that need to:

- assign prescription deliveries to drivers,
- optimize the order of each driver's stops,
- estimate delivery times,
- track stop completion in one dashboard.

## What is included

- Single-page web app with no build step required
- Label text intake for scanner or pasted label output
- Driver workload dashboard
- Delivery manifest with status tracking
- Driver-by-driver assignment based on urgency, route order, and available shift time
- Route optimization using nearest-neighbor plus 2-opt improvement
- SVG route map for demo and planning use
- Local browser storage so the demo persists between refreshes

## How to run

Open `index.html` in a browser.

Because this prototype is fully client-side, there is no server setup required.

## Publish on GitHub Pages

This app is ready for GitHub Pages because it is a static site.

1. Create a new GitHub repository.
2. Push the files in this folder to the repository's default branch.
3. In GitHub, open `Settings` -> `Pages`.
4. Under `Build and deployment`, choose `Deploy from a branch`.
5. Select the default branch and the `/(root)` folder.
6. Save the settings and wait for GitHub Pages to publish.

Your site URL will look like:

`https://<your-github-username>.github.io/<repository-name>/`

## Important prototype note

This version uses a deterministic pseudo-geocoding approach based on the address text so the demo works offline and without API keys.

The current label reader expects text from a barcode scanner, copied print stream, or OCR result pasted into the form. It does not yet perform image OCR directly inside the browser.

For production use, replace the pseudo-geocoding and straight-line distance logic in `app.js` with:

1. a real geocoding provider such as Google Maps, HERE, Mapbox, or OpenStreetMap/Nominatim,
2. a road-routing engine such as Google Directions, Mapbox Optimization, HERE Tour Planning, or OpenRouteService,
3. live driver GPS updates from a mobile app or driver check-in flow,
4. OCR or barcode ingestion from the printed pharmacy label and dispensing workflow.

## Good next steps for a production version

- import prescriptions from the dispensing system or label print queue
- scan labels and assign deliveries automatically
- use real pharmacy operating hours and promised delivery windows
- add proof-of-delivery photos and signatures
- push turn-by-turn navigation to a driver mobile app
- send patients live ETA text messages
- support multiple pharmacy locations
