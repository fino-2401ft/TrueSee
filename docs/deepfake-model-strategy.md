# Deepfake model strategy (Roadmap Phase 15)

**Status**: Approved decision for Phase 15 kickoff. Not implementable before Phases 1–14 are confirmed and the owner explicitly starts Phase 15.

**Product**: TrueSee needs **deepfake detection** (verdict Real / Fake / Uncertain + confidence), not generation. See `prd.md` FR-AI-01 and Constitution Principle VI.

## Decision

| Approach | Decision |
| --- | --- |
| Train a detector from scratch | **Rejected** — cost, data, and accuracy risk too high for a solo capstone |
| Dual pretrained models (small on-device + large on server) | **Required** |
| User chooses which model to run | **Required** (with offline / consent constraints below) |
| Fine-tune pretrained weights | **Only after shipping** if measured domain gap on TrueSee media |

No model training occurs in the app. Server clips are deleted after analysis and **MUST NOT** be retained for training.

## Dual-model architecture

```text
User picks clip (≤ 10 s)
  → User picks model: On-device (Small) | Server (Large)
  → If Small: run local inference (works offline)
  → If Large: require network + per-upload consent → server inference
  → Show Real / Fake / Uncertain + confidence + which model ran
```

| Slot | Role | When usable | Target |
| --- | --- | --- | --- |
| **On-device (Small)** | **EfficientNet-B0** (quantized for mobile) | Always when the local runtime loads; **required** when offline | &lt; 15 s for a 10 s clip on mid-range Android |
| **Server (Large)** | Higher-accuracy path | Only when online **and** user selects it **and** consents to upload | Separate inference service; NestJS Deepfake module is the only caller |

Both slots use **pretrained** checkpoints (same task family preferred so scores are comparable after separate calibration). Do not train from scratch.

### User model choice

- The detect screen exposes an explicit model picker: **On-device (Small)** and **Server (Large)** (English UI labels).
- **Default selection**: On-device (Small) — privacy-first and offline-safe.
- Choosing Server (Large) while offline: Large is disabled / unavailable; app keeps Small selectable and explains that Large needs a connection.
- Choosing Server (Large) while online: show per-upload consent (which clip, why, that it leaves the device). Decline → no upload; user may switch to Small.
- Never auto-switch from Small to Large without the user selecting Large and consenting.
- Private history MUST store `routingMode` / model id used (Small vs Large), not only the verdict.

## Deferral gate (Phases 1–14)

Until Phase 15 starts:

- Do **not** add Deepfake NestJS modules, inference services, on-device model assets, detection APIs, or detection screens.
- Do **not** ship placeholder/mock detection UI or fabricated authenticity scores on posts.
- Brand copy may say the product is deepfake-aware; it must not claim a live detection result.
- Phase 15 starts only after Phases 1–14 exit criteria and an explicit owner request (`prd.md`, Constitution I).

Clip rule (aligned with PRD): analyzed clips **MUST NOT exceed 10 seconds**. Longer clips are rejected before analysis (no silent auto-trim).

## Recommended pipeline

```text
Pick Small (mobile) + Large (server) pretrained pair
  → Export Small to mobile runtime; deploy Large to inference service
  → Calibrate Real / Fake / Uncertain thresholds **per model**
  → Ship picker UI + consent for Large
  → Measure on TrueSee-like clips
  → Fine-tune only if domain gap is proven
```

- **Results**: private to the requesting user; never published on the post; never label an account as fake.
- **Disclaimer**: every result shows a limitation note and which model produced it.

## Pretrained model shortlist

Evaluate these (or successors with the same properties) at Phase 15 kickoff. Prefer a permissive license and a proven mobile export path for the Small slot (ONNX Runtime Mobile, TFLite, or ExecuTorch).

### On-device (Small) — **owner lock: EfficientNet-B0**

| Role | Model | Notes |
| --- | --- | --- |
| **Chosen Small** | **EfficientNet-B0** deepfake classifier (prefer INT8 / quantized export) | Frame-level; works for **image** (1 pass) and **video** (sample frames → aggregate). Target &lt; 15 s for a 10 s clip on mid-range Android after ONNX/TFLite export. |
| Latency fallback only | MesoNet (Meso-4) or MobileNet-class detector | Use only if B0 cannot meet the on-device latency budget after quantization. |

At Phase 15 kickoff: pick a concrete EfficientNet-B0 deepfake checkpoint (Hugging Face / research release), verify license for app bundling, export to ONNX Runtime Mobile or TFLite, and record URL + hash in the Phase 15 `plan.md`.

### Server (Large)

| Candidate | Why consider | License / notes (verify at kickoff) |
| --- | --- | --- |
| EfficientNet-B4 (DFDC / FaceForensics++-style) | Stronger accuracy; same family as Small B0 | Confirm checkpoint license |
| DeepfakeBench / FaceForensics++ Xception | Heavier academic baseline; good Large sibling | FaceForensics++ / research license terms |
| Ensemble of two Large backbones | Only if latency/cost still acceptable for demo | Prefer single Large model for v1 |

**Default Large pick for planning**: EfficientNet-B4 (same family as Small) or Xception if B4 weights/license are unsuitable.

**Reject for v1**: training from random init; closed commercial APIs as the *only* path; bundling the Large model on-device; auto-upload without consent.

### Kickoff checklist (lock before coding)

1. Exact EfficientNet-B0 (Small) + Large checkpoint URLs/hashes + licenses allowing redistribution / server use.
2. On-device runtime for EfficientNet-B0 (prefer ONNX Runtime Mobile or TFLite in an Expo/RN native module); prove INT8 path if FP32 misses latency.
3. Server inference language/runtime for Large (separate process; NestJS Deepfake module only).
4. Shared face-crop / frame-sample preprocessing where practical (document differences if any).
5. Eval set: public deepfake benchmarks **plus** mobile-compressed clips/images similar to TrueSee uploads.
6. Latency proof for EfficientNet-B0 Small on a mid-range Android device.
7. UI: model picker + consent copy for Large + history field for model/routing.

## Threshold calibration (ship before any fine-tune)

Do **not** invent verdicts. For **each** model, map score \(s \in [0,1]\) (probability of “fake”, or calibrated equivalent) to:

| Verdict | Rule (initial; tune on held-out eval) |
| --- | --- |
| Real | \(s &lt; t_{\text{low}}\) |
| Uncertain | \(t_{\text{low}} \le s \le t_{\text{high}}\) |
| Fake | \(s &gt; t_{\text{high}}\) |

Process:

1. Run each frozen pretrained model on the Phase 15 eval set.
2. Choose \(t_{\text{low}}, t_{\text{high}}\) **per model** (Small and Large may differ).
3. Prefer Uncertain over confident wrong calls.
4. Show a fixed limitation disclaimer with every result, naming the model used.
5. On model/runtime failure: explicit error state — never a fabricated score.

Record final thresholds in the Phase 15 `plan.md`.

## Fine-tune only if domain gap

Fine-tune **after** Phase 15 ships with calibrated pretrained weights, and only when measurement shows a gap, for example:

- Systematic false positives on real mobile-compressed faces/video.
- Systematic false negatives on generators common in the demo/eval distribution.
- Large shift vs public-benchmark accuracy on TrueSee-like clips.

Rules:

- Use a **small curated** labeled set (public datasets + owner-collected consented clips). Never retain user uploads from the product server for training.
- Prefer light fine-tuning / last-layer adaptation over full retrain; re-export and re-calibrate thresholds after any weight change.
- Fine-tune Small and Large independently if only one shows a gap.
- If no gap is measured, keep the pretrained checkpoints.

## Out of scope

- Live call stream analysis.
- Account-level “fake user” labels.
- In-app or server training on retained product clips.
- Starting Phase 15 during Phases 1–14.
- Running the Large model on-device, or the Small model as a silent auto-upgrade to Large.
