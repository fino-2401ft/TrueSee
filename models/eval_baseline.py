"""Baseline evaluation of the Small (B0) and Large (B4) checkpoints.

Runs both frozen models on a fixed, seeded sample of:
  - DFDC train_sample_videos (video, labels from metadata.json)
  - 140k Real and Fake Faces, test split (images, StyleGAN fakes)
and reports AUC, accuracy and the share of "Uncertain" verdicts.

Usage (repo root):
  .\\models\\.venv\\Scripts\\python.exe models\\eval_baseline.py
  .\\models\\.venv\\Scripts\\python.exe models\\eval_baseline.py --faces-per-class 300 --dfdc-fake-cap 80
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
DATA = ROOT / "data"
RESULTS = ROOT / "results"
SEED = 1234


def find_dir(base: Path, name: str) -> Path | None:
    for path in base.rglob(name):
        if path.is_dir():
            return path
    return None


def dfdc_items(fake_cap: int) -> list[tuple[Path, int]]:
    videos = find_dir(DATA / "dfdc", "train_sample_videos")
    if videos is None:
        print("DFDC: train_sample_videos not found, skipping.")
        return []
    meta = json.loads((videos / "metadata.json").read_text(encoding="utf-8"))
    real = sorted(videos / n for n, m in meta.items() if m["label"] == "REAL")
    fake = sorted(videos / n for n, m in meta.items() if m["label"] == "FAKE")
    rng = random.Random(SEED)
    fake = rng.sample(fake, min(len(fake), max(len(real), fake_cap)))
    items = [(p, 0) for p in real if p.is_file()] + [(p, 1) for p in fake if p.is_file()]
    print(f"DFDC: {sum(1 for _, y in items if y == 0)} real, {sum(1 for _, y in items if y == 1)} fake videos")
    return items


def faces_items(per_class: int) -> list[tuple[Path, int]]:
    root = DATA / "faces140k_full"
    test = find_dir(root if root.is_dir() else DATA / "faces140k", "test")
    if test is None:
        print("140k faces: test split not found, skipping.")
        return []
    rng = random.Random(SEED)
    items: list[tuple[Path, int]] = []
    for label_name, label in (("real", 0), ("fake", 1)):
        files = sorted((test / label_name).glob("*.jpg"))
        items += [(p, label) for p in rng.sample(files, min(per_class, len(files)))]
    print(f"140k faces: {sum(1 for _, y in items if y == 0)} real, {sum(1 for _, y in items if y == 1)} fake from {test}")
    return items


def frames_for(path: Path, kind: str) -> list[np.ndarray]:
    if kind == "video":
        frames, _ = infer.sample_video_frames(path)
        return frames
    return [infer.load_image(path)]


def summarize(name: str, labels: list[int], scores: list[float]) -> dict:
    y = np.array(labels)
    s = np.array(scores)
    auc = roc_auc_score(y, s) if len(set(labels)) == 2 else float("nan")
    acc_05 = float(((s > 0.5).astype(int) == y).mean())
    low, high = infer.THRESHOLDS[name]
    decided = (s < low) | (s > high)
    acc_decided = float((((s > high).astype(int) == y)[decided]).mean()) if decided.any() else float("nan")
    best_t, best_acc = 0.5, 0.0
    for t in np.linspace(0.01, 0.99, 99):
        acc = float(((s > t).astype(int) == y).mean())
        if acc > best_acc:
            best_t, best_acc = float(t), acc
    return {
        "model": name,
        "n": len(labels),
        "auc": auc,
        "acc@0.5": acc_05,
        "uncertain_rate": float(1 - decided.mean()),
        "acc_when_decided": acc_decided,
        "best_threshold": best_t,
        "acc@best": best_acc,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--faces-per-class", type=int, default=250)
    parser.add_argument("--dfdc-fake-cap", type=int, default=0, help="fake videos to take (default: match real count)")
    parser.add_argument("--sets", default="dfdc,faces", help="comma list: dfdc, faces")
    parser.add_argument("--models", default="small,large", help="comma list: small, large")
    parser.add_argument("--tag", default="baseline", help="prefix for result files")
    args = parser.parse_args()
    wanted = {s.strip() for s in args.sets.split(",")}
    loaders = {"small": infer.load_small, "large": infer.load_large}

    device = infer.device_name()
    print(f"Device: {device}  Small weights: {infer.SMALL_WEIGHTS.name}")
    models = {m.strip(): loaders[m.strip()](device) for m in args.models.split(",")}
    RESULTS.mkdir(exist_ok=True)

    sets = {}
    if "dfdc" in wanted:
        sets["dfdc_video"] = ("video", dfdc_items(args.dfdc_fake_cap))
    if "faces" in wanted:
        sets["faces140k_image"] = ("image", faces_items(args.faces_per_class))
    summary_path = RESULTS / f"{args.tag}_summary.json"
    previous = json.loads(summary_path.read_text(encoding="utf-8")) if summary_path.exists() else []
    report = [r for r in previous if r.get("set") not in sets]
    for set_name, (kind, items) in sets.items():
        if not items:
            continue
        rows = []
        for i, (path, label) in enumerate(items, 1):
            try:
                frames = frames_for(path, kind)
            except ValueError as err:
                print(f"  skip {path.name}: {err}")
                continue
            row = {"file": path.name, "label": label}
            for name, model in models.items():
                with torch.no_grad():
                    score, faces = infer.score_frames(frames, name, model, device)
                row[f"{name}_score"] = score
                row[f"{name}_faces"] = f"{faces}/{len(frames)}"
            rows.append(row)
            if i % 25 == 0:
                print(f"  {set_name}: {i}/{len(items)}")
        out = RESULTS / f"{args.tag}_{set_name}.csv"
        with out.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        labels = [r["label"] for r in rows]
        for name in models:
            summary = summarize(name, labels, [r[f"{name}_score"] for r in rows])
            summary["set"] = set_name
            report.append(summary)
        print(f"  saved {out}")

    print(f"\n=== {args.tag} ===")
    print(f"Thresholds in infer.py (Real < low, Fake > high): {infer.THRESHOLDS}")
    for r in report:
        print(
            f"{r['set']:16} {r['model']:5}  n={r['n']:4}  AUC={r['auc']:.3f}  "
            f"acc@0.5={r['acc@0.5']:.3f}  uncertain={r['uncertain_rate']:.2f}  "
            f"acc(decided)={r['acc_when_decided']:.3f}  best t={r['best_threshold']:.2f} -> {r['acc@best']:.3f}"
        )
    summary_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("AUC < 0.5 means the model's fake/real class index is likely inverted.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
