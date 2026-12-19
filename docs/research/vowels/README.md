# Keasy vowel reference pack, v1
Published numeric group means: 36 American H95 rows, 22 British D97 rows, 20 exploratory Hindi Yadav rows (78 total). These are NOT individual recordings, learned thresholds, or ground truth labels for a person. Hindi values are magnitudes of published negative graph coordinates, with original and recomputed differences retained; quarantine all Hindi rows from model fitting. No exact Nepali group means are claimed. Hindi and Nepali inventories are qualitative phonological descriptions; crosswalks are approximate. English lexical sets overlap and are accent-conditioned, not 22 unique phonemes.

## Files
- american_h95_table_v.csv: duration (ms); F0 and F1–F4 (Hz). Source uses /e/ and /o/ for FACE/GOAT. /ʊ/ is hood; /u/ is who’d. Group n is original study group size, not per-vowel retained token count.
- british_d97_table_2.csv: connected speech F1–F3 (Hz), group means. No duration/F0 reported in this table.
- hindi_yadav_exploratory.csv: F1/F2 published magnitudes, separately recomputed difference, QC flag. Do not infer precision or repair discrepancies without original observations.
- devanagari_crosswalk.csv / south_asian_ipa_inventory.csv / english_lexical_inventory.csv: mappings and qualitative articulation. No claim that any writing system contains all world vowels.
- minimal_pair_prompts.csv: suggested English recording prompts. Check chosen dialect before scoring; UK IPA differs from listed US IPA. Record both words in identical conditions.
- example_event.json: illustrative proposed response, not test evidence.
- sources.csv: study provenance and raw data locations. Raw research recordings are not bundled; review each corpus license and participant rights prior to reuse.

## Recommended ingestion
Keep source, speaker ID, recording ID, target and actual phone labels, timestamps, accent, context, sample rate, quality, consent and license. Fit distributions using individual tokens only, with speaker-disjoint data splits, never by replicating aggregate means. Use distinct source IDs.
