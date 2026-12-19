"""Offline research interface. No model parameters or speaker profiles ship with V1."""
from dataclasses import dataclass
import numpy as np


@dataclass
class Profile:
    speaker: str
    recordings: set
    mean: np.ndarray
    std: np.ndarray


def speaker_profile(rows):
    """Separate, varied, individually labeled calibration tokens. Never use the test take."""
    speakers = {r['speaker'] for r in rows}
    if len(speakers) != 1 or len({r['ipa'] for r in rows}) < 3:
        raise ValueError('Need varied calibration vowels for a single speaker')
    midpoints = np.array([r['segment']['formants_hz'][1] for r in rows], float)
    sd = midpoints.std(axis=0, ddof=1)
    if not np.isfinite(sd).all() or (sd <= 0).any():
        raise ValueError('Insufficient formant variation')
    return Profile(speakers.pop(), {r['recording'] for r in rows}, midpoints.mean(axis=0), sd)


def features(segment, profile):
    z = (np.asarray(segment['formants_hz'], float)-profile.mean)/profile.std
    d = segment['duration_ms']/1000
    if z.shape != (3, 3) or not np.isfinite(z).all() or not np.isfinite(d) or d <= 0:
        raise ValueError('Incomplete token')
    return np.r_[z.flatten(), z[2]-z[0], np.log(d)]


def distribution(scores, temperature):
    values = np.exp((scores-scores.max())/temperature)
    return values/values.sum()


class Classifier:
    """Regularized class distances and temperature scaling on separate speakers."""
    def __init__(self, fit, calibration, ridge):
        speakers = {r['speaker'] for r in fit}
        held = {r['speaker'] for r in calibration}
        self.labels = sorted({r['ipa'] for r in fit})
        if (not np.isfinite(ridge) or ridge <= 0 or speakers & held or len(self.labels) < 2
                or set(self.labels) != {r['ipa'] for r in calibration}):
            raise ValueError('Need disjoint speakers, matching classes and positive ridge')
        self.used = speakers | held

        def vector(r):
            p = r['profile']
            if (r['speaker'] != p.speaker or r['recording'] in p.recordings or
                    r['issues'] or not r['license'] or not r['recording']):
                raise ValueError('Need separate, cleared, individual tokens')
            return features(r['segment'], p)

        self.classes = []
        for label in self.labels:
            x = np.array([vector(r) for r in fit if r['ipa'] == label])
            if len(x) < 2:
                raise ValueError('Need within-class variation')
            self.classes.append((x.mean(axis=0), np.cov(x.T)+ridge*np.eye(x.shape[1])))
        valid = [(self.scores(vector(r)), self.labels.index(r['ipa'])) for r in calibration]

        def loss(t):
            return -sum(np.log(max(distribution(s,t)[j], 1e-300)) for s,j in valid)
        self.temperature = min(np.geomspace(.01, 100, 161), key=loss)

    def scores(self, x):
        # Duration is recorded, but must not independently drive a correction.
        # Marginalize it by comparing only the formant dimensions.
        return np.array([-.5 * (x[:-1]-mu[:-1]) @ np.linalg.solve(cov[:-1,:-1], x[:-1]-mu[:-1])
                         for mu, cov in self.classes])

    def predict(self, segment, profile):
        if profile.speaker in self.used:
            raise ValueError('Evaluation speaker overlaps model development')
        probs = distribution(self.scores(features(segment, profile)), self.temperature)
        return dict(zip(self.labels, map(float, probs)))


def metrics(rows):
    """One independent reference row per eligible test opportunity, including abstentions."""
    def ratio(n, d):
        return n/d if d else None
    scored = [r for r in rows if r['decision'] in ('match', 'mismatch')]
    classified = [r for r in rows if r.get('gold_ipa') and r.get('predicted_ipa')]
    known = [r for r in rows if r.get('gold_mismatch') is not None]
    tp = sum(r['decision']=='mismatch' and r['gold_mismatch'] for r in known)
    brier, calibration = [], []
    for r in classified:
        p = r.get('probabilities')
        if p:
            brier.append(sum((p.get(k, 0)-(k==r['gold_ipa']))**2 for k in set(p)|{r['gold_ipa']}))
            calibration.append((max(p.values()), r['gold_ipa']==r['predicted_ipa']))
    gaps = np.zeros(10)
    for confidence, correct in calibration:
        gaps[min(int(confidence*10),9)] += confidence-correct
    correct_count = sum(r['gold_ipa']==r['predicted_ipa'] for r in classified)
    return dict(total=len(rows), assessed=len(scored), classified=len(classified),
                correct=correct_count, ece_10=ratio(float(abs(gaps).sum()), len(calibration)),
                positives=sum(r['gold_mismatch'] for r in known), true_positives=tp,
                predicted_positive=sum(r['decision']=='mismatch' for r in known),
                coverage=ratio(len(scored), len(rows)),
                vowel_accuracy=ratio(correct_count, len(classified)),
                precision=ratio(tp, sum(r['decision']=='mismatch' for r in known)),
                recall=ratio(tp, sum(r['gold_mismatch'] for r in known)),
                brier=ratio(sum(brier), len(brier)))
