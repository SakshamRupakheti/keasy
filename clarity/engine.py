"""One local job per process. Stdin/stdout only. No files containing takes."""
import json
import sys
import time
import numpy as np
import psutil
from .acoustic import decode
from .features import measure, local_evidence
from .compare import compare
from .lexicon import Dictionary, entries
from .articulation import annotate
from .vowel_acoustics import extract
from .vowels import review


def analyze(pcm, meta):
    start = time.perf_counter()
    timeline, speech = meta['timeline'], meta['speech']
    if not np.isfinite(pcm).all() or abs(pcm).max()>8:
        raise ValueError('Invalid PCM')
    if len(pcm)<640 or np.ptp(pcm)==0:
        report = dict(flags=['Silent or too short for analysis'], phones=[], words=[], coverage=0,
                    agreement_score=None, timeline=timeline, acoustic_confidence=None)
        review(report, {})
        return report
    phones, beam = decode(pcm, timeline)
    inference = time.perf_counter()-start
    evidence = measure(pcm,speech)
    local_evidence(phones,evidence['frames'],speech)
    lexicon = Dictionary(entries())
    lattice = lexicon.reconstruct(phones)
    flags = list(evidence['flags'])
    if meta['interference']:
        flags.append('Noise, overlapping speech or retries marked by speaker')
    observations = extract(pcm, phones, timeline, flags)
    report = compare(phones,meta['reference'],lexicon,flags)
    review(report, observations)
    annotate(report)
    memory = psutil.Process().memory_info()
    return dict(**report, phones=phones, acoustic_lattice=lattice, evidence=evidence, acoustic_beam=beam,
                model='facebook/wav2vec2-lv-60-espeak-cv-ft', timeline=timeline,
                inference_seconds=inference, process_seconds=time.perf_counter()-start,
                peak_working_set=getattr(memory,'peak_wset',None))


if __name__ == '__main__':
    header = json.loads(sys.stdin.buffer.readline())
    audio = np.frombuffer(sys.stdin.buffer.read(),dtype='<f4')
    result = analyze(audio,header)
    sys.stdout.buffer.write(json.dumps(result,allow_nan=False,ensure_ascii=False).encode('utf8'))
