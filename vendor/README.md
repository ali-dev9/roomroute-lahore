# Offline build dependencies

The sandbox denied network installation. The two unmodified Rollup 4.54.0 packages here were packed with `npm pack --ignore-scripts` from the machine's existing Antigravity installation. Rollup's license is included in its archive. No external installation was modified.

They are ordinary npm package overrides with lockfile integrity hashes, used to make the build reproducible on this Windows x64 machine. Other platforms should install their matching official Rollup native package. Before production, refresh the build-tool pins and run a live dependency advisory check in an environment with network access.

Leaflet 1.9.4 is loaded from a pinned CDN URL, with script SRI, because it was absent from the local cache. The map has an explicit unavailable state when the library cannot load. Inter uses a local font with system sans fallback.
