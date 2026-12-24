# Tiny Car Collection

A phone-first catalogue for carded 1:64 cars. Photograph new purchases, and each car is read, matched to its exact release on the [Hot Wheels Wiki](https://hotwheels.fandom.com) and added to the collection.

Live: https://tinycarcollection.malgordon.com

## How it works
- `public/`: the phone app (no framework). Cars, Scan and 3D.
- `src/worker.js`: Cloudflare Worker. Serves the app, checks the passcode, stores the collection in D1.
- `src/claude.js`: sends photos to Claude to read every card, then takes a second look against wiki pictures when a number was sold in several colours.
- `src/match.js`: matches what was read to `data/catalogue.json` (every mainline release on the wiki, 2015 to 2027).
- `data/collection.json`: the starting collection. The Worker loads it into the empty database on first use, once.
- `viewer/`: the 3D models. `castings.js` has each body shape, `looks.js` each car's paint, `specials.js` the ones that aren't cars, `silverado.js` the first hand-built one, and `kit.js` the builder. Run `npm run build` after changing any of them.
- `public/cars/`: my own photo of each car in the starting collection, cropped to that car, named by its id.
- `tools/export.py`: makes the spreadsheet, CSV and SQLite copies.

## Set up (once)
1. Cloudflare dashboard > Workers & Pages > Create > import this repository, with the project name `tinycarcollection`. Every push to `main` then deploys (`npx wrangler deploy`).
2. On the Worker: Settings > Variables and secrets, add two secrets:
   - `ANTHROPIC_API_KEY`: a Claude API key
   - `APP_PASSCODE`: a passcode of your choice, for scanning and editing (anyone can view the collection)
3. Open the site on your phone, tap Scan a car and enter the passcode, then Share > Add to Home Screen.

The database (`tinycarcollection`, D1) already exists and is named in `wrangler.toml`. The model is `MODEL` in the same file.

## Develop
`npm install`, put the two secrets in `.dev.vars`, then `npm run dev`. `npm test` checks matching.

## Credits
Release details and pictures come from Hot Wheels Wiki contributors. Wiki pictures are loaded from the wiki, not copied here. This is a personal project, not connected with Mattel.

## Look

The "Number Plate" design: each car leads with its card number on a blue plate. Tokens are at the top of `public/style.css`. Type is Saira and Saira Condensed (SIL Open Font License), served from `public/fonts`.

`python3 tools/images.py` redraws the share images (`og-image.png` 1200×630, `og-square.png` 1200×1200) using the 3D model.

## Dates, totals and removing cars

- `bought` is the day the photo was taken. `bought_by = 1` means the car was only seen on a display photo, so it was owned by then. New scans read the date from the photo.
- `public/groups.js` sorts cars into categories and makes for the Totals screen. Add new series there.
- Removing a car lowers `qty` and raises `gone`, so it can be put back. "Delete for good" is only offered on removed cars.

## Gift check and 3D links

- `/gift` is for friends and family, with no passcode. They photograph a car and get Yes, No or Not sure. A new colour of a car I have counts as No. Logic is in `src/check.js`. Photos are not stored. Limits: 10 checks a minute per person, and `CHECKS_PER_DAY` in total (`wrangler.toml`).
- `/<make>`, `/<make>/<model>` and `/<make>/<model>/<name-and-colour>` are shareable pages, such as `/porsche/911/porsche-911-gt3-rs-turquoise`. `public/paths.js` works the addresses out, `src/preview.js` fills in the link preview, and `public/share.js` makes the share buttons.
- `/3d/<car>` is a shareable page for one 3D model, such as `/3d/83-chevy-silverado`. Addresses are listed in `public/slug.js`, and link preview pictures are in `public/models/`.
- Cars scanned in later don't have a 3D model until one is added in `viewer/`.
