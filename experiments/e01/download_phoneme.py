"""Download only the explicitly approved checkpoint. Never loads weights or uploads audio."""
from pathlib import Path
import hashlib
import json
import time
import urllib.request

REPO = "facebook/wav2vec2-lv-60-espeak-cv-ft"
REVISION = "ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4"
WEIGHT_SIZE = 1263535127
WEIGHT_SHA = "3173bde9e9ce490fa0f989e413c42f25bc1820c020adc1e6b9b87025b3cfcc5e"
FILES = ["README.md", "config.json", "preprocessor_config.json", "special_tokens_map.json", "tokenizer_config.json", "vocab.json", "pytorch_model.bin"]
DEST = Path(__file__).resolve().parents[2] / "data" / "e01" / "phoneme-model"


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    manifest = {"repository": REPO, "revision": REVISION, "license": "Apache-2.0 (model card)", "files": []}
    for name in FILES:
        target = DEST / name
        if not target.exists():
            partial = DEST / (name + ".part")
            offset = partial.stat().st_size if partial.exists() else 0
            headers = {"Range": f"bytes={offset}-"} if offset else {}
            request = urllib.request.Request(f"https://huggingface.co/{REPO}/resolve/{REVISION}/{name}?download=true", headers=headers)
            # One request per file per invocation. Retain partial data on failure; no hidden retry loop.
            with urllib.request.urlopen(request, timeout=60) as response:
                resume = offset > 0 and response.status == 206
                received = offset if resume else 0
                last = time.monotonic()
                with partial.open("ab" if resume else "wb") as stream:
                    while block := response.read(4 * 1024 * 1024):
                        stream.write(block)
                        received += len(block)
                        if time.monotonic() - last > 5:
                            print(f"{name}: {received / 1024**2:.1f} MiB downloaded", flush=True)
                            last = time.monotonic()
            if name == "pytorch_model.bin" and (partial.stat().st_size != WEIGHT_SIZE or sha256(partial) != WEIGHT_SHA):
                raise RuntimeError("Checkpoint checksum/size mismatch; file retained as .part and will not be loaded.")
            partial.replace(target)
        checksum = sha256(target)
        if name == "pytorch_model.bin" and (target.stat().st_size != WEIGHT_SIZE or checksum != WEIGHT_SHA):
            raise RuntimeError("Existing checkpoint failed checksum verification.")
        manifest["files"].append({"name": name, "bytes": target.stat().st_size, "sha256": checksum})
        print(f"Verified {name}: {target.stat().st_size} bytes", flush=True)
    (DEST / "download-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("Approved checkpoint downloaded and verified. No inference performed.", flush=True)


if __name__ == "__main__":
    main()
