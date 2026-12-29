#!/usr/bin/env python3
"""Prepare a private input cache for build_data.py using only the standard library.

    python scripts/fetch_sources.py ../atlas-cache
    python scripts/build_data.py ../atlas-cache
    python scripts/fetch_sources.py --check-perla

Keep the cache local. The benchmark files include evidence excerpts which must
not be copied into the site. Re-running validates and reuses existing inputs.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import IncompleteRead
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

SCRIPTS = Path(__file__).resolve().parent
PDP_URL = (
    "https://media.githubusercontent.com/media/Jesperkemist/perovskitedatabase_data/"
    "9b6ed4ca72910cbdf27b9832cf0c081caa936af3/data/Perovskite_database_content_all_data.csv"
)
PDP_SHA = "e722ded60e6162a47b00746c6215498dcf0ce9dd004703fd01ab560dfc213ba2"
BENCH_URL = (
    "https://raw.githubusercontent.com/lamalab-org/perla-extract/"
    "f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2/"
)
RELEASE_SHA = "f42515a15a6d4a4f0bbe9eea9728abf6cb52d2c881ead54e138929bd8242d538"
NOMAD = "https://nomad-lab.eu/prod/v1/api/v1/"
SCHEMA = "perovskite_solar_cell_database.schema.PerovskiteSolarCell"
FIELDS = {
    "ref": (
        "ID DOI_number internal_sample_id lead_author publication_date journal "
        "part_of_initial_dataset name_of_person_entering_the_data extraction_method"
    ),
    "jv": "default_PCE default_FF default_Voc default_Jsc certified_values light_intensity light_spectra",
    "cell": "stack_sequence architecture area_measured flexible semitransparent",
    "perovskite": (
        "composition_short_form composition_long_form band_gap "
        "band_gap_estimation_basis composition_leadfree "
        "composition_a_ions composition_a_ions_coefficients "
        "composition_b_ions composition_b_ions_coefficients "
        "composition_c_ions composition_c_ions_coefficients "
        "composition_perovskite_ABC3_structure composition_assumption"
    ),
    "stability": (
        "measured protocol time_total_exposure PCE_T95 PCE_T80 PCE_Ts80 PCE_Te80 "
        "light_source_type potential_bias_load_condition temperature_range "
        "atmosphere relative_humidity_average_value"
    ),
    "etl": "stack_sequence",
    "htl": "stack_sequence",
}
# Pin the roster of each supplemental upload. The main historical records are
# already in the CSV, so the earlier upload contributes only IDs 42445–42460.
SUPPLEMENTS = {
    "extras": (
        "2hXmBxK1QdmA13yJCYLxmg",
        660,
        660,
        "05cb108bbed4853c2c2fe90a63e1cc507ba8bc39d7a35f3b1899d2b6ff1bb6cf",
    ),
    "missing": (
        "FT8UX98FS5KtDbNBw-dU3A",
        100,
        16,
        "b153c0c9d5429b03857e22be3d9b9d6cead2c23a59c9babc19f545a4774cc94d",
    ),
}


def request(url, payload=None, output=None):
    req = Request(url, headers={"User-Agent": "PerovskiteAtlas/1.0"})
    if payload is not None:
        req.add_header("Content-Type", "application/json")
        req.data = json.dumps(payload).encode()
    for attempt in range(4):
        try:
            with urlopen(req, timeout=120) as response:
                if output is None:
                    return json.load(response)
                with output.open("wb") as stream:
                    shutil.copyfileobj(response, stream, 1024 * 1024)
                return
        except (OSError, IncompleteRead) as error:
            if attempt == 3 or (
                isinstance(error, HTTPError)
                and error.code not in (408, 429, 500, 502, 503, 504)
            ):
                raise
            time.sleep(6 * 2**attempt)


def cached(path, produce, validate):
    """Validate before committing a file, leaving completed downloads resumable."""
    if path.exists():
        validate(path)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        temp = Path(tmp) / path.name
        produce(temp)
        validate(temp)
        temp.replace(path)


def download(url, path, expected, canonical=False):
    def validate(file):
        digest = hashlib.sha256()
        if canonical:
            # PERLA hashes canonical JSON with one trailing newline.
            record = json.loads(file.read_bytes())
            text = json.dumps(
                record, sort_keys=True, ensure_ascii=False, separators=(",", ":")
            )
            digest.update((text + "\n").encode())
        else:
            with file.open("rb") as handle:
                for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                    digest.update(chunk)
        if digest.hexdigest() != expected:
            raise ValueError(
                f"SHA-256 mismatch for {path}. Check the cache and source version."
            )

    cached(path, lambda file: request(url, output=file), validate)


def supplement(path):
    upload, page_size, count, roster = SUPPLEMENTS[path.name]
    query = {
        "section_defs.definition_qualified_name:all": [SCHEMA],
        "upload_id": upload,
    }
    if path.name == "missing":
        query["data.ref.ID#" + SCHEMA] = {"gte": 42445}
    payload = {
        "owner": "public",
        "query": query,
        "pagination": {"page_size": page_size},
        "required": {
            "metadata": {"license": "*", "upload_name": "*"},
            "data": {
                key: {field: "*" for field in fields.split()}
                for key, fields in FIELDS.items()
            },
        },
    }

    def validate(file):
        response = json.loads(file.read_bytes())
        entries = response["data"]
        ids = "\n".join(e["entry_id"] for e in entries)
        if (
            response["owner"] != "public"
            or len(entries) != count
            or response["pagination"]["total"] != count
            or hashlib.sha256(ids.encode()).hexdigest() != roster
        ):
            raise ValueError(
                f"Changed or incomplete NOMAD upload {upload}. Review before rebuilding."
            )
        for entry in entries:
            archive = entry["archive"]
            ref = archive["data"]["ref"]
            if (
                entry["upload_id"] != upload
                or archive["metadata"]["license"] != "CC BY 4.0"
                or str(ref.get("extraction_method")).startswith("LLM")
                or ref.get("name_of_person_entering_the_data") == "LLM Extraction"
            ):
                raise ValueError(
                    f"Unexpected provenance or license for {entry['entry_id']}"
                )

    cached(
        path,
        lambda file: request(NOMAD + "entries/archive/query", payload, file),
        validate,
    )
    print(f"NOMAD {path.name}: {count} public entries")


def benchmark(folder, metadata):
    release = folder / "release.json"
    download(BENCH_URL + "release.json", release, RELEASE_SHA)
    papers = json.loads(release.read_bytes())["papers"]

    def fetch_paper(paper):
        relative = paper["path"] + "/ground_truth.json"
        download(
            BENCH_URL + relative,
            folder / relative,
            paper["ground_truth_sha256"],
            canonical=True,
        )

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(fetch_paper, papers))
    print(f"PERLA Extract v2: verified {len(papers)} references")

    def crossref(file):
        subprocess.run(
            [sys.executable, str(SCRIPTS / "crossref.py"), str(release), str(file)],
            check=True,
        )

    def validate(file):
        records = json.loads(file.read_bytes())
        expected = {p["paper_id"].replace("--", "/", 1).lower() for p in papers}
        if set(records) != expected or any(
            not all(r.get(k) for k in ("author", "journal", "year"))
            for r in records.values()
        ):
            raise ValueError("Missing Crossref metadata for the PERLA reference set")

    cached(metadata, crossref, validate)
    print(f"Crossref: {len(papers)} publication records")


def check_perla():
    """Check live availability independently of the frozen reference input."""
    response = request(
        NOMAD + "entries/query",
        {
            "owner": "public",
            "query": {"upload_name:any": ["PERLA Seed", "PERLA Bot"]},
            "pagination": {"page_size": 0},
            "aggregations": {
                "uploads": {"terms": {"quantity": "upload_name", "size": 5}}
            },
        },
    )
    buckets = response["aggregations"]["uploads"]["terms"]["data"]
    counts = {bucket["value"]: bucket["count"] for bucket in buckets}
    print(
        "Public NOMAD entries (all entry types, excluded from this snapshot):",
        "PERLA Seed =",
        counts.get("PERLA Seed", 0),
        "PERLA Bot =",
        counts.get("PERLA Bot", 0),
    )


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "cache",
        type=Path,
        nargs="?",
        help="Private input directory, outside the published site",
    )
    parser.add_argument(
        "--check-perla",
        action="store_true",
        help="Probe live NOMAD counts without importing them",
    )
    args = parser.parse_args()
    if not args.cache and not args.check_perla:
        parser.error(
            "Supply a cache directory, or use --check-perla for a read-only availability check"
        )
    if args.cache:
        cache = args.cache.resolve()
        for public in (SCRIPTS.parent / "public", SCRIPTS.parent / "docs"):
            if public == cache or public in cache.parents:
                parser.error("Keep the raw cache outside public/ and dist/")
        cache.mkdir(parents=True, exist_ok=True)
        if not any(cache.iterdir()):
            (cache / ".gitignore").write_text("*\n", encoding="utf-8")
        download(PDP_URL, cache / "historical/raw.csv", PDP_SHA)
        print("Perovskite Database Project v1.0.1: verified CSV")
        for name in SUPPLEMENTS:
            path = cache / "work" / "v1.1" / name
            fetch = not path.exists()
            supplement(path)
            if fetch:
                time.sleep(5.2)  # NOMAD rate-limits archive downloads.
        benchmark(cache / "perlaBench", cache / "work/crossref.json")
        print("Verified private cache:", cache)
    if args.check_perla:
        check_perla()


if __name__ == "__main__":
    main()
