"""Download the pinned CMUdict data and retain its accompanying copyright notice."""
import hashlib
from urllib.request import urlopen
from .lexicon import DICTIONARY

BASE = 'https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/'
SHA = '81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22'


def download():
    DICTIONARY.parent.mkdir(parents=True,exist_ok=True)
    for name in ['LICENSE', 'cmudict.dict']:
        path = DICTIONARY.with_name(name)
        if path.exists():
            data=path.read_bytes()
        else:
            with urlopen(BASE+name,timeout=60) as res:
                data=res.read()
        if name=='cmudict.dict' and hashlib.sha256(data).hexdigest()!=SHA:
            raise ValueError('CMUdict hash mismatch')
        if not path.exists():
            path.write_bytes(data)
    print('Verified local pronunciation dictionary.')


if __name__=='__main__':
    download()
