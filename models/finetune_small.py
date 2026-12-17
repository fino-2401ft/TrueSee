"""Fine-tune the Small (EfficientNet-B0) checkpoint.

Data:
  - 140k Real and Fake Faces (GAN-generated faces), train split
  - optionally FF++ C23 face crops (face swap / reenactment), train split,
    real faces plus an equal share of each manipulation type
Each source has its own validation set; the epoch kept is the one with the
best mean AUC over the sources, so one domain cannot win by erasing the other.
Test splits (and DFDC) are never read here.

Starts from small/efficientnet_b0_deepfake.pth and keeps its label order
(class 0 = fake, class 1 = real) so infer.py needs no change apart from the
weights path.

Augmentation covers what the app will see: random crops (the app crops with a
face detector), flips, colour jitter, blur and JPEG re-compression.

Usage (models/):
  GAN only (first run):  .venv\\Scripts\\python.exe finetune_small.py --per-class 20000 --batch 16
  GAN + FF++ (mixed):    .venv\\Scripts\\python.exe finetune_small.py --per-class 15000 --ffpp-per-class 15000 --batch 16 --out efficientnet_b0_truesee_mix.pth
"""

from __future__ import annotations

import argparse
import io
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageFilter
from sklearn.metrics import roc_auc_score
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

import infer

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "faces140k_full"
FFPP = ROOT / "data" / "ffpp_faces" / "dataset_processed_split"
SEED = 1234
FAKE, REAL = 0, 1  # label order of the Small checkpoint
# fp16 autocast yields NaN on GTX 16-series cards, so AMP is opt-in (--amp).
USE_AMP = False
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]


def split_dir(name: str) -> Path:
    for path in DATA.rglob(name):
        if path.is_dir() and (path / "real").is_dir() and (path / "fake").is_dir():
            return path
    raise FileNotFoundError(f"No '{name}' split with real/ and fake/ under {DATA}")


def sample_split(name: str, per_class: int, rng: random.Random) -> list[tuple[Path, int]]:
    base = split_dir(name)
    items: list[tuple[Path, int]] = []
    for folder, label in (("fake", FAKE), ("real", REAL)):
        files = sorted((base / folder).glob("*.jpg"))
        items += [(p, label) for p in rng.sample(files, min(per_class, len(files)))]
    rng.shuffle(items)
    return items


def sample_ffpp(split: str, per_class: int, rng: random.Random) -> list[tuple[Path, int]]:
    base = FFPP / split
    real = sorted((base / "Real").glob("*.jpg"))
    items = [(p, REAL) for p in rng.sample(real, min(per_class, len(real)))]
    types = sorted(p.name for p in base.iterdir() if p.is_dir() and p.name != "Real")
    share = per_class // len(types)
    for kind in types:
        files = sorted((base / kind).glob("*.jpg"))
        items += [(p, FAKE) for p in rng.sample(files, min(share, len(files)))]
    rng.shuffle(items)
    return items


class RandomJpeg:
    def __init__(self, p: float = 0.5, quality: tuple[int, int] = (40, 95)) -> None:
        self.p = p
        self.quality = quality

    def __call__(self, image: Image.Image) -> Image.Image:
        if random.random() > self.p:
            return image
        buf = io.BytesIO()
        image.save(buf, format="JPEG", quality=random.randint(*self.quality))
        buf.seek(0)
        return Image.open(buf).convert("RGB")


class RandomBlur:
    def __init__(self, p: float = 0.2) -> None:
        self.p = p

    def __call__(self, image: Image.Image) -> Image.Image:
        if random.random() > self.p:
            return image
        return image.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.3, 1.5)))


TRAIN_TF = transforms.Compose(
    [
        transforms.RandomResizedCrop(224, scale=(0.6, 1.0), ratio=(0.85, 1.15)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(0.2, 0.2, 0.2, 0.02),
        RandomBlur(),
        RandomJpeg(),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ]
)
EVAL_TF = transforms.Compose(
    [transforms.Resize((224, 224)), transforms.ToTensor(), transforms.Normalize(MEAN, STD)]
)


class Faces(Dataset):
    def __init__(self, items: list[tuple[Path, int]], tf: transforms.Compose) -> None:
        self.items = items
        self.tf = tf

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, i: int) -> tuple[torch.Tensor, int]:
        path, label = self.items[i]
        return self.tf(Image.open(path).convert("RGB")), label


@torch.no_grad()
def evaluate(model: nn.Module, loader: DataLoader, device: torch.device) -> dict:
    model.eval()
    scores, labels = [], []
    for x, y in loader:
        with torch.autocast(device.type, enabled=USE_AMP):
            logits = model(x.to(device, non_blocking=True))
        scores += torch.softmax(logits.float(), 1)[:, FAKE].cpu().tolist()
        labels += (y == FAKE).int().tolist()  # 1 = fake for the metrics
    s, t = np.array(scores), np.array(labels)
    return {"auc": float(roc_auc_score(t, s)), "acc@0.5": float(((s > 0.5) == t).mean())}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-class", type=int, default=20000, help="140k GAN faces per class")
    parser.add_argument("--ffpp-per-class", type=int, default=0, help="FF++ faces per class (0 = off)")
    parser.add_argument("--val-per-class", type=int, default=2000)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", default="efficientnet_b0_truesee_ft.pth", help="file name under small/")
    parser.add_argument("--amp", action="store_true", help="fp16 autocast (not on GTX 16xx)")
    args = parser.parse_args()
    global USE_AMP
    USE_AMP = args.amp and torch.cuda.is_available()
    out = ROOT / "small" / args.out
    log_path = ROOT / "results" / f"finetune_{Path(args.out).stem}.json"

    random.seed(SEED)
    torch.manual_seed(SEED)
    rng = random.Random(SEED)
    device = infer.device_name()
    train_items = sample_split("train", args.per_class, rng)
    val_sets = {"gan": sample_split("valid", args.val_per_class, rng)}
    if args.ffpp_per_class > 0:
        train_items += sample_ffpp("train", args.ffpp_per_class, rng)
        val_sets["ffpp"] = sample_ffpp("val", args.val_per_class, rng)
        rng.shuffle(train_items)
    sizes = {k: len(v) for k, v in val_sets.items()}
    print(f"Device: {device}  train={len(train_items)}  val={sizes}", flush=True)

    loader_opts = {"num_workers": args.workers, "pin_memory": True, "persistent_workers": args.workers > 0}
    train_dl = DataLoader(
        Faces(train_items, TRAIN_TF), batch_size=args.batch, shuffle=True, drop_last=True, **loader_opts
    )
    val_dls = {k: DataLoader(Faces(v, EVAL_TF), batch_size=64, **loader_opts) for k, v in val_sets.items()}

    def validate() -> dict:
        res = {k: evaluate(model, dl, device) for k, dl in val_dls.items()}
        res["mean_auc"] = float(np.mean([r["auc"] for r in res.values()]))
        return res

    def describe(res: dict) -> str:
        parts = [f"{k} AUC={v['auc']:.4f}" for k, v in res.items() if k != "mean_auc"]
        return "  ".join(parts) + f"  mean={res['mean_auc']:.4f}"

    model = infer.load_small(device)
    log = {"args": vars(args), "epochs": []}
    log["before"] = validate()
    print(f"before: {describe(log['before'])}", flush=True)

    head = list(model.classifier.parameters())
    optimizer = torch.optim.AdamW(
        [{"params": model.backbone.parameters(), "lr": args.lr}, {"params": head, "lr": args.lr * 10}],
        weight_decay=1e-4,
    )
    steps = args.epochs * len(train_dl)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=[args.lr, args.lr * 10], total_steps=steps, pct_start=0.1
    )
    scaler = torch.amp.GradScaler(enabled=USE_AMP)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)

    best = -1.0
    for epoch in range(1, args.epochs + 1):
        model.train()
        started, running = time.time(), 0.0
        for step, (x, y) in enumerate(train_dl, 1):
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast(device.type, enabled=USE_AMP):
                loss = loss_fn(model(x), y)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()
            running += loss.item()
            if step % 500 == 0:
                rate = step * args.batch / (time.time() - started)
                print(f"  epoch {epoch} step {step}/{len(train_dl)} loss={running / step:.4f} ({rate:.0f} img/s)", flush=True)
        val = validate()
        entry = {"epoch": epoch, "train_loss": running / len(train_dl), **val, "seconds": time.time() - started}
        log["epochs"].append(entry)
        print(f"epoch {epoch}: loss={entry['train_loss']:.4f}  {describe(val)}", flush=True)
        if val["mean_auc"] > best:
            best = val["mean_auc"]
            torch.save(model.state_dict(), out)
            print(f"  saved {out}", flush=True)

    log_path.parent.mkdir(exist_ok=True)
    log_path.write_text(json.dumps(log, indent=2), encoding="utf-8")
    print(f"best mean val AUC={best:.4f}; log at {log_path}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
