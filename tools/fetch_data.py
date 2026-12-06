#!/usr/bin/env python3
"""Download the promilia.wiki content dumps used by build_dataset.py.

The site publishes gzipped JSON catalogs plus one detail document per entity.
This script refreshes the catalog files, the hero loadout table (base stats,
ranks, grades, rotations) and the detail documents for every 5-star equipment
piece and every 4/5-star soul.  It is safe to re-run: existing non-empty files
are reused.

    python tools/fetch_data.py
    python tools/build_dataset.py
"""
from __future__ import annotations

import concurrent.futures
import gzip
import json
import ssl
import sys
import time
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
RESEARCH = ROOT / "_research"
RAW = RESEARCH / "raw"
BASE = "https://promilia.wiki"
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE


def get(url: str) -> bytes:
    last: Exception | None = None
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(request, context=CTX, timeout=120).read()
        except Exception as error:  # network flake / 5xx
            last = error
            time.sleep(1 + attempt * 2)
    raise RuntimeError(f"failed to download {url}: {last}")


def save_gzip(url: str, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(get(url))


def catalog(name: str) -> dict:
    path = RESEARCH / f"catalogs-{name}.gz"
    if not path.exists() or path.stat().st_size < 100:
        save_gzip(f"{BASE}/content/v2/catalogs/{name}.json.gz", path)
    return json.loads(gzip.decompress(path.read_bytes()))


def fetch_detail(kind: str, item_id: str) -> tuple[str, str]:
    path = RAW / kind / f"{item_id}.json"
    if path.exists() and path.stat().st_size > 100:
        return item_id, "cached"
    data = gzip.decompress(get(f"{BASE}/content/v2/details/{kind}/{item_id}.json.gz"))
    path.write_bytes(data)
    return item_id, f"{len(data)} bytes"


def main() -> None:
    for kind in ("hero", "equipment", "soulessence"):
        catalog(kind)
    loadout = RESEARCH / "hero-loadout.gz"
    if not loadout.exists() or loadout.stat().st_size < 100:
        save_gzip(f"{BASE}/content/v2/hero-loadout.json.gz", loadout)

    heroes = catalog("hero")["items"]
    equipment = catalog("equipment")["items"]
    souls = catalog("soulessence")["items"]
    if isinstance(heroes, dict):
        heroes = list(heroes.values())
    if isinstance(equipment, dict):
        equipment = list(equipment.values())
    if isinstance(souls, dict):
        souls = list(souls.values())

    five_star_equipment = [
        item["id"] for item in equipment if "5星" in (item.get("tags") or [])
    ]
    compatible_souls = [
        item["id"]
        for item in souls
        if any(tag in ("4星", "5星") for tag in (item.get("tags") or []))
    ]
    jobs = [
        ("hero", item["id"]) for item in heroes
    ] + [
        ("equipment", item_id) for item_id in five_star_equipment
    ] + [
        ("soulessence", item_id) for item_id in compatible_souls
    ]

    print(
        f"heroes={len(heroes)} five_star_equipment={len(five_star_equipment)} "
        f"souls={len(compatible_souls)} detail_jobs={len(jobs)}"
    )
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
        for item_id, status in executor.map(lambda job: fetch_detail(*job), jobs):
            print(item_id, status)


if __name__ == "__main__":
    main()
