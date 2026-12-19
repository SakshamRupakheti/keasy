"""English dictionary, indexed independently of any prompt or transcript."""
from collections import defaultdict
from pathlib import Path
import re

DICTIONARY = Path(__file__).resolve().parents[1] / 'data/clarity/cmudict.dict'
ARPABET = dict(zip(
    'AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(),
    'ɑː æ ʌ ɔː aʊ aɪ b tʃ d ð ɛ ɜː eɪ f ɡ h ɪ iː dʒ k l m n ŋ oʊ ɔɪ p ɹ s ʃ t θ ʊ uː v w j z ʒ'.split(),
    strict=True))
WEAK = {'AH0': 'ə', 'ER0': 'ɚ', 'IY0': 'i'}


def entries():
    with DICTIONARY.open(encoding="utf8") as f:
        for line in f:
            word, *codes = line.partition('#')[0].split()
            name = word.split('(')[0]
            seq = tuple(WEAK.get(c) or ARPABET[c.rstrip('012')] for c in codes)
            yield name, seq
            # Some CTC classes encode two IPA units in a single emission.
            # Index the equivalent dictionary tokenization, never edit observations.
            for i in range(len(seq)-1):
                combined = seq[i]+seq[i+1]
                if combined in ('ɔːɹ','ɑːɹ','ɛɹ','ɪɹ','ʊɹ','əl'):
                    yield name, seq[:i]+(combined,)+seq[i+2:]


def tokenize(text):
    # Keep unsupported scripts and numbers visible as unknown targets.
    return re.findall(r"[\w]+(?:'[\w]+)*", text.lower().replace("’", "'"))


class Dictionary:
    def __init__(self, rows):
        self.by_sound = defaultdict(list)
        self.by_word = defaultdict(list)
        for word, phones in rows:
            if phones not in self.by_word[word]:
                self.by_word[word].append(phones)
                self.by_sound[phones].append(word)
        self.limit = max(map(len, self.by_sound))
        self.alphabet = sorted({p for seq in self.by_sound for p in seq})

    def nearest(self, seq):
        """All exact ties, otherwise all minimum-distance ties within one edit."""
        if seq in self.by_sound:
            return dict(distance=0, candidates=sorted(self.by_sound[seq]))
        matches = set()
        for i in range(len(seq)+1):
            left, right = seq[:i], seq[i:]
            matches.update(self.by_sound.get(left+right[1:], ()))
            for p in self.alphabet:
                matches.update(self.by_sound.get(left+(p,)+right, ()))
                matches.update(self.by_sound.get(left+(p,)+right[1:], ()))
        return dict(distance=1 if matches else None, candidates=sorted(matches))

    def reconstruct(self, phones):
        # Exact lexicon lattice with explicit unknown arcs. Minimise unmatched
        # phones, then word count; preserve all equal-cost boundary choices.
        seq = tuple(p["ipa"] for p in phones)
        n = len(seq)
        costs, choices = [(0, 0)]*(n+1), [[] for _ in range(n)]
        for i in reversed(range(n)):
            possible = [(costs[i+1][0]+1, costs[i+1][1]+1, i+1)]
            for j in range(i+1, min(n, i+self.limit)+1):
                if seq[i:j] in self.by_sound:
                    possible.append((costs[j][0], costs[j][1]+1, j))
            costs[i] = min(possible)[:2]
            choices[i] = sorted({j for a,b,j in possible if (a,b) == costs[i]})
        arcs = []
        reachable = {0}
        for i in range(n):
            if i not in reachable:
                continue
            for j in choices[i]:
                reachable.add(j)
                exact = self.by_sound.get(seq[i:j], [])
                arcs.append(dict(first=i, stop=j, candidates=exact, unknown=not exact,
                                 start_time=phones[i]["start_time"], end_time=phones[j-1]["end_time"],
                                 mean_posterior=sum(p["posterior"] for p in phones[i:j])/(j-i)))
        return arcs
