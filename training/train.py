"""Cloud GPU entrypoint. Validation is the default; training requires --train."""
import argparse
import json
from pathlib import Path
from data import load_rows, assert_separate, conversations


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train-data", required=True)
    parser.add_argument("--eval-data", required=True)
    parser.add_argument("--model", default="meta-llama/Llama-3.2-3B-Instruct")
    parser.add_argument("--output", default="checkpoints/keasy-lora")
    parser.add_argument("--train", action="store_true", help="Explicitly start GPU training; omit to validate only")
    parser.add_argument("--max-steps", type=int, default=100)
    args = parser.parse_args()
    train, evaluation = load_rows(args.train_data), load_rows(args.eval_data)
    assert_separate(train, evaluation)
    print(json.dumps({"train_rows": len(train), "evaluation_rows": len(evaluation), "overlapping_groups": 0}))
    if not args.train:
        print("Validation complete. No model downloaded and no training started.")
        return
    if args.max_steps <= 0:
        raise ValueError("max-steps must be positive")
    import torch
    from datasets import Dataset
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from peft import LoraConfig, prepare_model_for_kbit_training
    from trl import SFTConfig, SFTTrainer
    if not torch.cuda.is_available():
        raise RuntimeError("Use a cloud NVIDIA GPU runtime; CPU training is disabled")
    # This is an initial budget guard, not a guarantee that every chosen model fits.
    memory_gib = torch.cuda.get_device_properties(0).total_memory / (1024**3)
    if memory_gib < 14:
        raise RuntimeError("At least 14 GiB GPU memory is required for this pilot; the laptop GPU is intentionally excluded")
    if "70b" in args.model.lower() and memory_gib < 48:
        raise RuntimeError("70B needs a separately sized cloud run; do not use the small-model pilot GPU")
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    tokenizer = AutoTokenizer.from_pretrained(args.model, trust_remote_code=False)
    tokenizer.pad_token = tokenizer.eos_token
    model = AutoModelForCausalLM.from_pretrained(args.model, trust_remote_code=False,
        quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=dtype), device_map={"": 0})
    model = prepare_model_for_kbit_training(model)
    model.config.use_cache = False
    prompt = (Path(__file__).resolve().parents[1] / "prompts/master.txt").read_text(encoding="utf-8-sig")
    trainer = SFTTrainer(model=model, processing_class=tokenizer,
        train_dataset=Dataset.from_list(conversations(train, prompt)),
        eval_dataset=Dataset.from_list(conversations(evaluation, prompt)),
        peft_config=LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear", task_type="CAUSAL_LM"),
        args=SFTConfig(output_dir=args.output, max_steps=args.max_steps, max_length=2048,
            per_device_train_batch_size=1, per_device_eval_batch_size=1,
            gradient_accumulation_steps=8, gradient_checkpointing=True,
            learning_rate=1e-4, warmup_ratio=0.05, completion_only_loss=True,
            bf16=dtype == torch.bfloat16, fp16=dtype == torch.float16,
            eval_strategy="steps", eval_steps=25, save_steps=25, save_total_limit=2,
            logging_steps=10, report_to="none", seed=42, packing=False))
    trainer.train()
    trainer.save_model(args.output)
    tokenizer.save_pretrained(args.output)
    print("Adapter saved. Evaluation against the untuned baseline is still required before deployment.")


if __name__ == "__main__":
    main()
