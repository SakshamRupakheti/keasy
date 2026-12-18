import unittest
from itertools import product
from functools import lru_cache
import numpy as np

from .acoustic import collapse, prefix_margin
from .evaluate import metrics
from .articulation import annotate, INVENTORIES, PLACES
from .compare import best_variant,compare
from .lexicon import Dictionary,ARPABET
from .features import measure
from .engine import analyze


LEX = Dictionary([
    ('sip',tuple('sɪp')),('ship',tuple('ʃɪp')),('sea',('s','iː')),('see',('s','iː')),
    ('either',('iː','ð','ɚ')),('either',('aɪ','ð','ɚ')),('a',('ə',)),('eye',('aɪ',)),
    ('sipship',tuple('sɪpʃɪp')),('shipsip',tuple('ʃɪpsɪp'))])


def observed(seq):
    return [dict(ipa=p,posterior=.9,uncertain=False,frame_index=i,
                 start_time=i/10,end_time=(i+1)/10) for i,p in enumerate(seq)]


def run_case(seq,word='ship',confirmed=True,flags=None):
    return compare(observed(seq),dict(text=word,confirmed=confirmed),LEX,flags or [])


class Clarity(unittest.TestCase):
    def test_beam_aggregates_ctc_paths(self):
        # aa, a- and -a collapse to a. Only -- yields the empty sequence.
        beam=prefix_margin(np.array([[.4,.6],[.5,.5]]),['blank','a'])
        self.assertEqual(beam['hypotheses'][0]['ipa'],['a'])
        self.assertAlmostEqual(beam['log_margin'],np.log(.8/.2))
        repeated=prefix_margin(np.array([[0.,1.],[1.,0.],[0.,1.]]),['blank','a'])
        self.assertEqual(repeated['hypotheses'][0]['ipa'],['a','a'])

    def test_listener_metrics_on_synthetic_labels(self):
        r=run_case('sɪp')
        r['timeline']={'sampleRate':16000,'sampleCount':16000}
        events=[dict(word=0,position=i,observed=p,start_time=i/10+.01,end_time=(i+1)/10)
                for i,p in enumerate('sɪp')]
        gold=dict(reference='ship',timeline=r['timeline'],variants=[list('ʃɪp')],
                  events=events,listener_words=[['ship'],['sip']])
        m=metrics(r,gold)
        self.assertEqual((m['precision'],m['recall'],m['listener_intelligibility']),(1,1,50))
        self.assertAlmostEqual(m['onset_mae_s'],.01)
        self.assertAlmostEqual(m['posterior_brier'],.01)
        events[0]['observed']='ʃ'
        self.assertEqual(metrics(r,gold)['precision'],0)

    def test_ctc_repeats_blank_and_weak_evidence(self):
        labels=dict(enumerate(['<pad>','<s>','</s>','<unk>','s','f','v']))
        probs=np.eye(len(labels))[[4,4,0,4,0,5]]
        probs[-1]=[.3,0,0,0,.3,.4,0]
        phones=collapse(probs,labels,48000,6000)
        self.assertEqual([p['ipa'] for p in phones],['s','s','f'])
        self.assertEqual(phones[1]['start_sample'],2880)
        self.assertTrue(phones[-1]['uncertain'])
        self.assertAlmostEqual(phones[-1]['alternatives'][0]['probability'],.3)
        self.assertEqual(collapse(probs[2:3],labels,48000,6000),[])

    def test_substitution(self):
        r=run_case('sɪp')
        annotate(r)
        w=r['words'][0]
        self.assertEqual(w['acoustic_candidate'],'sip')
        self.assertEqual(w['agreement_score'],66.67)
        self.assertAlmostEqual(r['per'],1/3)
        change=w['mismatches'][0]
        self.assertEqual((change['expected'],change['observed'],change['start_time']),('ʃ','s',0))
        self.assertIn(['sip','ship'],change['minimal_pairs'])

    def test_deletion_is_not_an_observed_segment(self):
        r=run_case('ʃp')
        gap=r['words'][0]['mismatches'][0]
        self.assertEqual(gap['type'],'deletion')
        self.assertIsNone(gap['start_time'])
        self.assertEqual(gap['neighbor_times'],[.1,.1])
        self.assertIsNone(r['agreement_score'])

    def test_extra_and_repeated_attempts(self):
        for seq in ['ʃʃɪp','ʃɪpʃɪp','ʃɪpt']:
            r=run_case(seq)
            self.assertEqual(r['counts']['insertion'],len(seq)-3)
            self.assertIsNone(r['agreement_score'])
            self.assertEqual(tuple(seq),r['words'][0]['observed_ipa'])
        self.assertEqual(run_case('ʃɪpʃɪp','ship ship')['agreement_score'],100)

    def test_ties_and_boundaries(self):
        self.assertEqual(LEX.nearest(('s','iː'))['candidates'],['sea','see'])
        self.assertEqual(LEX.nearest(('x','x','x'))['candidates'],[])
        self.assertEqual(LEX.nearest(tuple('zɪp'))['distance'],1)
        lattice=LEX.reconstruct(observed('sɪpʃɪpsɪp'))
        self.assertEqual([a['stop'] for a in lattice if a['first']==0],[3,6])
        self.assertTrue(LEX.reconstruct(observed('x'))[0]['unknown'])

    def test_reference_variants_and_weighting(self):
        for seq in [('iː','ð','ɚ'),('aɪ','ð','ɚ')]:
            self.assertEqual(run_case(seq,'either')['agreement_score'],100)
        self.assertEqual(run_case('sɪpə','ship a')['agreement_score'],75)
        self.assertEqual(run_case('sɪpə','ship a')['per'],.25)
        self.assertIsNone(run_case('sɪp','unknown')['per'])
        self.assertIsNone(run_case('sɪp','')['per'])
        self.assertEqual(run_case('sɪp',confirmed=False)['coverage'],0)
        self.assertEqual(run_case('sɪp',flags=['overlap'])['coverage'],0)

    def test_silence_and_background(self):
        self.assertEqual(analyze(np.zeros(16000),dict(timeline={},speech=[]))['phones'],[])
        noise=np.random.default_rng(7).normal(size=16000)
        noise[4000:12000]*=.01
        features=measure(noise,[dict(start=.25,end=.75)])
        self.assertIn('Background level meets or exceeds speech level',features['flags'])
        self.assertEqual(len(features['log_mel'][0]),40)
        self.assertEqual(len(features['mfcc'][0]),13)

    def test_independent_distance_oracle(self):
        @lru_cache(None)
        def distance(a,b):
            if not a or not b:
                return len(a)+len(b)
            if a[0]==b[0]:
                return distance(a[1:],b[1:])
            return 1+min(distance(a[1:],b),distance(a,b[1:]),distance(a[1:],b[1:]))
        sequences=[s for n in range(5) for s in product('ab',repeat=n)]
        for a,b in product(sequences,repeat=2):
            _,score,edits=best_variant(a,[b])
            d=distance(a,b)
            self.assertEqual(sum(op!='match' for op,*_ in edits),d)
            self.assertAlmostEqual(score,100*(1-d/max(len(a),len(b),1)))

    def test_inventory(self):
        self.assertFalse(set(ARPABET.values())-INVENTORIES['en-US'].keys())
        self.assertEqual(PLACES['ʈ'],'retroflex')
        self.assertEqual(PLACES['ʃ'],'postalveolar')
