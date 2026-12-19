"""Reference-only inventory and late comparison. Keep the raw edit trace intact."""
import csv
from collections import Counter
from pathlib import Path
from .vowel_acoustics import vowel

PACK = Path(__file__).resolve().parents[1]/'docs/research/vowels'


def table(name):
    with (PACK/(name+'.csv')).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


LEXICAL = {r['lexical_set']: r for r in table('english_lexical_inventory')}
PROMPTS = table('minimal_pair_prompts')
WORDS = {r['example']: key for key,r in LEXICAL.items()}
for pair in PROMPTS:
    WORDS.update(zip((pair['word_a'],pair['word_b']), pair['contrast'].split('/'), strict=True))


def variants(word, expected, single):
    """Use lexical-set expansions only for mapped single-nucleus targets."""
    values = {expected} if vowel(expected) else set()
    key = WORDS.get(word) if single and values else None
    keys = {key} if key else set()
    if key in ('LOT','THOUGHT'):
        keys.update(('LOT','THOUGHT'))
    if key in ('STRUT','FOOT'):
        keys.update(('STRUT','FOOT'))
    if key == 'DRESS' and word == 'pen':
        values.add('ɪ')
    for k in keys:
        for name in ('general_american_reference','southern_british_reference'):
            values.update(LEXICAL[k][name].split('~'))
    values.update(x.rstrip('ː') for x in list(values))
    return key, sorted(values)


def assess(event, obs, word, policy):
    """Policy is supplied only after independent validation. No default thresholds."""
    if not obs or not obs['segment']:
        return 'Missing vowel evidence'
    if obs['issues']:
        return 'Unclear vowel track'
    if not word['reference_confirmed'] or word['reason']:
        return 'Uncertain reference or alignment'
    p = obs['probabilities']
    if not p or policy is None:
        return 'Uncalibrated'
    if not event['lexical_set'] or word['word'] not in policy['validated_words']:
        return 'Unreviewed accent or word'
    allowed = set(event['expected_ipa'])
    if not allowed.intersection(p) or not set(p).difference(allowed):
        return 'Insufficient class coverage'
    top = max(p, key=p.get)
    mass = sum(v for k,v in p.items() if k in allowed)
    event['target_probability'] = mass
    if top != obs['observed_ipa'] or p[top] < policy['min_probability']:
        return 'Conflicting or weak evidence'
    if top in allowed:
        if mass - (1-mass) < policy['margin']:
            return 'Ambiguous target'
        event.update(decision='match', confidence=mass)
    else:
        if p[top] - max(mass, max(v for k,v in p.items() if k!=top)) < policy['margin']:
            return 'Ambiguous alternative'
        row = LEXICAL[event['lexical_set']]
        pair = next((r for r in PROMPTS if word['word'] in (r['word_a'], r['word_b'])
                     and top.rstrip('ː') in (r['ipa_a_us'], r['ipa_b_us'])), None)
        cue = f"Try a {row['tongue_region']} tongue position. Lip shape can be {row['lip_behavior']}."
        if pair:
            cue += f" Practice {pair['word_a']} and {pair['word_b']} in the same phrase."
        event.update(decision='mismatch', confidence=p[top], suggestion=cue)
    return None


def review(report, observations, policy=None):
    events, counts = [], Counter()
    targets = eligible = 0
    for i, word in enumerate(report['words']):
        rows = word.get('alignment', [])
        nuclei = sum(vowel(r['expected']) for r in rows)
        targets += nuclei
        for j, row in enumerate(rows):
            if not (vowel(row['expected']) or vowel(row['observed'])):
                continue
            row['vowel_event'] = len(events)
            obs = observations.get(row['phone_index'])
            key, accepted = variants(word['word'], row['expected'], nuclei==1)
            event = dict(word=word['word'], word_index=i, alignment_index=j,
                         expected_ipa=accepted, observed_ipa=row['observed'], lexical_set=key,
                         edit=row['type'], variant_supported=row['observed'] in accepted,
                         phone_index=row['phone_index'], confidence=None, decision='withheld')
            event['reason'] = assess(event, obs, word, policy)
            if event['decision']!='withheld':
                eligible += 1
                if event['decision']=='mismatch':
                    counts[(key,row['observed'])] += 1
            events.append(event)
    report['vowels'] = dict(status='uncalibrated' if policy is None else 'validation policy supplied',
        observations=list(observations.values()), events=events, aligned_targets=targets,
        assessed=eligible, coverage=eligible/targets if targets else None,
        mismatch_rate=sum(counts.values())/eligible if eligible else None,
        recurring=[dict(lexical_set=k,observed_ipa=p,count=n) for (k,p),n in counts.items() if n>1])
