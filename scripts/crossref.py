#!/usr/bin/env python3
"""Resolve the PERLA paper identifiers with Crossref. No third-party dependencies."""

import argparse
from datetime import date
from html import unescape
import json
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def metadata(item):
    publication = item.get("published-online") or item["published"]
    parts = publication["date-parts"][0]
    if not 1 <= len(parts) <= 3:
        raise ValueError(f"Invalid publication date for {item['DOI']}")
    date(*(parts + [1] * (3 - len(parts))))  # Calendar validation only
    author = unescape(item["author"][0]["family"]).strip()
    journal = unescape(item["container-title"][0]).strip()
    if not author or not journal:
        raise ValueError(f"Missing author or journal for {item['DOI']}")
    return {
        "year": parts[0],
        "author": author + (" et al." if len(item["author"]) > 1 else ""),
        "journal": journal,
        "date": "-".join(f"{part:02d}" for part in parts),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    papers = json.loads(args.release.read_text(encoding="utf-8"))["papers"]
    dois = sorted({p["paper_id"].replace("--", "/", 1).lower() for p in papers})
    output = {}
    for start in range(0, len(dois), 30):
        if start:
            time.sleep(1.1)
        batch = dois[start : start + 30]
        query = urlencode(
            {
                "filter": ",".join("doi:" + doi for doi in batch),
                "rows": len(batch),
                "select": "DOI,published-online,published,container-title,author",
            }
        )
        req = Request(
            "https://api.crossref.org/works?" + query,
            headers={"User-Agent": "PerovskiteAtlas/1.0"},
        )
        with urlopen(req, timeout=60) as response:
            items = json.load(response)["message"]["items"]
        if {item["DOI"].lower() for item in items} != set(batch) or len(items) != len(
            batch
        ):
            raise ValueError("Crossref did not return one match for each requested DOI")
        output.update({item["DOI"].lower(): metadata(item) for item in items})
    args.output.write_text(
        json.dumps(output, sort_keys=True, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
