"""Reference branch and audit trail. No mutation of recognizer outputs."""
from collections import Counter
from .lexicon import tokenize


def matrix(seq, target, initial=None):
    rows = [list(range(len(seq)+1)) if initial is None else initial]
    for expected in target:
        prev = rows[-1]
        row = [prev[0]+1]
        for j, sound in enumerate(seq):
            row.append(min(prev[j]+(expected != sound), row[-1]+1, prev[j+1]+1))
        rows.append(row)
    return rows


def trace(rows, seq, target, j, *, consume_prefix=True):
    edits = []
    i = len(target)
    while i or (consume_prefix and j):
        if i and j and rows[i][j] == rows[i-1][j-1]+(seq[j-1]!=target[i-1]):
            i,j = i-1,j-1
            edits.append(('match' if seq[j]==target[i] else 'substitution',target[i],j))
        elif i and rows[i][j] == rows[i-1][j]+1:
            i -= 1
            edits.append(('deletion', target[i], j))
        else:
            j -= 1
            edits.append(('insertion', None, j))
    return j, list(reversed(edits))


def align(seq, variants):
    # Each word is a fork/join in an edit graph. Keep only the costs at joins.
    joins = [list(range(len(seq)+1))]
    for options in variants:
        costs = [matrix(seq, q, joins[-1])[-1] for q in options]
        joins.append(list(map(min, zip(*costs))))
    end = len(seq)
    bounds = []
    for k in reversed(range(len(variants))):
        starts = set()
        for q in variants[k]:
            rows = matrix(seq,q,joins[k])
            if rows[-1][end] == joins[k+1][end]:
                starts.add(trace(rows,seq,q,end,consume_prefix=k==0)[0])
        start = min(starts)
        bounds.append((start,end,len(starts)>1))
        end = start
    return list(reversed(bounds))


def best_variant(seq, options):
    def score(q):
        table = matrix(seq,q)
        distance = table[-1][-1]
        return distance/max(len(q),len(seq),1), distance, q, table
    loss, distance, q, table = min(map(score, options))
    return q, 100*(1-loss), trace(table,seq,q,len(seq))[1]


def compare(phones, reference, lexicon, flags):
    seq = tuple(p['ipa'] for p in phones)
    words = tokenize(reference['text'])
    variants = [lexicon.by_word.get(w,[]) for w in words]
    confirmed = reference['confirmed']
    out = dict(words=[], agreement_score=None, coverage=0., per=None, counts={},
               reference=reference, acoustic_confidence=None, flags=list(flags))
    unknown = [w for w,v in zip(words,variants) if not v]
    if not words or unknown or not seq:
        out['flags'].append('Missing speech or reference' if not unknown else
                            'No pronunciation for '+', '.join(unknown))
        out['words'] = [dict(word=w,variants=v,reason='Unaligned' if v else 'Unknown word',
                              agreement_score=None) for w,v in zip(words,variants)]
        return out
    if len(seq)*sum(sum(map(len,v)) for v in variants)>3000000:
        out['flags'].append('Too many comparisons. Try a shorter phrase.')
        return out
    total = covered = weighted = expected_count = 0
    counts = Counter()
    for k,(start,end,tied) in enumerate(align(seq,variants)):
        sub = seq[start:end]
        q, agreement, edits = best_variant(sub,variants[k])
        n = max(len(q),len(sub),1)
        total += n
        expected_count += len(q)
        rows, reasons = [], []
        if not confirmed:
            reasons.append('Target unconfirmed')
        if flags:
            reasons.append('Review recording quality')
        if tied:
            reasons.append('Ambiguous word boundary')
        if not sub:
            reasons.append('No observed sound')
        if any(p['uncertain'] for p in phones[start:end]):
            reasons.append('Weak or unsupported emission')
        for op, target, index in edits:
            pos = start+index
            counts[op] += 1
            event = phones[pos] if op!='deletion' else None
            if op=='insertion':
                # An extra phone can be a repeated attempt, including a whole extra word.
                reasons.append('Extra sound or retry')
            detail = dict(type=op, expected=target, observed=event['ipa'] if event else None,
                          phone_index=pos if event else None,
                          start_time=event['start_time'] if event else None,
                          end_time=event['end_time'] if event else None)
            if event:
                detail.update(frame_index=event['frame_index'], posterior=event['posterior'])
            else:
                left = phones[pos-1]['end_time'] if pos else None
                right = phones[pos]['start_time'] if pos<len(phones) else None
                detail['neighbor_times'] = [left,right]
                reasons.append('Missing emission')
            rows.append(detail)
        # No inferred penalty for stuttering, word restarts or extra material.
        nearest = lexicon.nearest(sub) if sub else dict(distance=None,candidates=[])
        candidates = nearest['candidates']
        if not reasons:
            weighted += agreement*n
            covered += n
        out['words'].append(dict(word=words[k], expected_ipa=q, variants=variants[k],
            observed_ipa=sub, acoustic_candidate=candidates[0] if len(candidates)==1 and nearest['distance']==0 else None,
            **nearest, reference_confirmed=confirmed, acoustic_confidence=None,
            mean_posterior=sum(p['posterior'] for p in phones[start:end])/len(sub) if sub else None,
            agreement_score=round(agreement,2) if not reasons else None,
            alignment_agreement=round(agreement,2), reason=', '.join(dict.fromkeys(reasons)),
            alignment=rows, mismatches=[r for r in rows if r['type']!='match']))
    out.update(counts=dict(counts), per=(len(seq)+counts['deletion']-counts['match'])/expected_count if expected_count else None,
               coverage=round(100*covered/total,2), covered_weight=covered, total_weight=total,
               agreement_score=round(weighted/covered,2) if covered else None)
    return out
