"""Score the detectors on the FF++ C23 face-crop test split, per manipulation type.

The split is by source video (no source id is shared between train/val/test).
Each fake type is compared against the same sample of Real faces, so the
table shows which kinds of manipulation each model catches.

Note: the Large (DeepfakeBench B4) model was trained on FF++, so its numbers
here are in-domain and not comparable with the Small ones.

Usage (models/):
  .venv\\Scripts\\python.exe eval_ffpp.py --per-type 400
Output: results/ffpp_scores.csv and results/ffpp_summary.json
"""

from __future__ import annotations

import argparse
import csv
import json
import random
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import roc_auc_score

import infer

ROOT = Path(__file__).resolve().parent
TEST = ROOT / "data" / "ffpp_faces" / "dataset_processed_split" / "test"
RESULTS = ROOT / "results"
VARIANTS = {
    "small_ft": ROOT / "small" / "efficientnet_b0_truesee_ft.pth",
    "small_mix": ROOT / "small" / "efficientnet_b0_truesee_mix.pth",
}
SEED = 1234


def load_models(device: torch.device) -> dict:
    models = {"small": ("small", infer.load_small(device))}
    original = infer.SMALL_WEIGHTS
    for name, path in VARIANTS.items():
        if path.is_file():
            infer.SMALL_WEIGHTS = path
            models[name] = ("small", infer.load_small(device))
    infer.SMALL_WEIGHTS = original
    models["large"] = ("large", infer.load_large(device))
    return models


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-type", type=int, default=400)
    args = parser.parse_args()

    device = infer.device_name()
    models = load_models(device)
    rng = random.Random(SEED)
    types = sorted(p.name for p in TEST.iterdir() if p.is_dir())
    rows = []
    for kind in types:
        files = sorted((TEST / kind).glob("*.jpg"))
        for path in rng.sample(files, min(args.per_type, len(files))):
            frame = infer.load_image(path)
            row = {"file": path.name, "type": kind, "label": 0 if kind == "Real" else 1}
            for name, (arch, model) in models.items():
                with torch.no_grad():
                    score, faces = infer.score_frames([frame], arch, model, device)
                row[f"{name}_score"] = score
                row["face_found"] = faces
            rows.append(row)
        print(f"  {kind}: done", flush=True)

    RESULTS.mkdir(exist_ok=True)
    with (RESULTS / "ffpp_scores.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    real = [r for r in rows if r["type"] == "Real"]
    summary = []
    print(f"\n{'type':18}" + "".join(f"{m:>12}" for m in models) + "   (AUC vs Real)")
    for kind in [t for t in types if t != "Real"] + ["ALL"]:
        fake = [r for r in rows if r["label"] == 1 and (kind == "ALL" or r["type"] == kind)]
        both = real + fake
        y = [r["label"] for r in both]
        entry = {"type": kind, "n_real": len(real), "n_fake": len(fake)}
        for name in models:
            entry[name] = float(roc_auc_score(y, [r[f"{name}_score"] for r in both]))
        summary.append(entry)
        print(f"{kind:18}" + "".join(f"{entry[m]:12.3f}" for m in models))
    for name in models:
        s = np.array([r[f"{name}_score"] for r in real])
        print(f"{name}: real faces called fake at 0.5 -> {(s > 0.5).mean():.1%}")
    (RESULTS / "ffpp_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
