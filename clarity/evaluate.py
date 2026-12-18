"""Offline comparison with independently annotated, occurrence-indexed events."""
import json
from pathlib import Path
import sys
from statistics import mean


def ratio(a,b):
    return a/b if b else None


def metrics(report, gold):
    if gold['reference'] != report['reference']['text'] or gold['timeline'] != report['timeline']:
        raise ValueError('Different target or timeline')
    # Annotators index expected phones within the selected pronunciation of each
    # word. Multiple insertions at one site retain an occurrence ordinal.
    predictions = {}
    for i,word in enumerate(report['words']):
        if list(word.get('expected_ipa',())) != gold['variants'][i]:
            raise ValueError('Reference variants differ')
        position = insertion = 0
        for event in word['alignment']:
            extra = event['type']=='insertion'
            predictions[i,position,insertion if extra else -1] = event
            if extra:
                insertion += 1
            else:
                position += 1
                insertion = 0
    if len(gold['variants'])!=len(report['words']):
        raise ValueError('Word count differs')
    labels = {(r['word'],r['position'],r.get('insertion',-1)):r for r in gold['events']}
    if len(labels)!=len(gold['events']):
        raise ValueError('Duplicate gold event')
    if any(key not in labels for key in predictions if key[-1]==-1):
        raise ValueError('Annotate each expected phone or explicitly mark it uncertain')
    def differences(events):
        return {(key,event['observed']) for key,event in events.items()
                if not labels.get(key,{}).get('uncertain') and
                (key[-1]>=0 or event['observed']!=gold['variants'][key[0]][key[1]])}
    found, actual = differences(predictions), differences(labels)
    tp = len(found & actual)
    onset, offset, brier = [], [], []
    for key,event in predictions.items():
        ref = labels.get(key)
        if not ref or ref.get('uncertain') or event['observed'] is None:
            continue
        correct = event['observed']==ref['observed']
        brier.append((event['posterior']-int(correct))**2)
        if correct and ref.get('start_time') is not None and ref.get('end_time') is not None:
            onset.append(abs(event['start_time']-ref['start_time']))
            offset.append(abs(event['end_time']-ref['end_time']))
    votes = gold.get('listener_words',[])
    if any(len(v)!=len(report['words']) for v in votes):
        raise ValueError('Align listener responses by word occurrence, using null for missed words')
    hits = sum(str(a or '').casefold()==word['word'].casefold() for v in votes
               for a,word in zip(v,report['words']))
    return dict(precision=ratio(tp,len(found)),recall=ratio(tp,len(actual)),
                onset_mae_s=mean(onset) if onset else None,offset_mae_s=mean(offset) if offset else None,
                timed_pairs=len(onset),posterior_brier=mean(brier) if brier else None,
                calibrated_pairs=len(brier),listeners=len(votes),
                listener_intelligibility=ratio(100*hits,len(votes)*len(report['words'])))


if __name__=='__main__':
    report,gold = [json.loads(Path(p).read_text(encoding='utf8')) for p in sys.argv[1:]]
    print(json.dumps(metrics(report.get('clarity',report),gold),indent=2))
