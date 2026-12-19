"""Audio only. No text, reference tokens, dictionary or ASR timestamps enter this module."""
import json
import math
import os
from pathlib import Path
import numpy as np

MODEL = Path(__file__).resolve().parents[1] / "data/e01/phoneme-model"
RATE, STRIDE, WIDTH = 16000, 320, 400


def emissions(pcm):
    os.environ["HF_HUB_OFFLINE"] = "1"
    import torch
    from transformers import Wav2Vec2Config, Wav2Vec2ForCTC
    torch.set_num_threads(2)
    config = Wav2Vec2Config.from_pretrained(MODEL, local_files_only=True)
    # Construct only metadata, then assign file-backed tensors. No second 1.26 GB copy.
    with torch.device("meta"):
        model = Wav2Vec2ForCTC(config)
    weights = torch.load(MODEL / "pytorch_model.bin", map_location="cpu",
                         mmap=True, weights_only=True)
    model.load_state_dict(weights, assign=True, strict=True)
    model.eval()
    x = (pcm - pcm.mean()) / np.sqrt(pcm.var() + 1e-7)
    count = (len(x) - WIDTH) // STRIDE + 1
    chunks = []
    with torch.inference_mode():
        # Six-second cores. Include one second of context either side, retaining
        # each output frame exactly once, on the global 320-sample lattice.
        for first in range(0, count, 300):
            lo, end = max(0, first-50), min(count, first+300)
            clip = x[lo*STRIDE:(end+50-1)*STRIDE+WIDTH]
            out = model(torch.from_numpy(clip)[None]).logits[0]
            chunks.append(out[first-lo:end-lo].softmax(-1).numpy())
    return np.concatenate(chunks)


def collapse(probs, labels, rate, count):
    best = probs.argmax(axis=1)
    edges = np.r_[0, np.flatnonzero(np.diff(best)) + 1, len(best)]
    phones = []
    for start, stop in zip(edges, edges[1:]):
        token = int(best[start])
        if token == 0:  # pad/CTC blank. Never classify its duration as silence.
            continue
        row = probs[start:stop].mean(axis=0)
        # Distinguish the runner-up (possibly blank) from alternative phones.
        ranking = np.argsort(-row)
        other = int(ranking[1])
        alternatives = [{"ipa": labels[int(i)], "probability": float(row[i])}
                        for i in ranking if i >= 4 and i != token][:3]
        a, b = int(start)*STRIDE, (int(stop)-1)*STRIDE+WIDTH
        left, right = [min(count, round(t*rate/RATE)) for t in (a,b)]
        phones.append(dict(ipa=labels[token], start_sample=left, end_sample=right,
                           start_time=left/rate, end_time=right/rate,
                           emission_seconds=(right-left)/rate, duration=None,
                           posterior=float(row[token]), runner_up=labels[other],
                           margin=float(row[token]-row[other]), alternatives=alternatives,
                           uncertain=bool(token < 4 or row[token] <= 1-row[token])))
    return phones


def prefix_margin(probs, labels, width=4):
    """Diagnostic only. Approximate log margin, no LM or pruning of greedy output."""
    empty = -math.inf
    beam = {(): (0., empty)}  # scores for paths ending in blank, nonblank
    for row in probs:
        active = set(map(int,np.argsort(-row)[:width+1]))
        active.update(q[-1] for q in beam if q)
        active.discard(0)
        logs = {k:math.log(float(row[k])) for k in active|{0} if row[k]>0}
        nxt = {}
        for prefix,(blank,label) in beam.items():
            mass = float(np.logaddexp(blank,label))
            stay = nxt.setdefault(prefix,[empty,empty])
            stay[0] = mass+logs.get(0,empty)
            for k in active:
                if k not in logs:
                    continue
                same = bool(prefix and prefix[-1]==k)
                if same:
                    stay[1] = float(np.logaddexp(stay[1],label+logs[k]))
                extend = nxt.setdefault(prefix+(k,),[empty,empty])
                extend[1] = float(np.logaddexp(extend[1],(blank if same else mass)+logs[k]))
        ranked = sorted(((float(np.logaddexp(*v)),q) for q,v in nxt.items()), reverse=True)
        beam = {q:nxt[q] for score,q in ranked[:width] if math.isfinite(score)}
    best = [(float(np.logaddexp(*v)),[labels[k] for k in q]) for q,v in beam.items()]
    return dict(width=width, hypotheses=[dict(ipa=q,log_score=s) for s,q in best[:2]],
                log_margin=best[0][0]-best[1][0] if len(best)>1 else None)


def decode(pcm, timeline):
    if len(pcm) < WIDTH or np.ptp(pcm) == 0:
        return [], None
    labels = {i: s for s,i in json.loads((MODEL/"vocab.json").read_text("utf8")).items()}
    probs = emissions(pcm)
    return (collapse(probs, labels, timeline["sampleRate"], timeline["sampleCount"]),
            prefix_margin(probs,labels))
