"""Score DFDC clips the way the mobile app does, next to the infer.py way.

infer.py scores the whole frame when no face is found; the app skips that frame
and needs a face in at least 3 of 16 frames. The face detector still differs:
Haar here, ML Kit on the phone. Writes results/app_pipeline_dfdc.{csv,json}.
"""

from __future__ import annotations

import csv
import json
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch
from sklearn.metrics import roc_auc_score

from infer import (
    ROOT, bgr_to_pil, detect_face_crop, device_name, load_small,
    sample_video_frames, tensor_small, verdict_from_score,
)

CLIPS = ROOT / "data" / "dfdc" / "train_sample_videos"
MIN_FACE_FRAMES = 3


def prepare(path):
    """Crops are resized here so full-size frames are not kept in memory."""
    try:
        frames, _ = sample_video_frames(path)
    except ValueError as err:
        return path.name, None, str(err)
    crops, found = [], []
    for frame in frames:
        crop, ok = detect_face_crop(frame)
        crops.append(tensor_small(bgr_to_pil(crop), torch.device("cpu")))
        found.append(ok)
    return path.name, torch.cat(crops), np.array(found)


def summarise(rows, key):
    scored = [r for r in rows if r[key] is not None]
    labels = np.array([r["fake"] for r in scored])
    scores = np.array([r[key] for r in scored])
    verdicts = np.array([verdict_from_score(s) for s in scores])
    real, fake = labels == 0, labels == 1
    wrong = (fake & (verdicts == "Real")) | (real & (verdicts == "Fake"))
    decided = verdicts != "Uncertain"
    return {
        "clips": len(scored), "real": int(real.sum()), "fake": int(fake.sum()),
        "not_scored": len(rows) - len(scored),
        "auc": round(float(roc_auc_score(labels, scores)), 4),
        "uncertain": round(float((~decided).mean()), 4),
        "wrong": round(float(wrong.mean()), 4),
        "fake_called_real": round(float((verdicts[fake] == "Real").mean()), 4),
        "fake_called_fake": round(float((verdicts[fake] == "Fake").mean()), 4),
        "real_called_real": round(float((verdicts[real] == "Real").mean()), 4),
        "real_called_fake": round(float((verdicts[real] == "Fake").mean()), 4),
        "accuracy_when_decided": round(float(1 - wrong.sum() / max(1, decided.sum())), 4),
    }


@torch.no_grad()
def main() -> None:
    meta = json.loads((CLIPS / "metadata.json").read_text())
    device = device_name()
    model = load_small(device)
    rows, skipped = [], []
    with ThreadPoolExecutor(4) as pool:
        paths = sorted(CLIPS.glob("*.mp4"))
        # Small chunks keep only a few prepared clips in memory.
        for start in range(0, len(paths), 16):
            for name, batch, found in pool.map(prepare, paths[start : start + 16]):
                if batch is None:
                    skipped.append({"clip": name, "reason": found})
                    continue
                probs = torch.softmax(model(batch.to(device)), dim=1)[:, 0].cpu().numpy()
                faces = int(found.sum())
                rows.append({
                    "clip": name, "fake": int(meta[name]["label"] == "FAKE"), "faces": faces,
                    "infer_score": float(probs.mean()),
                    "app_score": float(probs[found].mean()) if faces >= MIN_FACE_FRAMES else None,
                })
            print(f"{min(start + 16, len(paths))}/{len(paths)}", flush=True)
    out = ROOT / "results"
    with open(out / "app_pipeline_dfdc.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    both = [r for r in rows if r["app_score"] is not None]
    summary = {
        "infer_all_clips": summarise(rows, "infer_score"),
        "infer_same_clips": summarise(both, "infer_score"),
        "app_rule": summarise(rows, "app_score"),
        "unreadable": skipped,
    }
    (out / "app_pipeline_dfdc.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary, indent=2))
    demo = {"doanjploai", "dafhtipaml", "abqwwspghj", "cmbzllswnl", "aelfnikyqj", "bffwsjxghk", "dfbpceeaox"}
    for r in rows:
        if r["clip"][:-4] in demo:
            print(r)


if __name__ == "__main__":
    main()
