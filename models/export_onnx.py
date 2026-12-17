"""Export the Small (B0-mix) detector to ONNX for the mobile app.

The exported graph takes face crops already resized to 224x224:
  input  "faces":      float32 [N, 224, 224, 3] RGB, NHWC, raw pixel values 0-255
                       (float, not uint8: onnxruntime-react-native takes uint8 on Android only)
  output "fake_score": float32 [N]              probability that the face is fake
ImageNet normalisation, the NHWC->NCHW transpose and the softmax are inside the
graph, so the app only crops, resizes and hands over pixels.

Two files are written:
  <out>.onnx       float32
  <out>.int8.onnx  static INT8 (QDQ), calibrated on validation faces (--int8)
Both are checked against PyTorch on test faces (140k + FF++) before you ship.

Usage (models/):
  .venv\\Scripts\\python.exe export_onnx.py
  .venv\\Scripts\\python.exe export_onnx.py --out ..\\TrueSeeFE\\assets\\models\\truesee_b0
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
from sklearn.metrics import roc_auc_score

import infer

ROOT = Path(__file__).resolve().parent
GAN = ROOT / "data" / "faces140k_full" / "real_vs_fake" / "real-vs-fake"
FFPP = ROOT / "data" / "ffpp_faces" / "dataset_processed_split"
SIZE = 224
FAKE_INDEX = 0  # Small checkpoint label order: class 0 = fake


class MobileDetector(nn.Module):
    def __init__(self, model: nn.Module) -> None:
        super().__init__()
        self.model = model
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1) * 255)
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1) * 255)

    def forward(self, faces: torch.Tensor) -> torch.Tensor:
        x = faces.permute(0, 3, 1, 2).float()
        x = (x - self.mean) / self.std
        return torch.softmax(self.model(x), dim=1)[:, FAKE_INDEX]


def face_pixels(path: Path) -> np.ndarray:
    """Same crop and resize as infer.py, returned as uint8 HWC RGB."""
    crop, _ = infer.detect_face_crop(infer.load_image(path))
    image = infer.bgr_to_pil(crop).resize((SIZE, SIZE), resample=2)  # bilinear, like Resize()
    return np.asarray(image, dtype=np.uint8)


def gather(split_gan: str, split_ffpp: str, per_class: int, seed: int) -> list[tuple[Path, int]]:
    rng = random.Random(seed)
    items = [(p, 0) for p in rng.sample(sorted((GAN / split_gan / "real").glob("*.jpg")), per_class)]
    items += [(p, 1) for p in rng.sample(sorted((GAN / split_gan / "fake").glob("*.jpg")), per_class)]
    items += [(p, 0) for p in rng.sample(sorted((FFPP / split_ffpp / "Real").glob("*.jpg")), per_class)]
    types = sorted(d.name for d in (FFPP / split_ffpp).iterdir() if d.is_dir() and d.name != "Real")
    for kind in types:
        files = sorted((FFPP / split_ffpp / kind).glob("*.jpg"))
        items += [(p, 1) for p in rng.sample(files, per_class // len(types))]
    return items


class CalibrationReader:
    def __init__(self, batches: list[np.ndarray]) -> None:
        self.batches = iter(batches)

    def get_next(self):
        batch = next(self.batches, None)
        return None if batch is None else {"faces": batch}


def run_onnx(path: Path, pixels: np.ndarray) -> np.ndarray:
    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    return np.concatenate([session.run(None, {"faces": pixels[i : i + 32]})[0] for i in range(0, len(pixels), 32)])


def quantize(fp32: Path, int8: Path, out: Path, calib_per_class: int) -> None:
    print("Preparing calibration faces (validation splits)")
    calib = np.stack([face_pixels(p) for p, _ in gather("valid", "val", calib_per_class, 99)]).astype(np.float32)
    from onnxruntime.quantization import CalibrationMethod, QuantFormat, QuantType, quantize_static
    from onnxruntime.quantization.shape_inference import quant_pre_process

    prepped = out.with_name(out.name + ".prep.onnx")
    quant_pre_process(str(fp32), str(prepped))
    quantize_static(
        # One face per batch: the percentile calibrator needs equal-shaped batches.
        str(prepped), str(int8), CalibrationReader([calib[i : i + 1] for i in range(len(calib))]),
        quant_format=QuantFormat.QDQ, activation_type=QuantType.QUInt8, weight_type=QuantType.QInt8,
        per_channel=True, calibrate_method=CalibrationMethod.Percentile,
    )
    prepped.unlink()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(ROOT / "export" / "truesee_b0"))
    parser.add_argument("--check-per-class", type=int, default=300)
    parser.add_argument("--calib-per-class", type=int, default=100)
    parser.add_argument("--int8", action="store_true", help="also write a static INT8 model (slow calibration)")
    args = parser.parse_args()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    fp32, int8 = out.with_suffix(".onnx"), out.with_name(out.name + ".int8.onnx")

    print(f"Exporting {infer.SMALL_WEIGHTS.name}")
    detector = MobileDetector(infer.load_small(torch.device("cpu"))).eval()
    dummy = torch.zeros(1, SIZE, SIZE, 3, dtype=torch.float32)
    torch.onnx.export(
        detector, (dummy,), str(fp32), input_names=["faces"], output_names=["fake_score"],
        dynamic_axes={"faces": {0: "n"}, "fake_score": {0: "n"}}, opset_version=17, dynamo=False,
    )

    if args.int8:
        quantize(fp32, int8, out, args.calib_per_class)

    print("Checking against PyTorch on test faces")

    items = gather("test", "test", args.check_per_class, 7)
    pixels = np.stack([face_pixels(p) for p, _ in items]).astype(np.float32)
    labels = np.array([y for _, y in items])
    with torch.no_grad():
        reference = np.concatenate(
            [detector(torch.from_numpy(pixels[i : i + 32])).numpy() for i in range(0, len(pixels), 32)]
        )
    low, high = infer.THRESHOLDS["small"]

    def verdicts(s: np.ndarray) -> np.ndarray:
        return np.where(s < low, 0, np.where(s > high, 2, 1))

    report = {"weights": infer.SMALL_WEIGHTS.name, "n": int(len(items)), "thresholds": [low, high]}
    report["pytorch"] = {"auc": float(roc_auc_score(labels, reference))}
    for name, path in (("onnx_fp32", fp32), ("onnx_int8", int8)):
        if not path.is_file():
            continue
        scores = run_onnx(path, pixels)
        report[name] = {
            "size_mb": round(path.stat().st_size / 1e6, 2),
            "auc": float(roc_auc_score(labels, scores)),
            "max_abs_diff": float(np.abs(scores - reference).max()),
            "mean_abs_diff": float(np.abs(scores - reference).mean()),
            "same_verdict": float((verdicts(scores) == verdicts(reference)).mean()),
        }
    print(json.dumps(report, indent=2))
    (ROOT / "results" / "onnx_export.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
