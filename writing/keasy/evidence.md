# What the tests established

[Project record](README.md) · [Source snapshots](revisions.md)

These are historical results from the archived experiments. The tasks use different denominators. There is no single accuracy figure for keasy.

## Pause timing and neighboring words

| Test | Recorded result | Interpretation |
|---|---|---|
| Short synthetic English, cached WASM | 13 recognized words with 13 usable times. 138 WPM and 2.30 WPS. | One known sentence, 5.64 s recognized span. |
| Repeated synthetic audio, 60 s | 104 source words, 96 recognized entries, 76 usable timestamps. 99 WPM and 1.65 WPS. | 20 entries had zero duration. Repetition errors remained. |
| Two-sided pause localization on the same minute | 1/15 supported pairs. The supported interval lasted 1.856 s. | Coverage only. The other 14 pairs stayed unresolved. |
| E01 constructed gap detection | 9 matches, 1 false detection and 3 misses. Precision 0.900, recall 0.750, F1 0.818. | Exact constructed signal gaps only. At the 300 ms reporting threshold E01 matched two gaps with one false positive. |

The WebGPU trial produced corrupted text on the tested machine. Cached WASM recovered usable short-clip timing. The E01 detector remained experimental. [Transcription and timing runs](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/experiments.md) · [E01 methods and limits](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/e01-acoustic-pauses.md)

## Phone and vowel measurements

In the original JFK clarity test, 68 of 69 reference phones matched and 27 of 69 were eligible for the agreement score. A high score on that subset does not establish intelligibility. In the later vowel runs, the same passage yielded 27 timed tracks from 28 vowel candidates. Added noise raised reference phone error from 1.45% to 64.71%.

| Vowel run | Candidates | Timed | Passed quality checks |
|---|---:|---:|---:|
| Recorded JFK passage | 28 | 27 | 13 |
| Windows synthesized speech | 17 | 17 | 5 |
| 24 pairs with US synthesis | 45 | 45 | 22 |
| 24 pairs with British synthesis | 48 | 48 | 24 |
| JFK with added noise | 23 | 23 | 0 |
| AMI meeting excerpt, 30 s | 79 | 42 | 4 |

The meeting had no target. The five reference runs had 169 aligned target nuclei. Live scoring assessed **0/169** because it had no validated correction policy. The last recorded regression suite passed 79 JavaScript tests, 20 Python tests, the build and frozen-response browser replay at 390 and 1280 px.

## Separate Hillenbrand experiment

The study used 1,116 individual adult recordings from 93 speakers with published nucleus boundaries. Three vowels per speaker were reserved for normalization. The nine-class test held out 18 speakers. Only eight had usable speaker profiles.

| Measurement | Result |
|---|---:|
| Coverage across held-out opportunities | 64/162 (39.51%) |
| Agreement with listeners on assessed vowels | 55/64 (85.94%) |
| Precision of predicted disagreement with the stimulus | 1/10 (10%) |
| Recall | 1/1, a single positive |
| Ten-bin expected calibration error | 0.0861 |
| Multiclass Brier score | 0.2410 |

The diagnostic used annotated boundaries and a selected subset of speakers. The 85.94% figure cannot be transferred to live conversation. Nine false disagreement flags made automatic pronunciation advice unreliable. [Full procedure, exclusions and reproduction commands](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/experiments.md#vowel-clarity-v1) · [Sources and permissions](https://github.com/SakshamRupakheti/keasy/blob/dd6f6ec1ccb2df74cea4d8ba64d2180e2b0f91f1/docs/research/literature.md#vowel-clarity-v1)
