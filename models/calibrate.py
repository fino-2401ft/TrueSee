"""Pick the Real / Uncertain / Fake thresholds for a Small checkpoint.

Uses only validation data (140k "valid" split and FF++ "val" split), scored
through the same face-crop pipeline as infer.py, so the test sets stay clean.

Rule:
  T_LOW  = highest score with at most --max-miss of fakes below it
           (a "Real" verdict rarely lets a fake through)
  T_HIGH = lowest score with at most --max-false-alarm of real faces above it
           (a "Fake" verdict rarely accuses a real face)
Everything in between is "Uncertain". If the two cross, both become their mean.

Usage (models/):
  .venv\\Scripts\\python.exe calibrate.py
Output: results/thresholds.json
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
import torch

import infer

ROOT = Path(__file__).resolve().parent
GAN_VAL = ROOT / "data" / "faces140k_full" / "real_vs_fake" / "real-vs-fake" / "valid"
FFPP_VAL = ROOT / "data" / "ffpp_faces" / "dataset_processed_split" / "val"
SEED = 4321  # different from training so the sample differs


def sample(rng: random.Random, per_class: int) -> list[tuple[Path, int, str]]:
    items: list[tuple[Path, int, str]] = []
    items += [(p, 0, "gan") for p in rng.sample(sorted((GAN_VAL / "real").glob("*.jpg")), per_class)]
    items += [(p, 1, "gan") for p in rng.sample(sorted((GAN_VAL / "fake").glob("*.jpg")), per_class)]
    items += [(p, 0, "ffpp") for p in rng.sample(sorted((FFPP_VAL / "Real").glob("*.jpg")), per_class)]
    types = sorted(p.name for p in FFPP_VAL.iterdir() if p.is_dir() and p.name != "Real")
    for kind in types:
        files = sorted((FFPP_VAL / kind).glob("*.jpg"))
        items += [(p, 1, "ffpp") for p in rng.sample(files, per_class // len(types))]
    return items


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-class", type=int, default=600)
    parser.add_argument("--max-miss", type=float, default=0.05)
    parser.add_argument("--max-false-alarm", type=float, default=0.05)
    args = parser.parse_args()

    device = infer.device_name()
    model = infer.load_small(device)
    print(f"Calibrating {infer.SMALL_WEIGHTS.name} on {device}")
    items = sample(random.Random(SEED), args.per_class)
    scores, labels, sources = [], [], []
    for i, (path, label, source) in enumerate(items, 1):
        with torch.no_grad():
            score, _ = infer.score_frames([infer.load_image(path)], "small", model, device)
        scores.append(score)
        labels.append(label)
        sources.append(source)
        if i % 500 == 0:
            print(f"  {i}/{len(items)}", flush=True)

    s, y = np.array(scores), np.array(labels)
    t_low = float(np.quantile(s[y == 1], args.max_miss))
    t_high = float(np.quantile(s[y == 0], 1 - args.max_false_alarm))
    if t_low > t_high:
        t_low = t_high = (t_low + t_high) / 2
    t_low, t_high = round(t_low, 2), round(t_high, 2)

    def rates(mask: np.ndarray) -> dict:
        ss, yy = s[mask], y[mask]
        real, fake = ss[yy == 0], ss[yy == 1]
        return {
            "n": int(mask.sum()),
            "real_called_real": float((real < t_low).mean()),
            "real_called_fake": float((real > t_high).mean()),
            "fake_called_fake": float((fake > t_high).mean()),
            "fake_called_real": float((fake < t_low).mean()),
            "uncertain": float(((ss >= t_low) & (ss <= t_high)).mean()),
        }

    src = np.array(sources)
    report = {
        "weights": infer.SMALL_WEIGHTS.name,
        "t_low": t_low,
        "t_high": t_high,
        "rule": {"max_miss": args.max_miss, "max_false_alarm": args.max_false_alarm},
        "all": rates(np.ones_like(y, dtype=bool)),
        "gan": rates(src == "gan"),
        "ffpp": rates(src == "ffpp"),
    }
    out = ROOT / "results" / "thresholds.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
