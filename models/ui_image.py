"""Desktop UI: import an image and run TrueSee local deepfake detection."""

from __future__ import annotations

import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

import cv2
from PIL import Image, ImageTk

from infer import IMAGE_EXTS, T_HIGH, T_LOW, analyze_image

ROOT = Path(__file__).resolve().parent
SAMPLES = ROOT / "samples"

INK = "#0B1F2A"
SLATE = "#4A5F6B"
MIST = "#E8F0F4"
WHITE = "#FFFFFF"
CYAN = "#0B8A82"
BLUE = "#0B5F9E"
REAL = "#0B7A72"
FAKE = "#C0392B"
UNCERTAIN = "#B8860B"


class ImageDetectApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("TrueSee — Image detection")
        self.geometry("980x680")
        self.minsize(860, 600)
        self.configure(bg=MIST)

        self.image_path: Path | None = None
        self.preview_photo: ImageTk.PhotoImage | None = None
        self.busy = False

        self._build()

    def _build(self) -> None:
        header = tk.Frame(self, bg=INK, padx=24, pady=18)
        header.pack(fill="x")
        tk.Label(
            header,
            text="TrueSee",
            fg=WHITE,
            bg=INK,
            font=("Segoe UI", 22, "bold"),
        ).pack(anchor="w")
        tk.Label(
            header,
            text="Local image import and deepfake detection  ·  research use only",
            fg="#C5D4DE",
            bg=INK,
            font=("Segoe UI", 10),
        ).pack(anchor="w")

        body = tk.Frame(self, bg=MIST, padx=20, pady=16)
        body.pack(fill="both", expand=True)

        left = tk.Frame(body, bg=WHITE, highlightbackground="#D5E0E6", highlightthickness=1)
        left.pack(side="left", fill="both", expand=True, padx=(0, 12))

        right = tk.Frame(body, bg=WHITE, width=340, highlightbackground="#D5E0E6", highlightthickness=1)
        right.pack(side="right", fill="y")
        right.pack_propagate(False)

        tk.Label(
            left,
            text="Image",
            fg=INK,
            bg=WHITE,
            font=("Segoe UI", 12, "bold"),
        ).pack(anchor="w", padx=16, pady=(14, 8))

        self.preview = tk.Label(
            left,
            text="No image imported yet.\nUse Import image.",
            fg=SLATE,
            bg="#F4F8FA",
            font=("Segoe UI", 11),
            width=56,
            height=22,
        )
        self.preview.pack(fill="both", expand=True, padx=16, pady=(0, 12))

        self.path_var = tk.StringVar(value="No file selected")
        tk.Label(
            left,
            textvariable=self.path_var,
            fg=SLATE,
            bg=WHITE,
            font=("Segoe UI", 9),
            wraplength=520,
            justify="left",
        ).pack(anchor="w", padx=16, pady=(0, 14))

        tk.Label(
            right,
            text="Actions",
            fg=INK,
            bg=WHITE,
            font=("Segoe UI", 12, "bold"),
        ).pack(anchor="w", padx=16, pady=(14, 8))

        tk.Button(
            right,
            text="Import image",
            command=self.import_image,
            bg=BLUE,
            fg=WHITE,
            activebackground="#094E82",
            activeforeground=WHITE,
            relief="flat",
            font=("Segoe UI", 11, "bold"),
            padx=12,
            pady=8,
            cursor="hand2",
        ).pack(fill="x", padx=16)

        tk.Label(
            right,
            text="Model",
            fg=SLATE,
            bg=WHITE,
            font=("Segoe UI", 9, "bold"),
        ).pack(anchor="w", padx=16, pady=(16, 4))

        self.model_var = tk.StringVar(value="both")
        for value, label in (
            ("small", "On-device (Small / EfficientNet-B0)"),
            ("large", "Server (Large / EfficientNet-B4)"),
            ("both", "Both models"),
        ):
            tk.Radiobutton(
                right,
                text=label,
                value=value,
                variable=self.model_var,
                bg=WHITE,
                fg=INK,
                activebackground=WHITE,
                selectcolor=WHITE,
                font=("Segoe UI", 9),
                anchor="w",
            ).pack(fill="x", padx=16)

        self.analyze_btn = tk.Button(
            right,
            text="Run detection",
            command=self.run_detection,
            bg=CYAN,
            fg=WHITE,
            activebackground="#0A746E",
            activeforeground=WHITE,
            relief="flat",
            font=("Segoe UI", 11, "bold"),
            padx=12,
            pady=8,
            cursor="hand2",
            state="disabled",
        )
        self.analyze_btn.pack(fill="x", padx=16, pady=(16, 8))

        self.status_var = tk.StringVar(value="Import an image to start.")
        tk.Label(
            right,
            textvariable=self.status_var,
            fg=SLATE,
            bg=WHITE,
            font=("Segoe UI", 9),
            wraplength=300,
            justify="left",
        ).pack(anchor="w", padx=16)

        ttk.Separator(right).pack(fill="x", padx=16, pady=12)

        tk.Label(
            right,
            text="Result",
            fg=INK,
            bg=WHITE,
            font=("Segoe UI", 12, "bold"),
        ).pack(anchor="w", padx=16, pady=(0, 8))

        self.result_box = tk.Text(
            right,
            height=14,
            wrap="word",
            font=("Segoe UI", 9),
            bg="#F4F8FA",
            fg=INK,
            relief="flat",
            padx=10,
            pady=10,
        )
        self.result_box.pack(fill="both", expand=True, padx=16, pady=(0, 16))
        self.result_box.insert(
            "1.0",
            "Verdicts use provisional thresholds:\n"
            f"Real < {T_LOW:.2f}, Uncertain {T_LOW:.2f}–{T_HIGH:.2f}, Fake > {T_HIGH:.2f}.\n\n"
            "Results are a research signal, not forensic proof.",
        )
        self.result_box.configure(state="disabled")

    def import_image(self) -> None:
        filetypes = [
            ("Images", "*.jpg *.jpeg *.png *.webp *.bmp"),
            ("All files", "*.*"),
        ]
        initial = str(SAMPLES if SAMPLES.is_dir() else ROOT)
        chosen = filedialog.askopenfilename(
            title="Import image",
            initialdir=initial,
            filetypes=filetypes,
        )
        if not chosen:
            return
        path = Path(chosen)
        if path.suffix.lower() not in IMAGE_EXTS:
            messagebox.showerror("Unsupported file", "Please import a JPG, PNG, WEBP, or BMP image.")
            return
        self.image_path = path
        self.path_var.set(str(path))
        self._show_preview(path)
        self.analyze_btn.configure(state="normal")
        self.status_var.set("Image imported. Choose a model and run detection.")
        self._set_result(
            "Image ready.\nClick Run detection to analyze this file.",
        )

    def _show_preview(self, path: Path) -> None:
        image = Image.open(path).convert("RGB")
        image.thumbnail((560, 420))
        self.preview_photo = ImageTk.PhotoImage(image)
        self.preview.configure(image=self.preview_photo, text="", width=image.width, height=image.height)

    def run_detection(self) -> None:
        if self.busy or self.image_path is None:
            return
        self.busy = True
        self.analyze_btn.configure(state="disabled")
        self.status_var.set("Running detection… this can take a few seconds on CPU.")
        path = self.image_path
        choice = self.model_var.get()
        threading.Thread(target=self._detect_worker, args=(path, choice), daemon=True).start()

    def _detect_worker(self, path: Path, choice: str) -> None:
        try:
            payload = analyze_image(path, choice)
            self.after(0, lambda: self._on_success(payload))
        except Exception as exc:  # noqa: BLE001 — UI must surface any inference error
            self.after(0, lambda: self._on_error(str(exc)))

    def _on_success(self, payload: dict) -> None:
        self.busy = False
        self.analyze_btn.configure(state="normal")
        face_note = "Face cropped." if payload["face_found"] else "No face found; full image was scored."
        self.status_var.set(f"Done on {payload['device']}. {face_note}")

        lines = [f"File: {payload['path']}", face_note, ""]
        for item in payload["results"]:
            lines.append(item["label"])
            lines.append(f"  Fake score: {item['fake_score']:.4f}")
            lines.append(f"  Verdict: {item['verdict']}")
            lines.append("")
        lines.append(payload["disclaimer"])
        self._set_result("\n".join(lines))

        crop = payload.get("crop_bgr")
        if crop is not None and crop.size:
            rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
            image = Image.fromarray(rgb)
            image.thumbnail((560, 420))
            self.preview_photo = ImageTk.PhotoImage(image)
            self.preview.configure(image=self.preview_photo, text="")

    def _on_error(self, message: str) -> None:
        self.busy = False
        self.analyze_btn.configure(state="normal")
        self.status_var.set("Detection failed.")
        self._set_result(f"Error:\n{message}")
        messagebox.showerror("Detection failed", message)

    def _set_result(self, text: str) -> None:
        self.result_box.configure(state="normal")
        self.result_box.delete("1.0", "end")
        self.result_box.insert("1.0", text)
        self.result_box.configure(state="disabled")


def main() -> None:
    app = ImageDetectApp()
    app.mainloop()


if __name__ == "__main__":
    main()
