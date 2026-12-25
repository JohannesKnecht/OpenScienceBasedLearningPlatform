"""Ordered study graphs and explicit prerequisite checks."""
from collections.abc import Mapping
import re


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


def read_yaml(path):
    import yaml  # The curriculum compiler shares this module and needs no package

    class UniqueLoader(yaml.SafeLoader):
        def construct_mapping(self, node, deep=False):
            result = super().construct_mapping(node, deep)
            if len(result) != len(node.value):
                raise ValueError(f"Duplicate YAML key near {node.start_mark}")
            return result

    return yaml.load(path.read_text(encoding="utf-8"), Loader=UniqueLoader)


def prerequisite_closure(graph):
    """Return each node's strict ancestors in stable DFS postorder.

    A mapping entry points from a node to its direct prerequisites. Input
    order is only a deterministic tie-breaker, not a mastery signal.
    """
    if not isinstance(graph, Mapping):
        raise ValueError("Expected a mapping from nodes to prerequisites")
    for key, dependencies in graph.items():
        if not isinstance(key, str) or not key:
            raise ValueError(f"Invalid prerequisite key: {key!r}")
        if not isinstance(dependencies, (list, tuple)) or not all(
            isinstance(dep, str) and dep for dep in dependencies
        ):
            raise ValueError(f"Expected a list of prerequisite keys for {key}")
        if len(set(dependencies)) != len(dependencies):
            raise ValueError(f"Duplicate prerequisite for {key}")
        for dependency in dependencies:
            if dependency not in graph:
                raise ValueError(f"{key} needs unknown {dependency}")

    ancestors = {}
    for start in graph:
        if start in ancestors:
            continue
        path = [start]
        positions = {start: 0}
        stack = [(start, iter(graph[start]))]
        while stack:
            node, pending = stack[-1]
            dependency = next(pending, None)
            if dependency is None:
                known = set(graph[node])
                for direct in graph[node]:
                    known.update(ancestors[direct])
                ancestors[node] = known
                stack.pop()
                path.pop()
                del positions[node]
            elif dependency in positions:
                cycle = path[positions[dependency]:] + [dependency]
                raise ValueError("Cycle: " + " -> ".join(cycle))
            elif dependency not in ancestors:
                positions[dependency] = len(path)
                path.append(dependency)
                stack.append((dependency, iter(graph[dependency])))
    return ancestors


def redundant_prerequisites(graph, *, ancestors=None):
    """Return direct edges already implied by another direct prerequisite.

    Pass a closure from prerequisite_closure(graph) to avoid recomputation.
    The input graph is never modified.
    """
    if ancestors is None:
        ancestors = prerequisite_closure(graph)
    redundant = {}
    for node, direct in graph.items():
        implied = set()
        for dependency in direct:
            implied.update(ancestors[dependency])
        unnecessary = tuple(dependency for dependency in direct if dependency in implied)
        if unnecessary:
            redundant[node] = unnecessary
    return redundant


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
    ordered = {key: graph[key] for key in blocks}
    ancestors = prerequisite_closure(ordered)
    for key, direct in ordered.items():
        for dependency in direct:
            if rank[blocks[dependency]] > rank[blocks[key]]:
                raise ValueError(f"{key} needs {dependency} from later block {blocks[dependency]}")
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
