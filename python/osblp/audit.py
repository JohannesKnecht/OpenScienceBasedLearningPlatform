"""Occurrence-based prerequisite audit with an injected curriculum reader."""
from collections import defaultdict
import hashlib
import json
import re
from .language import block_language, parse_texts, parsed_aliases
from .vocabulary import is_common_noun

# Exact task verbs, only at the start of a sentence/list item. This corrects
# noun mistags in imperative task prompts; known aliases/links always take priority.
TASK_VERBS = frozenset('bestimme berechne wähle ermittle begründe vergleiche nenne zeige ordne prüfe erkläre gib finde skizziere determine calculate choose select identify assign compare explain justify find compute'.split())

def task_verb(text, token):
    if token.text.casefold() not in TASK_VERBS:
        return False
    # German spaCy sometimes tags imperatives as person names. Do not trust POS
    # alone: require an object determiner/number, and never suppress an ORG.
    # Thus 'Bestimme den Wert' is a task; 'Berechne AG verkauft'/'Finde entwickelt'
    # remain candidates, even though their first word looks like an imperative.
    if getattr(token,'ent_type_','')=='ORG' or not re.match(
            r'\s+(?:(?:den|die|das|einen|eine|ein|dem|der|diese|diesen|dieses|folgende|folgenden|jeweils|alle|beide|the|a|an|each|both|all|using)\b|\d|[$`]|[A-Za-z]\w*\s*=)',
            text[token.idx+len(token.text):],re.I):
        return False
    prefix=text[:token.idx]
    return not prefix.strip() or bool(re.search(r'(?:[.!?:\n]|[-–•])[ \t]*$',prefix))

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
        separators=(',', ':'), default=lambda x: sorted(x)).encode()).hexdigest()

def mask(raw, visible):
    text=visible(raw)
    # Announcing headings and UI labels are not operative prerequisite uses.
    # Equations/code still need the separate manual notation/procedure audit.
    for m in re.finditer(r'(?m)^[ \t]*#{1,6}[^\n]*|<summary\b[^>]*>[\s\S]*?</summary\s*>|```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`]+`|'
                        r'\*\*(?:Antwort|Lösung|Aufgabe|Ergebnis|Answer|Solution|Explanation|Exercise|Task|Result):?\*\*:?',raw):
        text=text[:m.start()]+' '*(m.end()-m.start())+text[m.end():]
    return text

def ancestors(doc,uid):
    found,pending=set(),list(doc['nodes'][uid]['prerequisites'])
    while pending:
        item=pending.pop()
        if item not in found:
            found.add(item)
            pending.extend(doc['nodes'][item]['prerequisites'])
    return found

def occurrence(block,start,end,targets=(),explicit=False,lemma=None,*,visible):
    text=visible(block.raw);term=text[start:end];source_hash=digest(block.raw)
    # Engine changes stale the report, not a decision on an unchanged occurrence.
    # Changing the source, offset, definition mapping or explicit-link role still invalidates it.
    return dict(candidate_id=digest(['occurrence-v2',block.node_id,block.field,source_hash,start,end,term,sorted(targets),explicit]),
        field=block.field,start=start,end=end,term=term,lemma=lemma,field_sha256=source_hash,
        definition_ids=sorted(targets),explicit_link=explicit,
        context=text[max(0,start-65):end+90].strip())

def resolve(doc,block,row,decision):
    known=block.known_at(row['start']);targets=set(row['definition_ids'])
    if decision is not None:
        kind=decision.get('kind')
        allowed={'candidate_id','kind','reason'}
        allowed|={'definition_id'} if kind=='definition' else {'lesson_id'} if kind=='lesson' else {'assumption'} if kind=='external' else set()
        if set(decision)-allowed or not isinstance(decision.get('reason'),str) or not decision['reason'].strip():
            return 'invalid','Decision needs exact fields and a nonempty reason'
        if kind in ('definition','lesson','external'):
            field={'definition':'definition_id','lesson':'lesson_id','external':'assumption'}[kind]
            if not isinstance(decision.get(field),str) or not decision[field]:
                return 'invalid','Decision target must be a nonempty identifier'
        if kind=='ignore':
            if row['explicit_link']:
                return 'invalid','An explicit Definition link cannot be ignored'
            return 'ignored',decision['reason']
        if kind=='definition':
            target=decision.get('definition_id')
            if row['explicit_link'] and target not in targets:
                return 'invalid','Decision contradicts explicit Definition link'
            if target in known and target in doc['nodes'] and doc['nodes'][target]['type']=='definition':
                return 'provided','Definition introduced before this occurrence'
            return 'unresolved','Definition missing or not introduced before this occurrence'
        if kind=='lesson':
            target=decision.get('lesson_id')
            if row['explicit_link']:
                return 'invalid','Explicit Definition link needs its Definition'
            if target in ancestors(doc,block.node_id) and doc['nodes'][target]['type']=='lesson':
                return 'provided','Existing prerequisite; actual learner evidence is separately required'
            return 'unresolved','Lesson is not an existing prerequisite'
        if kind=='external':
            if row['explicit_link']:
                return 'invalid','Explicit Definition link needs its Definition'
            if decision.get('assumption') in doc.get('external_assumptions',[]):
                return 'provided','Declared external assumption: '+decision['assumption']
            return 'invalid','External assumption is not declared'
        return 'invalid','Unknown decision kind'
    if len(targets)==1 and targets<=known:
        return 'provided','Unique known Definition introduced before this occurrence'
    return 'unresolved','Map to available knowledge or explicitly ignore with a reason'

def decision_entries(entries):
    """Batch only explicit occurrence IDs; never infer a term-wide exemption."""
    result,errors=[],[]
    if not isinstance(entries,list):
        return [],['prerequisite_decisions must be a list']
    for d in entries:
        if not isinstance(d,dict):
            errors.append('Malformed prerequisite decision');continue
        if 'candidate_ids' in d:
            ids=d['candidate_ids']
            if ('candidate_id' in d or not isinstance(ids,list) or not ids
                    or any(not isinstance(x,str) or not x for x in ids)):
                errors.append('Batch decision needs a nonempty list of explicit candidate_ids');continue
            if len(set(ids))!=len(ids):
                errors.append('Duplicate candidate ID within batch decision')
            result.extend({k:v for k,v in d.items() if k!='candidate_ids'}|{'candidate_id':cid} for cid in ids)
        elif isinstance(d.get('candidate_id'),str):
            result.append(d)
        else:
            errors.append('Malformed prerequisite decision')
    return result,errors

def candidate_groups(rows):
    groups={}
    for row in rows:
        key=(tuple(row['definition_ids']), '' if row['definition_ids'] else (row.get('lemma') or row['term']).casefold())
        group=groups.setdefault(key,{'term':row['term'],'definition_ids':row['definition_ids'],'count':0,'examples':[]})
        group['count']+=1
        if len(group['examples'])<3:
            group['examples'].append({k:row[k] for k in ('candidate_id','field','context')})
    return sorted(groups.values(),key=lambda g:(-g['count'],g['term']))

def analyze(doc,nlp,only=None,progress=None,*,backend):
    vocabulary, patterns, matches = backend.vocabulary, backend.patterns, backend.matches
    blocks, LINK = backend.blocks, backend.LINK
    case_sensitive_alias, visible = backend.case_sensitive_alias, backend.visible
    register=vocabulary(doc);indexed=defaultdict(set)
    for term,parsed in parsed_aliases(nlp,register):
        # The lexical matcher enforces case on short acronyms/variables.
        # A lowercased lemma must not bypass that protection (e.g. AT vs at).
        if case_sensitive_alias(term.strip()):
            continue
        indexed[tuple(t.lemma_.casefold() for t in parsed if not t.is_space)].update(register[term])
    compiled=patterns(register);diagnostics=[]
    items=[b for b in blocks(doc,diagnostics,rendered_only=True,only=only) if not b.preview]
    output={u:{'candidates':[],'errors':[]} for u in doc['nodes'] if only is None or u in only}
    decisions,seen={},set()
    for uid in output:
        entries,errors=decision_entries(doc['nodes'][uid].get('prerequisite_decisions',[]))
        output[uid]['errors'].extend(errors)
        for d in entries:
            if not isinstance(d,dict) or not isinstance(d.get('candidate_id'),str):
                output[uid]['errors'].append('Malformed prerequisite decision')
                continue
            key=(uid,d['candidate_id'])
            if key in decisions:
                output[uid]['errors'].append('Duplicate candidate decision: '+d['candidate_id'])
            decisions[key]=d
    lengths=sorted({len(k) for k in indexed if k},reverse=True)
    introductions=defaultdict(set)
    for uid,node in doc['nodes'].items():
        for p in node.get('knowledge_points',[]):
            for target in p['introduces']:
                introductions[target].add(uid)
    languages=[block_language(doc,b) for b in items]
    for number,(block,parsed) in enumerate(zip(items,parse_texts(nlp,(mask(b.raw,visible) for b in items),languages)),1):
        text=mask(block.raw,visible);rows=[];spans=[]
        def add(start,end,targets=(),explicit=False,lemma=None):
            if any(a<=start and end<=b for a,b in spans):
                return
            spans.append((start,end))
            rows.append(occurrence(block,start,end,targets,explicit,lemma,visible=visible))
        for m in LINK.finditer(block.raw):
            if m[2].startswith('kg:'):
                target=m[2][3:].split('#')[0]
                if target in doc['nodes'] and doc['nodes'][target]['type']=='definition' and text[m.start(1):m.end(1)].strip():
                    add(m.start(1),m.end(1),{target},True)
        for start,end,targets in matches(text,compiled):
            add(start,end,targets)
        tokens=[t for t in parsed if not t.is_space]
        for i,token in enumerate(tokens):
            for size in lengths:
                segment=tokens[i:i+size]
                if len(segment)!=size:
                    continue
                key=tuple(t.lemma_.casefold() for t in segment)
                if key in indexed:
                    add(token.idx,segment[-1].idx+len(segment[-1].text),indexed[key],lemma=' '.join(key))
                    break
            if (token.pos_ in {'NOUN','PROPN'} and token.is_alpha and len(token.text)>1
                    and not token.is_stop and not task_verb(visible(block.raw),token)
                    and (token.text.casefold() in TASK_VERBS or not is_common_noun(token,block_language(doc,block)))):
                add(token.idx,token.idx+len(token.text),lemma=token.lemma_.casefold())
        for row in sorted(rows,key=lambda x:(x['start'],x['end'])):
            key=(block.node_id,row['candidate_id']);decision=decisions.get(key)
            if decision is not None:
                seen.add(key)
            row['status'],row['resolution']=resolve(doc,block,row,decision)
            row['proposed_lesson_ids']=sorted(set().union(*(introductions[t] for t in row['definition_ids'])))
            if decision is not None:
                row['decision']=decision
            output[block.node_id]['candidates'].append(row)
        if progress and number%500==0:
            progress(f'Prerequisites: {number}/{len(items)} fields scanned')
    for uid,cid in decisions.keys()-seen:
        output[uid]['errors'].append('Stale or unknown candidate decision: '+cid)
    for d in diagnostics:
        if d['node_id'] in output:
            output[d['node_id']]['errors'].append(d['code']+': '+d.get('field',''))
    return output

