# Doorlist Relay

An offline-first check-in reconciliation desk for two entrances at a community event. Each observation stays in its original gate ledger. The coordinator counts distinct anonymous pass IDs and can inspect the evidence for a proposed cross-desk ordering.

[Try the demo](https://lyjlcbhtq.github.io/doorlist-relay/) · [Download East sample](samples/east.json) · [Download West sample](samples/west.json)

![Two paper desk tickets and the eight-scan reconciliation summary](doorlist-cover.png)

## Walk through the sample

1. Open the demo. The East desk has four passes.
2. Select **Merge West ledger**. The page now shows eight observations across six pass IDs, two repeat scans and one unresolved order.
3. Inspect **DL-1081**. East's window is 19:01:00–19:01:10 UTC. West's is 19:00:52–19:01:06 UTC. They overlap, so both observations survive with no first gate assigned.
4. Select **DL-1042**. East's window ends before West's starts. East is the earliest supported observation. Re-import the West ledger to see zero additional rows.
5. Export a pack, change a pass ID or timestamp in a text editor, then import it. The hash mismatch rejects the pack and preserves the current ledger.

For an independent two-device run, load the [East station](https://lyjlcbhtq.github.io/doorlist-relay/?desk=EAST#desk) and [West station](https://lyjlcbhtq.github.io/doorlist-relay/?desk=WEST#desk) while online. Once each displays **Offline ready**, disconnect and record a sample scan at each. Export both JSON files and import them at the [empty merger](https://lyjlcbhtq.github.io/doorlist-relay/?desk=MERGE#desk). The desk mode and merger use separate local storage keys even on one device.

## What the result means

- The unique count measures distinct training passes presented. Repeat observations cannot prove how many people physically entered.
- Each observation has a timestamp and an operator-selected uncertainty in seconds. Within one station the append sequence determines observation order. Across stations a first observation must lie strictly before the other interval. Touching and overlapping intervals are unresolved.
- If the stated time windows of a gate conflict with its own append order, the program withholds cross-desk ordering involving that gate. The error margin is a declared assumption, not a measured clock-synchronization result.
- Each SHA-256 digest includes the event, desk, sequence, pass ID, timestamp, error and previous digest. An independent verifier recomputes every link before merging. Older matching prefixes are harmless. Divergent versions reject the entire pack.
- A hash chain detects broken records or forks against locally held history. An attacker able to replace an entire previously unknown ledger can recompute hashes. The prototype provides neither signed station identities nor a central timestamp authority.

## Build and validation

Serve the directory with `python -m http.server 8000` and open localhost:8000. No package install or build step is required for the web app. Run `node --test test.mjs offline.test.mjs ui.test.mjs` using Node 22 or newer. The application uses JavaScript modules, Web Crypto, localStorage, Web Locks, the File API and a service worker. Offline startup requires a successful initial visit and service-worker installation over HTTPS or localhost. If localStorage is unavailable the view reports memory-only operation. Browser-level storage deletion removes the local history, so export the pack when it needs to survive.

## Credits

Created December 11, 2026 for FRONTIER//26, SHIP track. All eight pass IDs, scan times in the demo, ticket illustrations and sample event facts are fictional. No third-party datasets, models, photos, tickets or identity records are included. The source and artwork were implemented with OpenAI Codex on behalf of the submitting account. `make_cover.py` uses Pillow to produce the cover from original drawing commands. Browser-platform controls and system typefaces supply the interface. MIT license.
