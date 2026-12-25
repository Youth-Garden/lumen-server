"""Make one MP3 per item of the list written by "pnpm audio:list".

Files that already exist are skipped, so a stopped run can be continued.
"""

import argparse
import json
import subprocess
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

SAMPLE_RATE = 24000
VOICES = {"us": "af_heart", "uk": "bf_emma"}
SILENCE = 0.01
PADDING = int(0.06 * SAMPLE_RATE)
TARGET_RMS = 0.1
MAX_PEAK = 0.95


class Speaker:
    def __init__(self, model_dir: Path, threads: int, voices: dict[str, str]):
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        self.session = ort.InferenceSession(
            model_dir / "model.onnx", options, providers=["CPUExecutionProvider"]
        )
        tokenizer = json.loads((model_dir / "tokenizer.json").read_text("utf-8"))
        self.vocabulary = tokenizer["model"]["vocab"]
        self.styles = {
            accent: np.fromfile(
                model_dir / "voices" / f"{voice}.bin", dtype=np.float32
            ).reshape(-1, 1, 256)
            for accent, voice in voices.items()
        }

    def say(self, phonemes: str, accent: str) -> np.ndarray:
        # The full stop gives a single word the falling tone of a statement.
        tokens = [self.vocabulary[symbol] for symbol in f"{phonemes}."]
        audio = self.session.run(
            None,
            {
                "input_ids": np.array([[0, *tokens, 0]], dtype=np.int64),
                "style": self.styles[accent][len(tokens)],
                "speed": np.array([1.0], dtype=np.float32),
            },
        )[0]
        return level(trim(audio.squeeze()))


def trim(audio: np.ndarray) -> np.ndarray:
    loud = np.flatnonzero(np.abs(audio) > SILENCE)
    if loud.size == 0:
        raise ValueError("silent audio")
    return audio[max(loud[0] - PADDING, 0) : loud[-1] + PADDING]


def level(audio: np.ndarray) -> np.ndarray:
    gain = TARGET_RMS / np.sqrt(np.mean(audio**2))
    return audio * min(gain, MAX_PEAK / np.max(np.abs(audio)))


def write_mp3(audio: np.ndarray, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".part")
    command = "ffmpeg -v error -y -f f32le -ac 1 -i pipe:0 -b:a 48k -f mp3".split()
    command[6:6] = ["-ar", str(SAMPLE_RATE)]
    subprocess.run(
        [*command, str(partial)], input=audio.astype("<f4").tobytes(), check=True
    )
    partial.replace(target)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("list", type=Path)
    parser.add_argument("model_dir", type=Path)
    parser.add_argument("output_dir", type=Path)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--us", default=VOICES["us"])
    parser.add_argument("--uk", default=VOICES["uk"])
    parser.add_argument("--limit-seconds", type=float, default=150)
    arguments = parser.parse_args()

    items = json.loads(arguments.list.read_text("utf-8"))
    waiting = [i for i in items if not (arguments.output_dir / i["file"]).exists()]
    voices = {"us": arguments.us, "uk": arguments.uk}
    speaker = Speaker(arguments.model_dir, arguments.threads, voices)
    started = time.perf_counter()
    made = 0
    for item in waiting:
        if time.perf_counter() - started > arguments.limit_seconds:
            break
        audio = speaker.say(item["phonemes"], item["accent"])
        write_mp3(audio, arguments.output_dir / item["file"])
        made += 1
    print(
        f"{made} files in {time.perf_counter() - started:.1f} s, "
        f"{len(waiting) - made} left; CPU {time.process_time():.1f} s"
    )


if __name__ == "__main__":
    main()
