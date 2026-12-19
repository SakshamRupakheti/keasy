import json
import unittest
from unittest.mock import patch
import numpy as np
from .vowel_acoustics import extract, source_filter, tube_hz, video_frame, voiced_span
from .vowel_model import Classifier, features, metrics, speaker_profile
from .vowels import PROMPTS, LEXICAL, review, table, variants
from .engine import analyze
from .lexicon import Dictionary
from .compare import compare


def token(i, speaker='a', recording='base'):
    return dict(ipa=['i','ɪ','æ'][int(i)%3], speaker=speaker, recording=recording,
                issues=[], license='synthetic test vector', segment=dict(duration_ms=120,
                formants_hz=[[310+i*100+t, 2250-i*100+t, 3000+i*30+t] for t in (0,20,40)]))


def sample(word='sheep', seq='ʃɪp', confirmed=True, policy=None):
    phones = [dict(ipa=p, uncertain=False, start_time=i/10, end_time=(i+1)/10,
                   frame_index=i, posterior=.95) for i,p in enumerate(seq)]
    lex = Dictionary([(word,('ʃ','iː','p'))])
    result = compare(phones, dict(text=word, confirmed=confirmed), lex, [])
    obs = {i:dict(observed_ipa='ɪ',segment=token(1)['segment'],issues=[],
                  probabilities={'i':.01,'ɪ':.99}) for i,p in enumerate(seq) if p=='ɪ'}
    review(result,obs,policy)
    return result['vowels']


class VowelTests(unittest.TestCase):
    def test_pack(self):
        self.assertEqual([len(table(name)) for name in ('american_h95_table_v','british_d97_table_2',
            'hindi_yadav_exploratory','sources','south_asian_ipa_inventory','devanagari_crosswalk')],
            [36,22,20,17,44,13])
        self.assertEqual((len(PROMPTS),len(LEXICAL)), (24,22))
        for pair in PROMPTS:
            for side,key in zip('ab',pair['contrast'].split('/')):
                ipa = pair['ipa_'+side+'_us']
                k,accepted = variants(pair['word_'+side],ipa,True)
                self.assertEqual(k,key)
                self.assertIn(ipa,accepted)
                self.assertTrue(set(LEXICAL[k]['southern_british_reference'].split('~')) <= set(accepted))

    def test_variation(self):
        for word,ref,other in [('cot','ɑː','ɔ'),('caught','ɔː','ɑ'),('pen','ɛ','ɪ'),
                               ('cup','ʌ','ʊ'),('go','oʊ','əʊ')]:
            self.assertIn(other,variants(word,ref,True)[1])
        self.assertNotIn('ɪ',variants('bed','ɛ',True)[1])
        self.assertNotIn('ɪ',variants('pen','ɛ',False)[1])

    def test_source_and_video(self):
        self.assertAlmostEqual(tube_hz(2),3*tube_hz(1))
        self.assertEqual(source_filter([2j],[3],[1j])[0],-6)
        xy=((0,0),(2,0),(2,1),(0,1))
        frame=video_frame(.5,dict(sampleRate=48000,sampleCount=48000),xy,2,xy[:2],xy,
                          xy[1:3],(xy[0],xy[3]))
        self.assertEqual((frame['sample'],frame['width'],frame['aperture']), (24000,1,.5))

    def test_timing(self):
        p=dict(ipa='i',window=[.05,.25], start_time=.12,end_time=.145,
               uncertain=False, posterior=.9, alternatives=[])
        t=np.arange(4800)/16000
        pcm=sum(np.sin(2*np.pi*k*125*t)/k for k in range(1,35))*.2
        clock=dict(sampleRate=44100,sampleCount=13230)
        item=extract(pcm,[p],clock,[])[0]
        s=item['segment']
        self.assertTrue(.05<=s['start_time']<s['end_time']<=.25)
        self.assertEqual(s['start_time'],s['start_sample']/44100)
        self.assertAlmostEqual(s['f0_hz'][1],125,delta=3)
        self.assertEqual(len(s['formants_hz']),3)
        self.assertIsNone(item['video'])
        self.assertIsNone(item['probabilities'])
        json.dumps(item,allow_nan=False)
        for sound in (pcm*0, np.random.default_rng(10).normal(size=len(t))):
            obs=extract(sound,[p],clock,['interference'])[0]
            self.assertTrue(obs['issues'])
            self.assertIsNone(obs['probabilities'])
        with patch('clarity.vowel_acoustics.tracks',side_effect=ImportError):
            self.assertIsNone(extract(pcm,[p],clock,[])[0]['segment'])

    def test_no_bridging(self):
        times=np.arange(0,.2,.005)
        pitch=np.where((times>.08)&(times<.15),0,120)
        p=dict(window=[0,.2],start_time=.05,end_time=.075)
        self.assertLess(voiced_span(p,times,pitch)[1],.09)
        p.update(start_time=.1,end_time=.12)
        self.assertIsNone(voiced_span(p,times,pitch))

    def test_deletion_insertion_and_abstention(self):
        e=sample(seq='ʃp')['events'][0]
        self.assertEqual((e['edit'],e['phone_index'],e['decision']),('deletion',None,'withheld'))
        repeat=sample(seq='ʃɪɪp')
        self.assertIn('insertion',[e['edit'] for e in repeat['events']])
        self.assertEqual(repeat['assessed'],0)
        self.assertIsNone(sample()['mismatch_rate'])
        self.assertIsNone(analyze(np.zeros(1024),dict(timeline={},speech=[]))['vowels']['coverage'])

    def test_synthetic_policy_only(self):
        policy=dict(validated_words={'sheep'},margin=.3,min_probability=.8)
        for confirmed in (False,True):
            e=sample(confirmed=confirmed,policy=policy)['events'][0]
            self.assertEqual(e['decision'],'mismatch' if confirmed else 'withheld')
            if confirmed:
                self.assertIn('ship and sheep',e['suggestion'])
                self.assertAlmostEqual(e['target_probability'],.01)
        self.assertEqual(sample(policy=dict(policy,margin=.999))['assessed'],0)

    def test_individual_profiles_and_calibration(self):
        def profile(s):
            return speaker_profile([token(i,s) for i in range(3)])
        def data(s):
            return [dict(token(i,s,str(i)),profile=profile(s)) for i in (0,.05,1,1.05)]
        model=Classifier(data('a'),data('b'),.1)
        s=token(1)['segment']
        self.assertEqual(len(features(s,profile('c'))),13)
        p=model.predict(s,profile('c'))
        self.assertAlmostEqual(sum(p.values()),1)
        self.assertEqual(p,model.predict(dict(s,duration_ms=500),profile('c')))
        with self.assertRaises(ValueError):
            model.predict(s,profile('a'))
        with self.assertRaises(ValueError):
            Classifier(data('a'),data('a'),.1)
        with self.assertRaises(ValueError):
            speaker_profile([token(0)]*4)

    def test_metrics(self):
        self.assertIsNone(metrics([])['brier'])
        m=metrics([dict(gold_ipa='i',predicted_ipa='i',probabilities={'i':.8,'ɪ':.2},
                        decision='mismatch',gold_mismatch=True),
                   dict(decision='withheld',gold_mismatch=True)])
        self.assertAlmostEqual(m['brier'],.08)
        self.assertAlmostEqual(m['ece_10'],.2)
        self.assertEqual((m['precision'],m['recall'],m['coverage']), (1,.5,.5))
