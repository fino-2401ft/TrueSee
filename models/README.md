# Local deepfake models (research / capstone)

This folder holds **detection** checkpoints and a desktop inference CLI.
It is **not** the Phase 15 app feature. Product UI, NestJS modules, and on-device
runtimes still wait for Roadmap Phase 15.

Weights are large and licensed for research/education. They are git-ignored.

## Checkpoints

| Slot | File | Source |
| --- | --- | --- |
| Small, default | `small/efficientnet_b0_truesee_mix.pth` | TrueSee fine-tune of the Charvig B0 (section 5), not downloadable: train it locally |
| Small, original | `small/efficientnet_b0_deepfake.pth` | [Charvig1905/Deepfake_models](https://huggingface.co/Charvig1905/Deepfake_models) EfficientNet-B0, used when the fine-tune is missing |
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

Thresholds live in `THRESHOLDS` in `infer.py`. Small (B0-mix): Real if fake-score
&lt; 0.09, Fake if &gt; 0.61, otherwise Uncertain, calibrated on validation data with
`calibrate.py` so that at most 2% of fakes are called Real and at most 2% of real
faces are called Fake. Large (B4) still uses the uncalibrated 0.40 / 0.60.

Results are a research signal with a limitation disclaimer. They are not forensic proof
and must not label any user account.

## Face crop

If OpenCV finds a face, that crop is classified. If no face is found, the full frame is
used and the CLI prints a warning.

## 5. Evaluation and fine-tuning

Datasets (Kaggle, research use; cite the original papers). They go under
`models/data/`, which is git-ignored. Downloading needs a Kaggle API token in
`KAGGLE_API_TOKEN`; never commit it.

| Folder | Kaggle dataset | Used for |
| --- | --- | --- |
| `data/faces140k_full` | `xhlulu/140k-real-and-fake-faces` (StyleGAN faces, 4 GB) | train / valid / test |
| `data/ffpp_faces` | `gradientvoyager/faceforensics-c23-extracted-faces-100k` (FF++ C23 face crops, split by source video, 2.5 GB) | train / val / test |
| `data/dfdc` | `krishna191919/dfdc-train-sample-dataset` (400 DFDC clips) | test only |

Scripts (run from `models/`):

| Script | What it does |
| --- | --- |
| `eval_baseline.py` | Scores models on DFDC videos and 140k test faces (`--tag`, `--models`, `--sets`) |
| `eval_ffpp.py` | Scores every Small variant and the Large model on FF++ test, per manipulation type |
| `finetune_small.py` | Fine-tunes B0 on 140k and optionally FF++, keeps the epoch with the best mean validation AUC |
| `calibrate.py` | Picks the Real / Fake thresholds on validation data |
| `eval_app_pipeline.py` | Scores all 400 DFDC clips with the mobile app's rule (frames without a face are skipped) |

Train the default Small model (about 30 minutes on a GTX 1650; fp16 gives NaN on
GTX 16xx cards, so training runs in fp32 with batch 16):

```powershell
.\.venv\Scripts\python.exe finetune_small.py --per-class 15000 --ffpp-per-class 15000 --batch 16 --out efficientnet_b0_truesee_mix.pth
```

Test results (AUC; data never used for training or model selection;
summaries in `results/*.json`):

| Test set | B0 original | B0 GAN-only fine-tune | **B0-mix (default)** | B4 |
| --- | --- | --- | --- | --- |
| 140k StyleGAN faces (2,000 images) | 0.482 | 0.999 | **1.000** | 0.465 |
| FF++ C23, all 6 types (2,800 images) | 0.623 | 0.448 | **0.971** | 0.905 * |
| DFDC (154 videos, unseen dataset) | 0.914 ** | 0.481 | 0.800 | 0.781 |

\* B4 was trained on FF++, so this is in-domain. \*\* The original B0 was probably
trained on DFDC; on FF++ it reaches only 0.623.

With the 0.09 / 0.61 thresholds, B0-mix is wrong on 0.4% of 140k faces, 3% of
FF++ faces and 4% of DFDC videos, and says Uncertain on 3%, 14% and 69% of them.
The app skips frames without a face and needs at least 3 face frames, while `infer.py` scores
the full frame instead. With the app's rule on all 400 DFDC clips (`results/app_pipeline_dfdc.json`,
Haar faces, PC decoding): 371 clips scored, AUC 0.861 (0.831 for `infer.py` on the same clips),
2.7% wrong, 57% Uncertain, 94% correct when it decides. It flags 43% of the fakes. The phone uses
ML Kit instead of Haar, so its scores differ slightly.

Unseen video sources (DFDC) mostly land in Uncertain: the model is not trained on
diffusion images, lip-sync or full-body fakes, and it only looks at the face.
