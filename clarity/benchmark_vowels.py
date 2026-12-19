"""Local H95 diagnostic. Read individual adult WAV files in memory, publish aggregates only."""
import hashlib
import io
import json
from pathlib import Path
import re
import wave
from zipfile import ZipFile
import numpy as np
from .vowel_acoustics import tracks, measure_span
from .vowel_model import Classifier, metrics, speaker_profile

ARCHIVE = Path('data/benchmarks/h95-alldata.zip')
SHA256 = '2560548591e3a726c88549b6dc9d226995616c26874d601c69fee8b9eee9d730'
LABELS = dict(zip('iy ih ei eh ae ah aw oa oo uw uh er'.split(),
                  'i ɪ eɪ ɛ æ ɑ ɔ oʊ ʊ u ʌ ɝ'.split(), strict=True))
ANCHORS = {'iy','ae','uw'}


def records(archive, name):
    for line in archive.read(name).decode('latin1').splitlines():
        if re.match(r'^[mw]\d{2}[a-z]{2}',line):
            key, *values = line.split()
            yield key[:5], values


def adult_tokens(archive):
    bounds = dict(records(archive,'timedata.dat'))
    votes = dict(records(archive,'iddata.dat'))
    for group in ('men.zip','women.zip'):
        with ZipFile(io.BytesIO(archive.read(group))) as sounds:
            for name in sorted(sounds.namelist()):
                key = name[:5].lower()
                if key not in bounds or key not in votes:
                    continue
                with wave.open(io.BytesIO(sounds.read(name))) as wav:
                    assert wav.getparams()[:3] == (1,2,16000)
                    audio = np.frombuffer(wav.readframes(wav.getnframes()),'<i2')/32768
                span = [float(x)/1000 for x in bounds[key][:2]]
                item = measure_span(span,tracks(audio),dict(sampleRate=16000,sampleCount=len(audio)))
                counts = list(map(int,votes[key][1:13]))
                majority = list(LABELS)[np.argmax(counts)] if max(counts)>10 else None
                yield dict(**item, speaker=key[:3], recording=key, license='H95 research archive',
                           ipa=LABELS.get(majority), intended=LABELS[key[3:]], anchor=key[3:] in ANCHORS)


def benchmark(tokens):
    # Fixed split by talker number before quality selection. Reserve three separate
    # recordings per speaker exclusively for normalization, including at evaluation.
    fit, calibration, test = [], [], []
    speakers = {r['speaker'] for r in tokens}
    for speaker in sorted(speakers):
        rows = [r for r in tokens if r['speaker']==speaker]
        anchors = [r for r in rows if r['anchor'] and r['ipa'] and not r['issues']]
        profile = speaker_profile(anchors) if len({r['ipa'] for r in anchors})==3 else None
        fold = int(speaker[1:])%5
        for row in rows:
            if row['anchor']:
                continue
            if fold==0:
                test.append(dict(row,profile=profile))
            elif profile and row['ipa'] and not row['issues'] and row['ipa'] in classes():
                (calibration if fold==1 else fit).append(dict(row,profile=profile))
    model = Classifier(fit,calibration,ridge=.1)
    assert set(model.labels)==classes()
    results = []
    for r in test:
        gold = r['ipa']
        entry = dict(decision='withheld',gold_ipa=gold,
                     gold_mismatch=gold!=r['intended'] if gold else None)
        if r['profile'] and not r['issues']:
            probs = model.predict(r['segment'],r['profile'])
            best = max(probs,key=probs.get)
            # Diagnostic argmax disagreement only. Never a user correction.
            entry.update(probabilities=probs,predicted_ipa=best,
                         decision='match' if best==r['intended'] else 'mismatch')
        results.append(entry)
    return dict(tokens=len(tokens), speakers=len(speakers), labels=model.labels,
                split_speakers=[len({r['speaker'] for r in group}) for group in (fit,calibration,test)],
                split_tokens=list(map(len,(fit,calibration,test))),
                profiled_test_speakers=len({r['speaker'] for r in test if r['profile']}),
                majority_labels=sum(bool(r['gold_ipa']) for r in results),
                temperature=float(model.temperature), diagnostic=metrics(results))


def classes():
    return {ipa for key,ipa in LABELS.items() if key not in ANCHORS}


if __name__=='__main__':
    if hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()!=SHA256:
        raise ValueError('Unexpected H95 revision')
    with ZipFile(ARCHIVE) as archive:
        print(json.dumps(benchmark(list(adult_tokens(archive))), indent=2))
