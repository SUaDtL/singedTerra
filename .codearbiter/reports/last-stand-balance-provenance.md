# Last Stand balance report digest parity

The Windows measurement runs on November 28, 2026 compared the original .NET producer at base `d256458d` with the Node-backed producer. Both used the Mono toolchain from Unity 6000.3.27f2. The replacement computed checksums with Node 24.18.0. The comparison covered every field in each measured payload and every occurrence of a profile digest.

| Producer | Measured output | Matching profile digest fields | SHA-256 of the common payload |
| --- | --- | ---: | --- |
| Buildcraft balance, quick | 168 tier and fitting combinations, plus funding, alternatives and farming projections | 194 | `838d089c984883fb58015fddd45c8690745e23f43f8d90238f75bec7beec3d03` |
| Buildcraft farming | Five tier comparisons and the deep run through wave 5,000 | 33 | `78c3946d55427bc58dfe88ff0f5240ee01e7e4974f539f186c68c5b027476ed3` |
| Buildcraft sensitivity | Five cost and damage variants, 18 rows each | 185 | `3da18c10cd7b50569b8a2d8d5e1439064c1cfba7f158e6d4dd0329446c2b6662` |

Run the three producers under `campaign-unity/Tools/last_stand_buildcraft/` on each revision with separate output paths. Use `measure_buildcraft_balance.py --quick --output <report>`. For `measure_buildcraft_farming.py` and `measure_buildcraft_sensitivity.py`, pass `--output <report>` and `--funding campaign-unity/docs/last-stand-buildcraft/buildcraft-balance-500-wave-report.funding.json`. That earned 5× funding input had SHA-256 `f4a1177232a269c4aa8b36a5dd2b4929819733d83753cbd1b8bbad5e769a2204` on the measurement host.

For the table, remove only the top-level `sourceSha256`, `toolSha256` and `executionSeconds` fields, plus `compileArgv` and `gitHeadBefore` for the quick report. Compare the parsed objects for equality. The digests cover their UTF-8 encoding from Python's `json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)`. Both original tool identities and all source-path names were also checked. The new tool inventory includes the Node executable and both provenance helpers.

The quick funding sidecar matched byte for byte across all 9,170 bytes (SHA-256 `3652171b1fff7e818635c61835dc6356c0a241d9dc9727b64a60e6bcf7874173`). Direct compiled checks cover empty input, Unicode, a BOM, a NUL, mixed and normalized line endings, UTF-8 replacement of an unpaired surrogate, and a 128 KiB input. The historical combat producer requires v4 rules. Its archived matrix and frozen crowded-wave replay have separate validation tests.
