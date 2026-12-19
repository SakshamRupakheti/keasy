"""Branch A. Audio and acoustic phone windows only, on the original take's clock."""
import math
import numpy as np
from .features import RATE

FRACTIONS = (.2, .5, .8)
HOP = .005
# Includes composite vowel+r emissions and schwa+l. Preserve the original IPA token.
NUCLEI = frozenset('aeiouyɑɐɒæɛɔəɚɝɜɪʊʌɨʉɯøœɵä')


def vowel(ipa):
    return bool(ipa and ipa[0] in NUCLEI)


def source_filter(glottis, tract, radiation):
    """Complex spectra on the same frequency grid. Forward model only."""
    return np.asarray(glottis) * np.asarray(tract) * np.asarray(radiation)


def tube_hz(n, length_m=.17, speed=343.):
    if n < 1 or length_m <= 0:
        raise ValueError('Invalid mode or length')
    return (2*n-1)*speed/(4*length_m)


def tracks(pcm):
    import parselmouth
    sound = parselmouth.Sound(pcm.astype(float), sampling_frequency=RATE)
    pitch = sound.to_pitch(time_step=HOP, pitch_floor=75, pitch_ceiling=500)
    banks = {ceiling: sound.to_formant_burg(time_step=HOP, maximum_formant=ceiling,
                max_number_of_formants=5, window_length=.025, pre_emphasis_from=50)
             for ceiling in (5000, 5500)}
    return pitch.xs(), pitch.selected_array['frequency'], banks


def voiced_span(phone, times, pitch):
    """Only a contiguous run of voiced frames intersecting the CTC emission."""
    lo, hi = phone['window']
    start, stop = phone['start_time'], phone['end_time']
    left, right = np.searchsorted(times, [lo, hi])
    valid = (pitch[left:right] > 0) & np.isfinite(pitch[left:right])
    candidates = np.flatnonzero(valid & (times[left:right] >= start) & (times[left:right] < stop))
    if not len(candidates):
        return None
    a = b = min(candidates, key=lambda j: abs(times[left+j]-(start+stop)/2))
    while a and valid[a-1]:
        a -= 1
    while b+1 < len(valid) and valid[b+1]:
        b += 1
    return max(lo, times[left+a]-HOP/2), min(hi, times[left+b]+HOP/2)


def trajectory(bank, points):
    rows = []
    for t in points:
        values = [bank.get_value_at_time(k, t) for k in (1, 2, 3)]
        rows.append(values if 0 < values[0] < values[1] < values[2] < RATE/2 else None)
    return rows


def segment(phone, track, timeline):
    times, pitch, _ = track
    span = voiced_span(phone, times, pitch) if phone.get('window') else None
    if not span:
        return dict(segment=None, issues=['No supported voiced interval'])
    return measure_span(span, track, timeline)


def measure_span(span, track, timeline):
    times, pitch, banks = track
    rate = timeline['sampleRate']
    a, b = [min(timeline['sampleCount'], max(0, round(t*rate))) for t in span]
    if a >= b:
        return dict(segment=None, issues=['Unresolved boundaries'])
    points = [(a+f*(b-a))/rate for f in FRACTIONS]
    f0 = [float(pitch[np.argmin(abs(times-t))]) or None for t in points]
    choices = {ceiling: trajectory(bank, points) for ceiling, bank in banks.items()}
    # Use completeness, never target proximity. Ties consistently use 5 kHz.
    ceiling = min(choices, key=lambda c: choices[c].count(None))
    rows = choices[ceiling]
    issues = []
    if (b-a)/rate < .05:
        issues.append('Shorter than the full analysis window')
    if None in f0 or None in rows:
        issues.append('Incomplete trajectory')
    elif max(f0)/min(f0) >= 1.9 or np.max(np.abs(np.diff(np.log2(rows), axis=0))) >= 1:
        issues.append('Possible pitch or formant tracking jump')
    if any(x and y and any(abs(i-j) > .25*min(i,j) for i,j in zip(x,y))
           for x,y in zip(*choices.values())):
        issues.append('Formant tracking depends on ceiling')
    delta = [v-u for u,v in zip(rows[0],rows[2])] if rows[0] and rows[2] else None
    return dict(issues=issues, segment=dict(start_sample=a, end_sample=b, start_time=a/rate,
                end_time=b/rate, duration_ms=1000*(b-a)/rate, fractions=FRACTIONS,
                f0_hz=f0, formants_hz=rows, delta_hz=delta, ceiling_hz=ceiling))


def extract(pcm, phones, timeline, flags, classifier=None, profile=None):
    result = {}
    error = None
    try:
        track = tracks(pcm)
    except (ImportError, OSError, RuntimeError, ValueError) as exc:
        error = 'Praat unavailable' if isinstance(exc, (ImportError, OSError)) else 'Insufficient Praat data'
    for i, p in enumerate(phones):
        if not vowel(p['ipa']):
            continue
        item = dict(segment=None, issues=[error]) if error else segment(p, track, timeline)
        if p['uncertain']:
            item['issues'].append('Weak emission or recording quality')
        if flags:
            item['issues'].append('Review recording')
        item.update(phone_index=i, observed_ipa=p['ipa'], model_support=p['posterior'],
                    alternatives=p['alternatives'], probabilities=None, video=None)
        if classifier and profile and not item['issues']:
            item['probabilities'] = classifier.predict(item['segment'], profile)
        result[i] = item
    return result


def video_frame(time_s, timeline, landmarks, eye_scale, corners, inner, gap, chin, rounding=None):
    """Optional future adapter. Input time already synchronized to untrimmed audio."""
    sample = round(time_s*timeline['sampleRate'])
    if not 0 <= sample < timeline['sampleCount'] or not math.isfinite(eye_scale) or eye_scale <= 0:
        raise ValueError('Invalid synchronized frame')
    w, h = math.dist(*corners)/eye_scale, math.dist(*gap)/eye_scale
    x, y = np.asarray(inner, float).T
    area = abs(x @ np.roll(y, 1) - y @ np.roll(x, 1))/2
    return dict(sample=sample, landmarks=landmarks, width=w, height=h, aspect=w/max(h, 1e-9),
                aperture=float(area)/eye_scale**2, jaw_proxy=math.dist(*chin)/eye_scale,
                rounding_proxy=rounding)
