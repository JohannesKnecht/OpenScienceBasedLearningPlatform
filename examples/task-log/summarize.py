"""Summarize a UTF-8 file named minutes.txt in the current folder."""


def summarize(lines):
    total = 0
    valid = 0
    rejected = 0
    for line in lines:
        try:
            duration = int(line)
        except ValueError:
            rejected = rejected + 1
        else:
            if duration < 0:
                rejected = rejected + 1
            else:
                total = total + duration
                valid = valid + 1
    return {"total": total, "valid": valid, "rejected": rejected}


def main():
    with open("minutes.txt", encoding="utf-8") as file:
        lines = file.readlines()
    report = summarize(lines)
    print("total =", report["total"])
    print("valid =", report["valid"])
    print("rejected =", report["rejected"])


if __name__ == "__main__":
    main()
