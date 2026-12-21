"""Reference solution. Run from a folder containing a UTF-8 minutes.txt."""


def summarize_clean(durations):
    total = 0
    valid = 0
    for duration in durations:
        total = total + duration
        valid = valid + 1
    return {"total": total, "valid": valid, "rejected": 0}


def parse_duration(line):
    try:
        duration = int(line)
    except ValueError:
        return None
    if duration < 0:
        return None
    return duration


def summarize(lines):
    durations = []
    rejected = 0
    for line in lines:
        duration = parse_duration(line)
        if duration is None:
            rejected = rejected + 1
        else:
            durations.append(duration)
    report = summarize_clean(durations)
    report["rejected"] = rejected
    return report


def main():
    with open("minutes.txt", encoding="utf-8") as file:
        report = summarize(file.readlines())
    print("total =", report["total"])
    print("valid =", report["valid"])
    print("rejected =", report["rejected"])


if __name__ == "__main__":
    main()
