# docs/subsystems

One registry document per reconstructed subsystem (`NN-<slug>.md`). Each document lists the owned files, exported contracts, storage/commands, behavior notes and verification commands. `docs/INDEX.md` indexes them with their on-disk status; regenerate it with `node tools/audit-coverage.mjs --write-index` after adding or renaming documents.
