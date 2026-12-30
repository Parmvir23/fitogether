# Fitogether exercise library

[Initial inventory](catalog-migration.md) · [Canonical records and exclusions](catalog-migration.json) · [Clip and dependency inventory](home-inventory.json)

## What ships

All Exercises and 3D Exercises filter one list. There are 221 illustrated exercises and 269 interactive movements, with 101 shared. The 389 distinct upstream movements are joined by 14 existing Fitogether variations for a total of 403. The variations preserve supported and accessible options including chair work and easy walking. Their 28 static images are local poses derived from the TalktoFit rig. They do not represent additional playable clips.

The 221 illustrated records use 415 WebPs including holds and intermediate positions. The 168 remaining playable movements use 336 offline WebP renders. Each card loads a single image. The shared guide shows the complete sequence. The player and model assets load only when requested. Closing the guide releases the renderer and cancels obsolete requests.

The two static asset directories require approximately 121.36 MB, including about 106.41 MB for the clips and shared assets, 11.11 MB for CC0 frames and 3.52 MB for rendered thumbnails. Everything is served from the app's base path. A deployment using a subpath should set VITE_BASE_PATH before building.

## Sources and rights

- [Open Exercise Illustrations](https://github.com/hitmanrepo/open-exercise-illustrations/tree/2786aefa4b36a08faeca8114e0d1eb0af3ef6732) provides CC0 metadata and unmodified WebPs. Keep public/exercises/movement-sequences/LICENSE and README.md. The source warns that illustrations are AI-generated and can show grip or equipment errors.
- [TalktoFit](https://github.com/cihataykas/talktofit-3d-exercises/tree/61230a8e997d0199d31db7978fc77ba22f13c1dd) supplies the MIT player, rigs, clips and props. Keep LICENSE, PROVENANCE.md, three-LICENSE.txt and equipment/gym3d-LICENSE.txt under public/demos/<revision> with the models and derived images. The adapted player lives in src/third-party/talktofit.

The catalog uses no other external exercise provider. Educational references in Fitogether coaching notes are links only. There is no personal build or separate private image cache.

## Rebuild

Use Node 22 or 24, npm ci and Playwright with Edge. Run from the repository root. Extract the pinned Open Exercise Illustrations archive first. Supply its root containing exercises.json, LICENSE and images. No external service is required when both source trees and the TalktoFit tree listing are available locally.

    node scripts/import-demos.mjs --dry-run
    node scripts/import-demos.mjs
    node scripts/import-catalog.mjs --source <illustrations-root>
    node scripts/import-catalog.mjs --source <illustrations-root> --apply
    node scripts/render-guide-previews.mjs
    npm run lint
    npm run typecheck
    npm test
    npm run build

The first two commands are only needed for a clip refresh. Both accept --source <talktofit-root> and --tree <recursive-git-tree.json> for offline use. Their network default uses the pinned repository. The dry run checks inventories and assets. Add --report to refresh the report alone. The apply step updates scripts/clip-index.json, docs/home-inventory.json and the selected versioned assets. It deduplicates dependencies, checks Git blob IDs and verifies animation layout and rig hashes.

The catalog importer checks CC0 files against scripts/illustrations-lock.json, containing Git blob IDs from the pinned recursive tree. Without --apply it writes only the inventory report. Applying also updates the app catalog, player metadata and selected WebPs. The render script skips complete pairs. Use --force when changing cameras or frames and inspect output before publishing. Set BROWSER_CHANNEL for a different installed Chromium channel. The 14 adapted Fitogether pairs are maintained separately under public/exercises/guide-stills. Narrowing a future selection requires checking for stale files against the manifests before publishing.

## Curation and matching

scripts/home-equipment.json classifies TalktoFit setups after reviewing prop dependencies. Plus signs join simultaneous requirements, ! excludes a group and ? reserves it for review. Of 682 rows, 383 are excluded and 30 await review. scripts/catalog-rules.json supplies the CC0 equipment allowlist, setup corrections, local aliases and explicit pairs. Bodyweight, bands including mini bands and secure anchors, dumbbells, kettlebells, simple chairs, benches, mats, walls and platforms are supported. Adjustable benches remain excluded. Inspect support, grip, load, side and stance before joining a pair. For example, a mini band above the knees is distinct from a band held underfoot.

src/catalog.json is the one canonical exercise list. Each row retains explicit source provider, upstream ID, pinned revision, license and license-file path for its illustration or animation. Fitogether-authored guidance is identified separately. trackingType is copied only from reviewed Fitogether prescriptions; imported records without a supported prescription keep it null. src/demoCatalog.json contains playback mechanics keyed by the animation ID; it is not a second exercise list. Stable local IDs take priority, followed by oei- and ttf- IDs. src/catalog.ts exposes one lookup and the eligible planner subset. CC0 fields have priority for illustrated records. For standalone clips the maximum muscle share supplies the primary display label, including ties. Other shares are secondary. Category comes from the clip family when CC0 data is absent. Body region and other unsupported fields remain unknown and are reported as missing in docs/catalog-migration.json. The 101 records with written guidance use existing Fitogether cues or previously curated steps. Other entries explicitly say when instructions are unavailable.

scripts/curation.json retains 84 Fitogether guides. Sixty currently meet the planner's minimum workout metadata checks: a reviewed guide, difficulty, movement pattern and tracking type. Sixteen locally marked candidates remain browse-only because the available source and curation do not record difficulty; other guides were not selected for workout generation. Missing values remain unknown. The planner applies readiness, limitations, preferences and progression rules independently of source labels. A successful animation load does not establish coaching or clinical suitability. Review older-adult support, range and balance requirements before promoting any exercise.

The catalog is file-backed. No Supabase schema or stored data change is required. Historical logs remain intact. Drafts with obsolete IDs or changed preference signatures can be rejected by the existing draft validator. Equipment removed from new recommendations includes cable stations, pull-up bars, jump rope, bikes and rowers. Home training uses the existing compatible alternatives.

## Verification scope

Browser checks cover desktop and emulated touch layouts, filtering, pagination, written cues, missing instructions, model switching, playback and reduced motion. All displayed frames were decoded and both models loaded for every playable ID. These checks are technical. Physical devices, live Supabase data and a professional form review were outside this verification.
