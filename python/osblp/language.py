"""Optional pinned, local spaCy discovery. No LLM, network calls or content writes."""
from collections import defaultdict
from functools import lru_cache
from itertools import islice
import re
from .vocabulary import POLICY as VOCABULARY_POLICY, is_common_noun

SPACY_VERSION = '3.8.21'
MODEL = 'de_core_news_sm'
MODEL_VERSION = '3.8.0'
ENGLISH_MODEL = 'en_core_web_sm'
# Every place in a text where a term can start: a whole word or a single symbol.
START = re.compile(r"(?<!\w)(?:\w+|[^\w\s])")


@lru_cache(maxsize=2)
def load_nlp(language='de'):
    import spacy
    if spacy.__version__ != SPACY_VERSION:
        raise ValueError(f'Expected spaCy {SPACY_VERSION}, got {spacy.__version__}')
    spacy.util.fix_random_seed(0)
    if language not in ('de','en'):
        raise ValueError('Unsupported content language: '+language)
    model=MODEL if language=='de' else ENGLISH_MODEL
    nlp = spacy.load(model, disable=['parser'])
    if nlp.meta['version'] != MODEL_VERSION:
        raise ValueError(f'Expected {MODEL} {MODEL_VERSION}')
    return nlp


def block_language(doc, block):
    language=doc['nodes'][block.node_id].get('metadata',{}).get('language','de')
    if language not in ('de','en'):
        raise ValueError('Unsupported content language: '+str(language))
    return language


def parse_texts(nlp, texts, languages=None):
    """Bound memory while routing explicitly marked English nodes to English NLP."""
    if languages is None or not hasattr(nlp,'meta'):
        yield from nlp.pipe(texts,batch_size=64)
        return
    source=iter(zip(texts,languages))
    while batch:=list(islice(source,256)):
        parsed=[None]*len(batch)
        for language in sorted({language for _,language in batch}):
            indexes=[i for i,(_,lang) in enumerate(batch) if lang==language]
            model=nlp if nlp.meta.get('lang')==language else load_nlp(language)
            for i,value in zip(indexes,model.pipe((batch[i][0] for i in indexes),batch_size=64)):
                parsed[i]=value
        yield from parsed


def parsed_aliases(nlp, register):
    terms=sorted(register)
    for model in ([nlp,load_nlp('en')] if hasattr(nlp,'meta') else [nlp]):
        yield from zip(terms,model.pipe(terms,batch_size=64))


def discover(doc, nlp, progress=None, *, backend, enabled):
    vocabulary, blocks, decisions = backend.vocabulary, backend.blocks, backend.decisions
    patterns, matches, visible = backend.patterns, backend.matches, backend.visible
    register = vocabulary(doc)
    items = list(blocks(doc, [], rendered_only=enabled(doc)))
    resolutions, _ = decisions(doc, items)
    indexed = defaultdict(set)
    for term, parsed in parsed_aliases(nlp,register):
        indexed[tuple(t.lemma_.casefold() for t in parsed if not t.is_space)].update(register[term])
    ordinary = doc.get('terminology', {}).get('ordinary_terms', {})
    if not isinstance(ordinary, dict) or any(not isinstance(k,str) or not k.strip()
            or not isinstance(v,str) or not v.strip() for k,v in ordinary.items()):
        raise ValueError('terminology.ordinary_terms must map spellings to review reasons')
    ordinary = {k.casefold() for k in ordinary}
    compiled = patterns(register)
    candidates = {}
    # Offset-preserving masks prevent LaTeX, code and link destinations becoming nouns.
    texts = [re.sub(r'```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`]+`',
                    lambda m:' '*len(m[0]), visible(b.raw)) for b in items]
    languages=[block_language(doc,b) for b in items]
    for index, (block, parsed) in enumerate(zip(items, parse_texts(nlp,texts,languages)),1):
        spans = [(s,e) for s,e,_ in matches(visible(block.raw),compiled)]
        local = [(term, decision) for (uid,field,term),decision in resolutions.items()
                 if uid==block.node_id and field==block.field]
        for term, _ in local:
            spans.extend(m.span() for m in re.finditer(r'(?<!\w)'+re.escape(term)+r'(?!\w)',visible(block.raw)))
        for token in parsed:
            if token.pos_ not in {'NOUN','PROPN'} or not token.is_alpha or len(token.text)<=1 or token.is_stop:
                continue
            start,end=token.idx,token.idx+len(token.text)
            if any(a<=start and end<=b for a,b in spans):
                continue
            if token.text.casefold() in ordinary or token.lemma_.casefold() in ordinary:
                continue
            targets=indexed.get((token.lemma_.casefold(),),set())
            if not targets and is_common_noun(token,block_language(doc,block)):
                continue
            if len(targets)==1 and targets <= block.known_at(start):
                continue
            if targets:
                code='possible_inflected_known_term'
            elif token.ent_type_ or token.pos_=='PROPN':
                code='possible_name'
            else:
                code='unknown_noun'
            key=(code,token.lemma_.casefold())
            row=candidates.setdefault(key,dict(code=code,lemma=key[1],count=0,
                                              definition_ids=sorted(targets),examples=[]))
            row['count']+=1
            if len(row['examples'])<3:
                row['examples'].append(dict(node_id=block.node_id,field=block.field,start=start,
                                            term=token.text,entity_type=token.ent_type_ or None))
        if progress and index%500==0:
            progress(f'NLP: {index}/{len(items)} fields scanned')
    return dict(engine=dict(library='spacy',version=SPACY_VERSION,model=MODEL,
                            model_version=MODEL_VERSION, common_vocabulary=VOCABULARY_POLICY),
                fields_scanned=len(items),
                candidates=[candidates[key] for key in sorted(candidates)])
