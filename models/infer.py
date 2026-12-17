"""Local TrueSee deepfake detection CLI (image or video). Research use only."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

ROOT = Path(__file__).resolve().parent
# Small = EfficientNet-B0. Default is the TrueSee fine-tune on 140k GAN faces +
# FF++ (finetune_small.py); the original Hugging Face checkpoint is the
# fallback when the fine-tune is not on disk. TRUESEE_SMALL_WEIGHTS overrides both.
_SMALL_MIX = ROOT / "small" / "efficientnet_b0_truesee_mix.pth"
_SMALL_ORIGINAL = ROOT / "small" / "efficientnet_b0_deepfake.pth"
SMALL_WEIGHTS = Path(
    os.environ.get("TRUESEE_SMALL_WEIGHTS", _SMALL_MIX if _SMALL_MIX.is_file() else _SMALL_ORIGINAL)
)
LARGE_WEIGHTS = ROOT / "large" / "effnb4_best.pth"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
MAX_VIDEO_SECONDS = 10.0
MAX_FRAMES = 16
# Verdict thresholds on the fake score: Real < low, Fake > high, else Uncertain.
# Small (B0-mix): calibrate.py on validation data, <=2% of fakes called Real and
# <=2% of real faces called Fake (results/thresholds.json).
# Large (B4): not calibrated yet, generic values.
THRESHOLDS = {"small": (0.09, 0.61), "large": (0.40, 0.60)}
T_LOW, T_HIGH = THRESHOLDS["small"]

DISCLAIMER = (
    "Limitation: this is a research signal, not forensic proof. "
    "Do not treat the verdict as identity or account labeling."
)


def verdict_from_score(score: float, model_name: str = "small") -> str:
    low, high = THRESHOLDS[model_name]
    if score < low:
        return "Real"
    if score > high:
        return "Fake"
    return "Uncertain"


def device_name() -> torch.device:
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def unwrap_state_dict(raw: object, strip_backbone_prefix: bool = False) -> dict:
    if isinstance(raw, dict) and "state_dict" in raw and isinstance(raw["state_dict"], dict):
        raw = raw["state_dict"]
    if not isinstance(raw, dict):
        raise TypeError("Checkpoint is not a state dict")
    cleaned = {}
    for key, value in raw.items():
        name = key
        if name.startswith("module."):
            name = name[len("module.") :]
        if strip_backbone_prefix and name.startswith("backbone."):
            name = name[len("backbone.") :]
        cleaned[name] = value
    return cleaned


class SmallEfficientNetB0(nn.Module):
    """timm EfficientNet-B0 backbone + 2-class head used by the local Small checkpoint."""

    def __init__(self) -> None:
        super().__init__()
        import timm

        self.backbone = timm.create_model("efficientnet_b0", pretrained=False, num_classes=0)
        self.classifier = nn.Sequential(nn.Dropout(0.2), nn.Linear(1280, 2))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.classifier(self.backbone(x))


def load_small(device: torch.device) -> nn.Module:
    if not SMALL_WEIGHTS.is_file():
        raise FileNotFoundError(f"Missing Small weights: {SMALL_WEIGHTS}")
    model = SmallEfficientNetB0()
    raw = torch.load(SMALL_WEIGHTS, map_location="cpu", weights_only=False)
    state = unwrap_state_dict(raw, strip_backbone_prefix=False)
    missing, unexpected = model.load_state_dict(state, strict=False)
    if missing:
        raise RuntimeError(f"Small checkpoint missing keys: {missing[:8]}")
    if unexpected:
        print(f"Note: ignored {len(unexpected)} unexpected Small checkpoint keys.")
    model.to(device)
    model.eval()
    return model


class LargeEfficientNetB4(nn.Module):
    """DeepfakeBench EfficientNet-B4 detector backbone (efficientnet_pytorch)."""

    def __init__(self) -> None:
        super().__init__()
        from efficientnet_pytorch import EfficientNet

        self.efficientnet = EfficientNet.from_name("efficientnet-b4")
        self.efficientnet._fc = nn.Identity()
        self.last_layer = nn.Linear(1792, 2)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feats = self.efficientnet.extract_features(x)
        pooled = torch.nn.functional.adaptive_avg_pool2d(feats, (1, 1)).flatten(1)
        return self.last_layer(pooled)


def load_large(device: torch.device) -> nn.Module:
    if not LARGE_WEIGHTS.is_file():
        raise FileNotFoundError(f"Missing Large weights: {LARGE_WEIGHTS}")
    model = LargeEfficientNetB4()
    state = unwrap_state_dict(
        torch.load(LARGE_WEIGHTS, map_location="cpu", weights_only=False),
        strip_backbone_prefix=True,
    )
    missing, unexpected = model.load_state_dict(state, strict=False)
    important_missing = [
        k
        for k in missing
        if k.startswith("efficientnet.") or k.startswith("last_layer.")
    ]
    if important_missing:
        raise RuntimeError(
            "Large checkpoint did not match DeepfakeBench EfficientNet-B4. "
            f"Missing keys example: {important_missing[:8]}"
        )
    if unexpected:
        print(f"Note: ignored {len(unexpected)} unexpected checkpoint keys.")
    model.to(device)
    model.eval()
    return model


def detect_face_crop(bgr: np.ndarray) -> tuple[np.ndarray, bool]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    detector = cv2.CascadeClassifier(cascade_path)
    faces = detector.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(48, 48))
    if len(faces) == 0:
        return bgr, False
    x, y, w, h = max(faces, key=lambda box: box[2] * box[3])
    pad = int(0.2 * max(w, h))
    y1 = max(0, y - pad)
    x1 = max(0, x - pad)
    y2 = min(bgr.shape[0], y + h + pad)
    x2 = min(bgr.shape[1], x + w + pad)
    return bgr[y1:y2, x1:x2], True


def bgr_to_pil(bgr: np.ndarray) -> Image.Image:
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    return Image.fromarray(rgb)


def tensor_small(image: Image.Image, device: torch.device) -> torch.Tensor:
    transform = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )
    return transform(image).unsqueeze(0).to(device)


def tensor_large(image: Image.Image, device: torch.device) -> torch.Tensor:
    transform = transforms.Compose(
        [
            transforms.Resize((256, 256)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5]),
        ]
    )
    return transform(image).unsqueeze(0).to(device)


@torch.no_grad()
def fake_score(model: nn.Module, batch: torch.Tensor, model_name: str) -> float:
    logits = model(batch)
    probs = torch.softmax(logits, dim=1)[0]
    # Measured on the local smoke set: Small class 0 = fake, class 1 = real.
    # Large DeepfakeBench uses class 1 = fake.
    fake_index = 0 if model_name == "small" else 1
    return float(probs[fake_index].item())


def load_image(path: Path) -> np.ndarray:
    data = np.fromfile(str(path), dtype=np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"Could not read image: {path}")
    return image


def sample_video_frames(path: Path) -> tuple[list[np.ndarray], dict]:
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError(f"Could not open video: {path}")
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = (frame_count / fps) if fps > 0 and frame_count > 0 else 0.0
    if duration > MAX_VIDEO_SECONDS + 0.05:
        cap.release()
        raise ValueError(
            f"Video is {duration:.1f}s. Clips longer than {MAX_VIDEO_SECONDS:.0f}s are rejected."
        )
    if frame_count <= 0:
        frames = []
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frames.append(frame)
        cap.release()
        if not frames:
            raise ValueError(f"No frames in video: {path}")
        if fps <= 0:
            fps = 25.0
        duration = len(frames) / fps
        if duration > MAX_VIDEO_SECONDS + 0.05:
            raise ValueError(
                f"Video is {duration:.1f}s. Clips longer than {MAX_VIDEO_SECONDS:.0f}s are rejected."
            )
        indices = np.linspace(0, len(frames) - 1, num=min(MAX_FRAMES, len(frames)), dtype=int)
        sampled = [frames[i] for i in indices]
    else:
        take = min(MAX_FRAMES, frame_count)
        indices = np.linspace(0, frame_count - 1, num=take, dtype=int)
        sampled = []
        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, frame = cap.read()
            if ok and frame is not None:
                sampled.append(frame)
        cap.release()
        if not sampled:
            raise ValueError(f"Could not sample frames from: {path}")
    meta = {
        "fps": fps,
        "frame_count": frame_count if frame_count > 0 else len(sampled),
        "duration_s": duration,
        "sampled": len(sampled),
    }
    return sampled, meta


def score_frames(
    frames_bgr: list[np.ndarray],
    model_name: str,
    model: nn.Module,
    device: torch.device,
) -> tuple[float, int]:
    scores: list[float] = []
    faces_found = 0
    for frame in frames_bgr:
        crop, found = detect_face_crop(frame)
        if found:
            faces_found += 1
        pil = bgr_to_pil(crop)
        batch = tensor_small(pil, device) if model_name == "small" else tensor_large(pil, device)
        scores.append(fake_score(model, batch, model_name))
    return float(np.mean(scores)), faces_found


def print_result(model_name: str, score: float, faces: int, total: int) -> None:
    label = "On-device (Small / EfficientNet-B0)" if model_name == "small" else (
        "Server (Large / EfficientNet-B4)"
    )
    print(f"Model: {label}")
    print(f"Fake score: {score:.4f}  (0=real-leaning, 1=fake-leaning)")
    print(f"Verdict: {verdict_from_score(score, model_name)}")
    print(f"Faces cropped: {faces}/{total} frames")
    print(DISCLAIMER)


def analyze_image(path: Path, model_choice: str = "both") -> dict:
    """Run image detection and return structured results for CLI/UI."""
    suffix = path.suffix.lower()
    if suffix not in IMAGE_EXTS:
        raise ValueError(f"Unsupported image type {suffix}. Use {sorted(IMAGE_EXTS)}.")
    frame = load_image(path)
    crop, face_found = detect_face_crop(frame)
    device = device_name()
    names = ["small", "large"] if model_choice == "both" else [model_choice]
    results = []
    for name in names:
        model = load_small(device) if name == "small" else load_large(device)
        score, faces = score_frames([frame], name, model, device)
        results.append(
            {
                "model": name,
                "label": "On-device (Small / EfficientNet-B0)"
                if name == "small"
                else "Server (Large / EfficientNet-B4)",
                "fake_score": score,
                "verdict": verdict_from_score(score, name),
                "faces": faces,
                "frames": 1,
            }
        )
    return {
        "path": str(path),
        "device": str(device),
        "face_found": face_found,
        "crop_bgr": crop,
        "results": results,
        "disclaimer": DISCLAIMER,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run TrueSee local deepfake detection on an image or video."
    )
    parser.add_argument("--input", required=True, help="Path to image or video")
    parser.add_argument(
        "--model",
        choices=["small", "large", "both"],
        default="both",
        help="Which checkpoint to run",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    path = Path(args.input).expanduser().resolve()
    if not path.is_file():
        print(f"File not found: {path}", file=sys.stderr)
        return 1

    suffix = path.suffix.lower()
    if suffix in IMAGE_EXTS:
        frames = [load_image(path)]
        kind = "image"
        meta = {"sampled": 1, "duration_s": None}
    elif suffix in VIDEO_EXTS:
        frames, meta = sample_video_frames(path)
        kind = "video"
    else:
        print(
            f"Unsupported type {suffix}. Use image {sorted(IMAGE_EXTS)} or video {sorted(VIDEO_EXTS)}.",
            file=sys.stderr,
        )
        return 1

    device = device_name()
    print(f"Input: {path}")
    print(f"Kind: {kind}")
    if kind == "video":
        print(
            f"Video: {meta['duration_s']:.2f}s, sampled {meta['sampled']} frames "
            f"(max {MAX_VIDEO_SECONDS:.0f}s / {MAX_FRAMES} frames)"
        )
    print(f"Device: {device}")
    for name, (low, high) in THRESHOLDS.items():
        print(f"Thresholds {name}: Real < {low:.2f}, Uncertain {low:.2f}-{high:.2f}, Fake > {high:.2f}")
    print("---")

    models_to_run = ["small", "large"] if args.model == "both" else [args.model]
    for name in models_to_run:
        model = load_small(device) if name == "small" else load_large(device)
        score, faces = score_frames(frames, name, model, device)
        print_result(name, score, faces, len(frames))
        print("---")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
