"""Broad English practice targets. Language-specific tables are never pooled."""
SOURCES = ["https://www.seeingspeech.ac.uk/ipa-charts/",
           "https://www.internationalphoneticassociation.org/content/ipa-chart"]
# Place, manner, tongue, lips, airflow, voiced member, practice examples and contrasts.
SERIES = [
 ("bilabial","stop","Let your tongue rest.","Close both lips.",
  "Hold air briefly, then release.", "p b", "pin park paper|bin book baby","pin bin"),
 ("alveolar","stop","Touch the ridge behind your top teeth with your tongue tip.","Relax your lips.",
  "Build a little pressure, then release.", "t d","tie ten tea|die day deep","tie die"),
 ("velar","stop","Lift the back of your tongue to the soft palate.","Let your lips follow the vowel.",
  "Release the closure in one motion.","k ɡ","coat key cup|goat gate go","coat goat"),
 ("labiodental","fricative","Keep your tongue relaxed.","Rest your top teeth on your lower lip.",
  "Let air pass through the narrow gap.","f v","fan fine leaf|van vine leave","fan van"),
 ("dental","fricative","Bring the tip of your tongue lightly against your upper teeth.","Keep lips apart.",
  "Send a steady stream of air past the tip.","θ ð","thigh thin bath|thy this bathe","thigh thy"),
 ("alveolar","fricative","Bring your tongue blade close to the ridge behind the upper teeth.","Keep your lips relaxed.",
  "Direct air through a narrow groove.","s z","sip see sun|zip zoo buzz","sip zip"),
 ("postalveolar","fricative","Raise the tongue blade just behind the ridge, slightly farther back than for /s/.","Round your lips slightly.",
  "Keep a narrow channel for continuous air.","ʃ ʒ","ship sheep shoe|measure vision beige","leash liege"),
 ("postalveolar","affricate","Close just behind the ridge with your tongue blade.","Round your lips slightly.",
  "Release into a short hiss.","tʃ dʒ","cheap chin watch|jeep jam judge","cheap jeep"),
 ("bilabial","nasal","Rest your tongue.","Close your lips.","Let the hum pass through your nose.","m","map moon hum","map nap"),
 ("alveolar","nasal","Put your tongue tip on the ridge behind the teeth.","Keep lips open.","Let air pass through your nose.","n","nap nose ten","nap map"),
 ("velar","nasal","Raise the back of your tongue to the soft palate.","Keep lips open.","Hum through your nose without adding a stop.","ŋ","sing ring long","sing sin"),
 ("alveolar","lateral","Touch the ridge with your tongue tip.","Keep lips relaxed.","Let air pass at the sides.","l","light lake lip","light right"),
 ("postalveolar","approximant","Draw your tongue slightly back without touching the roof.","Let lips round gently.","Keep air flowing freely.","ɹ","right road red","right light"),
 ("palatal","glide","Move the middle of your tongue toward the hard palate.","Let the lips follow the vowel.","Glide into the vowel.","j","yes yard young","yet wet"),
 ("labial-velar","glide","Raise the back of your tongue without closing.","Round both lips.","Glide into the vowel.","w","wet win wait","wet yet"),
 ("glottal","fricative","Prepare your tongue for the following vowel.","Shape the next vowel.","Let a light breath flow through an open throat.","h","hat heat home","hat at"),
]
VOWELS = """iː|high front|spread|seat see leaf|seat sit
i|high front|spread|happy city coffee|happy happier
ɪ|near-high front|relaxed|sit ship fish|sit seat
ɛ|mid front|relaxed|bed ten red|bed bad
æ|low front|spread|bad cat map|bad bed
ʌ|central, slightly open|relaxed|cup sun luck|cup cap
ə|central and relaxed|relaxed|about sofa away|sofa so
ɚ|central, slightly drawn back|relaxed|butter letter teacher|butter butt
ɜː|central with the tongue drawn back|relaxed|bird word turn|bird bed
ɑː|low back|open|cot hot palm|cot cut
ɔː|mid-low back|rounded|caught law thought|caught coat
ʊ|near-high back|slightly rounded|foot book full|full fool
uː|high back|rounded|food two pool|pool pull
eɪ|mid front toward high front|spread|day late rain|late let
aɪ|low toward high front|relaxed|my time ride|ride red
aʊ|low toward high back|increasingly rounded|now loud town|town tone
ɔɪ|mid back toward high front|rounded then relaxed|boy coin choice|boy buy
oʊ|mid back toward high back|rounded|go coat road|coat cut"""


def build():
    records = {}
    for place,manner,tongue,lips,air,symbols,examples,pair in SERIES:
        for i,p in enumerate(symbols.split()):
            records[p] = dict(place=place,manner=manner,tongue=tongue,lips=lips,
                              airflow=air,voiced=i==1 or manner in ('nasal','glide','lateral','approximant'),
                              practice_words=examples.split('|')[i].split(),minimal_pairs=[pair.split()])
    for line in VOWELS.splitlines():
        p,position,lips,examples,pair = line.split('|')
        records[p] = dict(place='vowel',manner='vowel',tongue=f'Keep your tongue {position}.',
                          lips=f'Keep the lips {lips}.',airflow='Keep the airflow open.',
                          voiced=True,practice_words=examples.split(),
                          minimal_pairs=[] if p in ('i','ə','ɚ') else [pair.split()])
    records['ʃ']['minimal_pairs'] = [['sip','ship'],['see','she']]
    for p,r in records.items():
        manner = r['manner']
        r.update(ipa=p,language='en-US',references=SOURCES,
                 aspiration='Often aspirated at a stressed syllable onset' if p in ('p','t','k') else 'Context dependent',
                 features={'stop':['vot_seconds','centroid_hz'],'fricative':['frication_seconds','centroid_hz','bandwidth_hz'],
                           'affricate':['frication_seconds','centroid_hz']}.get(manner,['formants_hz','f0_hz'])+['voicing_probability'],
                 confused_with=[q for q,s in records.items() if q!=p and s['place']==r['place'] and s['manner']==manner][:3])
        r['instruction']=' '.join([r['tongue'],r['lips'],r['airflow'],
                                    'Add voice.' if r['voiced'] else 'Try it without a vocal buzz.'])
    for p,q in [('ʃ','s'),('l','ɹ'),('θ','f'),('ɪ','iː'),('ʊ','uː'),('ŋ','n'),('m','n'),('j','w'),('h','f')]:
        for a,b in ((p,q),(q,p)):
            records[a]['confused_with'] = list(dict.fromkeys([b]+records[a]['confused_with']))
    for p in ('ɔːɹ','ɑːɹ','ɛɹ','ɪɹ','ʊɹ','əl'):
        lead, tail = records[p[:-1]], records[p[-1]]
        records[p] = dict(lead,ipa=p,instruction=lead['instruction']+' Then '+tail['tongue'].lower(),
                          practice_words={'ɔːɹ':['four','more'],'ɑːɹ':['car','star'],'ɛɹ':['air','pair'],
                                          'ɪɹ':['ear','near'],'ʊɹ':['tour','poor'],'əl':['little','bottle']}[p],
                          minimal_pairs=[])
    return records


INVENTORIES = {'en-US':build()}
# Observed place labels only. No scoring or cross-language cues.
PLACES = {p:r['place'] for p,r in INVENTORIES['en-US'].items()}
PLACES.update(dict.fromkeys(['ʈ','ɖ','ʂ','ɳ','ɽ','ɻ'],'retroflex'))
PLACES.update(dict.fromkeys(['ɐ','ɑ','ɔ','u','o','e','ɒ'],'vowel'))


def annotate(report):
    targets = set()
    for word in report['words']:
        for diff in word.get('mismatches',[]):
            p = diff['expected']
            diff.update(expected_place=PLACES.get(p),observed_place=PLACES.get(diff['observed']))
            if p and 'vowel_event' not in diff:
                targets.add(p)
                cue = INVENTORIES['en-US'][p]
                diff.update(practice_words=cue['practice_words'],minimal_pairs=cue['minimal_pairs'])
    report['targets'] = {p:INVENTORIES['en-US'][p] for p in sorted(targets)}
