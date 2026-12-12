# Local deepfake models (research / capstone)

This folder holds **detection** checkpoints and a desktop inference CLI.
It is **not** the Phase 15 app feature. Product UI, NestJS modules, and on-device
runtimes still wait for Roadmap Phase 15.

Weights are large and licensed for research/education. They are git-ignored.

## Checkpoints

| Slot | File | Source |
| --- | --- | --- |
| Small (on-device later) | `small/efficientnet_b0_deepfake.pth` | [Charvig1905/Deepfake_models](https://huggingface.co/Charvig1905/Deepfake_models) EfficientNet-B0 |
| Large (server later) | `large/effnb4_best.pth` | [DeepfakeBench v1.0.1](https://github.com/SCLBD/DeepfakeBench/releases/tag/v1.0.1) |

The earlier Xicor9 B0 checkpoint flagged real portraits as Fake on this machine, so the local Small slot now uses the Charvig B0 weights.

Direct URLs:

- Small: https://huggingface.co/Charvig1905/Deepfake_models/resolve/main/efficientnet_b0_deepfake.pth
- Large: https://github.com/SCLBD/DeepfakeBench/releases/download/v1.0.1/effnb4_best.pth

## 1. Download (PowerShell, from repo root)

```powershell
.\models\download.ps1
```

Manual download also works: save the two files into `models/small/` and `models/large/`
with the names in the table above.

## 2. Python environment (once)

Use **Python 3.11** (`py -3.11`). Do not use Anaconda 3.13 for this CLI.

```powershell
py -3.11 -m venv models\.venv
.\models\.venv\Scripts\python.exe -m pip install --upgrade pip
.\models\.venv\Scripts\python.exe -m pip install -r models\requirements.txt
```

If `pip` cannot resolve CPU/CUDA torch, install CPU wheels first:

```powershell
.\models\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.\models\.venv\Scripts\python.exe -m pip install -r models\requirements.txt
```

## 3. Image import UI

From the repo root:

```powershell
.\models\.venv\Scripts\python.exe models\ui_image.py
```

Click **Import image**, pick a JPG/PNG/WEBP/BMP, choose Small / Large / Both, then **Run detection**.

## 4. Run inference (CLI)

Image or video (`.jpg`, `.png`, `.webp`, `.mp4`, `.mov`, `.avi`, `.webm`):

```powershell
.\models\.venv\Scripts\python.exe models\infer.py --input path\to\photo.jpg --model both
.\models\.venv\Scripts\python.exe models\infer.py --input path\to\clip.mp4 --model small
.\models\.venv\Scripts\python.exe models\infer.py --input path\to\clip.mp4 --model large
```

Videos longer than 10 seconds are rejected (same product rule as Phase 15).
For video the CLI samples up to 16 frames, crops the largest face, averages the fake
score, and maps it to **Real / Fake / Uncertain**.

Provisional thresholds (not calibrated yet): Real if fake-score &lt; 0.40,
Fake if fake-score &gt; 0.60, otherwise Uncertain.

Results are a research signal with a limitation disclaimer. They are not forensic proof
and must not label any user account.

## Face crop

If OpenCV finds a face, that crop is classified. If no face is found, the full frame is
used and the CLI prints a warning.
