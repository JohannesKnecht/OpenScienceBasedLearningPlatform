"""Find shared word sequences without emitting the words or reference path."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import unicodedata


def _words(text):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text).casefold())


def _fields(value, pointer=""):
    """Yield separate string values and RFC 6901 JSON pointers."""
    if isinstance(value, str):
        yield pointer, value
    elif isinstance(value, list):
        for i, item in enumerate(value):
            yield from _fields(item, f"{pointer}/{i}")
    elif isinstance(value, dict):
        for name, item in value.items():
            key = name.replace("~", "~0").replace("/", "~1")
            yield from _fields(item, f"{pointer}/{key}")


def _runs(words, reference, index, size):
    for i in range(len(words) - size + 1):
        for j in index.get(tuple(words[i:i + size]), ()):
            if i and j and words[i - 1] == reference[j - 1]:
                continue  # An earlier window already covered this alignment.
            n = size
            while i + n < len(words) and j + n < len(reference) and words[i + n] == reference[j + n]:
                n += 1
            yield {"fieldWord": i + 1, "referenceWord": j + 1, "words": n}


def scan(directory, reference, min_words=8):
    """Compare every JSON string with an external UTF-8 text file, in memory."""
    if min_words < 1:
        raise ValueError("Choose a positive word count.")
    root = Path(directory).resolve(strict=True)
    source = Path(reference).resolve(strict=True)
    repo = next((p for p in (root, *root.parents) if (p / ".git").exists()), root)
    if not root.is_dir() or not source.is_file() or source.is_relative_to(repo):
        raise ValueError("Use a content directory and an external reference file.")

    ref_words = _words(source.read_text(encoding="utf-8"))
    if len(ref_words) < min_words:
        raise ValueError("Reference too short for this threshold.")
    index = defaultdict(list)
    for i in range(len(ref_words) - min_words + 1):
        index[tuple(ref_words[i:i + min_words])].append(i)

    matches = []
    banks = fields = 0
    for path in sorted(root.rglob("*.json")):
        if path.is_symlink() or not path.is_file() or path.samefile(source):
            raise ValueError("Expected separate regular bank files.")
        banks += 1
        data = json.loads(path.read_text(encoding="utf-8"))
        for pointer, text in _fields(data):
            fields += 1
            for hit in _runs(_words(text), ref_words, index, min_words):
                matches.append({"bank": path.relative_to(root).as_posix(), "field": pointer, **hit})
    if not fields:
        raise ValueError("No JSON text fields to check.")
    return {"minimumWords": min_words, "referenceWords": len(ref_words), "banks": banks,
            "fields": fields, "matchCount": len(matches), "matches": matches}


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        # Even a malformed argument may contain the reference filename.
        self.exit(2, "Invalid arguments. Run with --help for usage.\n")


def main(argv=None):
    parser = _Parser(description=__doc__)
    parser.add_argument("content", type=Path)
    parser.add_argument("--reference", type=Path, required=True, help="External UTF-8 text file")
    parser.add_argument("--min-words", type=int, default=8, help="Minimum consecutive words (default 8)")
    args = parser.parse_args(argv)
    try:
        report = scan(args.content, args.reference, args.min_words)
    except (OSError, ValueError, RuntimeError):
        parser.exit(2, "Cannot check overlap. Check the banks, external text and word threshold.\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
