"""Pinned frequency cutoff for generic nouns; never a prerequisite exemption."""
from functools import lru_cache
from importlib.metadata import version

POLICY = dict(library='wordfreq', version='3.1.1', language='de',
              languages=['de','en'], wordlist='large', top_n=5000, protect_names=True)


@lru_cache(maxsize=2)
def common_words(language='de'):
    if language not in POLICY['languages']:
        raise ValueError('Unsupported vocabulary language: '+language)
    if version(POLICY['library']) != POLICY['version']:
        raise ValueError('Install the pinned tools/requirements-nlp.txt')
    from wordfreq import top_n_list
    return frozenset(top_n_list(language, POLICY['top_n'],
                               wordlist=POLICY['wordlist']))


def is_common_noun(token,language='de'):
    # Frequency lists also contain company/person names. They still need review.
    if token.pos_ != 'NOUN' or getattr(token, 'ent_type_', ''):
        return False
    words = common_words(language)
    return token.text.casefold() in words or token.lemma_.casefold() in words
