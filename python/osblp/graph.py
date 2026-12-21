"""Ordered study graphs and explicit prerequisite checks."""
import re
import yaml

def resolve(plan, folder, legacy):
    seen = set()
    order = {}
    mapped = set()
    for block, spec in plan.items():
        missing = set(spec["requires"]) - seen
        if missing:
            raise ValueError(f"{block} needs earlier blocks: {sorted(missing)}")
        for key in spec["cards"]:
            path = folder / (key + ".md")
            if path in order:
                raise ValueError(f"Duplicate position: {key}")
            order[path] = block
        for nid in spec.get("legacy", []):
            if nid in mapped:
                raise ValueError(f"Duplicate legacy note: {nid}")
            mapped.add(nid)
        seen.add(block)
    diff = set(folder.rglob("*.md")) ^ set(order)
    if diff or legacy != mapped:
        raise ValueError(f"Check learning-order.yml: {diff}, legacy IDs: {legacy ^ mapped}")
    return order


class UniqueLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        result = super().construct_mapping(node, deep)
        if len(result) != len(node.value):
            raise ValueError(f"Duplicate YAML key near {node.start_mark}")
        return result


def read_yaml(path):
    return yaml.load(path.read_text(encoding="utf-8"), Loader=UniqueLoader)


def sequence(plan, graph):
    """Use authored priorities for ties. Never infer mastery from an export."""
    blocks = {}
    for block, spec in plan.items():
        for key in spec['cards'] + [f'nid:{nid}' for nid in spec.get('legacy', [])]:
            blocks[key] = block
    missing = set(blocks) ^ set(graph)
    if missing:
        raise ValueError(f"Missing or obsolete prerequisite records: {sorted(missing)}")
    rank = {b: i for i, b in enumerate(plan)}
    visiting = []
    ancestors = {}

    def visit(key):
        if key in ancestors:
            return
        if key in visiting:
            raise ValueError("Cycle: " + " -> ".join(visiting + [key]))
        deps = graph[key]
        if not isinstance(deps, list) or not all(isinstance(d, str) for d in deps):
            raise ValueError(f"Expected a list of prerequisite keys for {key}")
        if len(set(deps)) != len(deps):
            raise ValueError(f"Duplicate prerequisite for {key}")
        visiting.append(key)
        known = set()
        for dep in deps:
            if dep not in graph:
                raise ValueError(f"{key} needs unknown {dep}")
            if rank[blocks[dep]] > rank[blocks[key]]:
                raise ValueError(f"{key} needs {dep} from later block {blocks[dep]}")
            visit(dep)
            known.add(dep)
            known.update(ancestors[dep])
        visiting.pop()
        ancestors[key] = known

    for key in blocks:
        visit(key)
    return ancestors


def check_terms(graph, ancestors, terms, texts, introductions):
    """Check selected explicit terminology, never infer links from a text match."""
    used = {}
    for definition, pattern in terms.items():
        if definition not in graph:
            raise ValueError(f"Unknown term definition: {definition}")
        regex = re.compile(pattern, re.IGNORECASE)
        if not regex.search(texts[definition]):
            raise ValueError(f"Term no longer found in {definition}")
        for key, text in texts.items():
            if key != definition and regex.search(text) and definition not in ancestors[key]:
                evidence = introductions.get(key, {}).get(definition)
                if evidence and evidence in text:
                    used.setdefault(key, {})[definition] = evidence
                    continue
                raise ValueError(f"{key} uses {definition} outside its prerequisite chain")


    if used != introductions:
        raise ValueError("Obsolete local introduction in introductions.yml")



def check_notation(texts, ancestors, rules):
    """Check case-sensitive TeX commands in each configured scope."""
    for rule in rules:
        prefix, commands = rule["prefix"], rule["commands"]
        if not prefix or not commands or not any(k.startswith(prefix) for k in texts):
            raise ValueError(f"Empty notation scope: {prefix}")
        for target in commands.values():
            if target not in ancestors:
                raise ValueError(f"Unknown notation target: {target}")
        for key, text in texts.items():
            if key.startswith(prefix):
                for token in re.findall(r"\\([A-Za-z]+)", text):
                    target = commands.get(token)
                    if target and target != key and target not in ancestors[key]:
                        raise ValueError(f"{key} uses \\{token} without {target}")
