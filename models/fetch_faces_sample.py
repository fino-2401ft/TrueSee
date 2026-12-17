"""Download a seeded sample of the 140k Real and Fake Faces test split, file by file.

Needs KAGGLE_API_TOKEN in the environment. Saves to
models/data/faces140k/real_vs_fake/real-vs-fake/test/{real,fake}/ so
eval_baseline.py finds it like the full dataset.
"""

from __future__ import annotations

import csv
import random
import subprocess
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "data" / "faces140k"
DATASET = "xhlulu/140k-real-and-fake-faces"
KAGGLE = str(Path(sys.executable).with_name("kaggle.exe"))
PER_CLASS = int(sys.argv[1]) if len(sys.argv) > 1 else 250
SEED = 1234


def fetch(remote: str) -> Path:
    """Download one dataset file to OUT/<remote> (Kaggle keeps the folder path)."""
    target = OUT / remote
    if target.exists():
        return target
    OUT.mkdir(parents=True, exist_ok=True)
    command = [KAGGLE, "datasets", "download", "-d", DATASET, "-f", remote, "-p", str(OUT), "-q"]
    for attempt in range(1, 5):
        if subprocess.run(command, stdout=subprocess.DEVNULL).returncode == 0:
            break
        if attempt == 4:
            raise RuntimeError(f"Could not download {remote} after {attempt} tries")
        time.sleep(5 * attempt)
    # Kaggle may wrap a single file in a zip.
    for zipped in (OUT / f"{remote}.zip", OUT / f"{Path(remote).name}.zip"):
        if zipped.exists():
            with zipfile.ZipFile(zipped) as archive:
                archive.extractall(target.parent)
            zipped.unlink()
    return target


def main() -> int:
    fetch("test.csv")
    with (OUT / "test.csv").open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    rng = random.Random(SEED)
    for label in ("real", "fake"):
        paths = sorted(r["path"] for r in rows if r["label_str"] == label)
        chosen = rng.sample(paths, min(PER_CLASS, len(paths)))
        for i, rel in enumerate(chosen, 1):
            remote = f"real_vs_fake/real-vs-fake/{rel}"
            fetch(remote)
            if i % 50 == 0:
                print(f"{label}: {i}/{len(chosen)}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
