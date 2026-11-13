# Fine-tuning keasy

Status: dataset validator and PyTorch/TRL/PEFT QLoRA starter implemented. No dataset has been imported, no model weights downloaded, no training run performed, and no quality improvement claimed. Dependencies are a cloud-runtime starting range, not a tested lockfile. Resolve exact versions and smoke-test on the chosen GPU image before a real run.

## Two distinct data needs

1. Audio + transcripts: test transcription, code-switching, and metric robustness. These do not directly teach a text model to coach.
2. Session summary + reviewed feedback: supervise Llama's coaching. Cover English, Hindi, and Hinglish; both modes; uncertain and missing metrics; intentional pauses; misleading repetitions; invalid input; and user goals. Do not treat generated drafts as clinician-approved labels.

Candidate source audit:

| Source | Possible use | License/access finding | Decision |
|---|---|---|---|
| [AI4Bharat IndicVoices](https://huggingface.co/datasets/ai4bharat/IndicVoices/blob/main/README.md) | Hindi transcription evaluation | Card declares CC BY 4.0; confirm attribution, gated access, revision, and underlying terms | Candidate, no bulk download |
| [Apple SEP-28k](https://github.com/apple-aiml-research/ml-stuttering-events-dataset) | Research on event recognition errors | Upstream declares CC BY-NC 4.0; podcast audio rights must be considered separately | Exclude from production training pending rights review; not coaching supervision |
| Kaggle mirrors | Discovery only until original source is verified | A public download or mirror does not establish permission or remove upstream restrictions | No unverified mirror imported |
| Purpose-written metrics/feedback pairs | Coaching fine-tuning | Keep provenance; review factual and mode-specific quality; clinician review for stuttering-related guidance | Needed before training |

Avoid multi-gigabyte downloads on the laptop. Use bounded samples in cloud storage after access and terms are approved. Dataset access grants and licenses are independent of API credits.

## JSONL format

Each line is an object with `id`, `group_id`, `source_url`, `license`, `reviewer`, `approved_for_training` (boolean), `session` (same summary schema as the app), and `feedback` (3-4 sentences, <150 words). The approval flag is recorded by a reviewer after provenance and permitted use checks; it is not a license detector. Keep speaker identifiers pseudonymous and treat them as private data. Maintain a separate source manifest including version/revision and attribution.

Split by speaker/recording family, not random rows. All derivatives share the same `group_id`. The validator rejects overlapping groups and identical session inputs across train/evaluation. Keep a third, untouched test set for final comparison and use speaker-level splits in source datasets too. Close paraphrases still need a manual leakage audit.

```sh
# No ML dependencies needed; no downloads or training:
python training/train.py --train-data data/train.jsonl --eval-data data/validation.jsonl

# Only in an explicitly selected cloud GPU runtime after data validation:
python training/train.py --train-data data/train.jsonl --eval-data data/validation.jsonl --train --max-steps 100
```

The pilot defaults to Llama 3.2 3B to make a free-GPU experiment more realistic. This is a proposed pilot, not a silent replacement of the hosted 70B baseline. Pass `--model meta-llama/Llama-3.3-70B-Instruct` only with a separately sized cloud GPU environment. The adapter is tied to its exact base model and cannot be attached to an arbitrary free hosted endpoint. Store it on an authorized inference service that supports adapters or merged weights.

## Evaluation before promotion

Compare base model + prompt against tuned model + identical prompt on held-out inputs. Record invented measurements, 3-4-sentence/<150-word compliance, English/Hindi/Hinglish quality, one useful activity, handling of uncertainty, and harmful or stigmatizing advice. Have qualified review of stuttering-related responses. Record latency and cost separately. Lower validation loss alone does not justify deploying the adapter.

References: [TRL SFT](https://huggingface.co/docs/trl/sft_trainer), [PEFT integration](https://huggingface.co/docs/trl/peft_integration), [PyTorch torchtune](https://github.com/meta-pytorch/torchtune).
