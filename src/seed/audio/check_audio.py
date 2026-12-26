"""Compare each MP3 with its IPA by letting a phoneme recogniser hear it.

Prints the files whose sounds differ most. This finds broken files; it does not
replace a person who listens.
"""

import argparse
import json
import re
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime as ort

SAMPLE_RATE = 16000
# Symbols of the recogniser (left) that mean the same as those of the data set.
SAME_SOUND = [
    ("ɾ", "t"), ("ᵻ", "ɪ"), ("ɐ", "ə"), ("ʌ", "ə"), ("ɚ", "ər"), ("ɝ", "ər"),
    ("ɜ", "ə"), ("ɹ", "r"), ("ɛ", "e"), ("g", "ɡ"), ("oʊ", "əʊ"), ("ɑ", "ɒ"),
    ("ɔ", "ɒ"), ("a", "æ"), ("i", "ɪ"), ("u", "ʊ"), ("ʔ", "t"), ("ɫ", "l"),
]  # fmt: skip


def simplify(text: str) -> str:
    text = re.sub(r"[/ˈˌː\s\u0329]", "", text)
    for symbol, same in SAME_SOUND:
        text = text.replace(symbol, same)
    return text.replace("rr", "r")


def distance(first: str, second: str) -> int:
    row = list(range(len(second) + 1))
    for i, a in enumerate(first, 1):
        previous, row[0] = row[0], i
        for j, b in enumerate(second, 1):
            cost = min(row[j] + 1, row[j - 1] + 1, previous + (a != b))
            previous, row[j] = row[j], cost
    return row[-1]


class Listener:
    def __init__(self, model_dir: Path):
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        self.session = ort.InferenceSession(model_dir / "model_int8.onnx", options)
        vocabulary = json.loads((model_dir / "vocab.json").read_text("utf-8"))
        self.symbols = {number: symbol for symbol, number in vocabulary.items()}

    def hear(self, file: Path) -> str:
        command = ["ffmpeg", "-v", "error", "-i", str(file), "-af", "apad=pad_dur=0.3"]
        command += ["-ar", str(SAMPLE_RATE), "-ac", "1", "-f", "f32le", "pipe:1"]
        raw = subprocess.run(command, capture_output=True, check=True).stdout
        audio = np.frombuffer(raw, dtype="<f4")
        audio = (audio - audio.mean()) / (audio.std() + 1e-7)
        scores = self.session.run(None, {"input_values": audio[None]})[0][0]
        best = scores.argmax(axis=-1)
        kept = best[np.insert(np.diff(best) != 0, 0, True)]
        return "".join(self.symbols[n] for n in kept if n > 3)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("list", type=Path)
    parser.add_argument("model_dir", type=Path)
    parser.add_argument("audio_dir", type=Path)
    parser.add_argument("--worst", type=int, default=25)
    arguments = parser.parse_args()

    items = [
        item
        for item in json.loads(arguments.list.read_text("utf-8"))
        if (arguments.audio_dir / item["file"]).exists()
    ]
    listener = Listener(arguments.model_dir)
    with ThreadPoolExecutor(2) as pool:
        heard = pool.map(lambda i: listener.hear(arguments.audio_dir / i["file"]), items)

    rows = defaultdict(list)
    for item, sounds in zip(items, heard):
        expected = simplify(item["ipa"])
        error = distance(expected, simplify(sounds)) / len(expected)
        rows[item["accent"]].append((error, item["terms"][0], item["ipa"], sounds))
    for accent, results in rows.items():
        errors = [row[0] for row in results]
        exact = sum(error == 0 for error in errors)
        print(f"{accent}: {len(errors)} files, mean {np.mean(errors):.3f}, {exact} equal")
        for error, term, ipa, sounds in sorted(results, reverse=True)[: arguments.worst]:
            print(f"  {error:.2f} {term} {ipa} heard {sounds}")


if __name__ == "__main__":
    main()
