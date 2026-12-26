# Vocabulary Audio Generation (SEED-06)

Audio files for the vocabulary dataset are generated locally using Kokoro ONNX and `ffmpeg` from the stored IPA (including definition-level pronunciations from SEED-12). Generated MP3 files are **not** committed to git and are never uploaded to an outside service.

## Prerequisites

- Node.js >= 24 and pnpm 9
- Python 3.11+ with `numpy` and `onnxruntime` installed in a virtual environment
- `ffmpeg` on `PATH`
- Kokoro ONNX model directory containing `model.onnx`, `tokenizer.json`, and `voices/<voice>.bin` (`af_heart.bin` for US, `bf_emma.bin` for UK)

## Commands

Run from `backend/`:

1. **Generate the audio job list** (all 5,693 words, or a 100-word + SEED-12 heteronym trial sample):

```bash
# Trial sample (100 spread words + all 80 SEED-12 heteronym words = 190 words, 542 files)
pnpm exec ts-node -r tsconfig-paths/register src/scripts/audio-list.ts --sample=100

# Full dataset (5,693 words, 11,118 files)
pnpm exec ts-node -r tsconfig-paths/register src/scripts/audio-list.ts
```

2. **Synthesize MP3 files** (resumable: existing files are skipped automatically):

```bash
python -I src/seed/audio/synthesize.py \
  .temp/audio/list.json \
  <kokoro-model-dir> \
  .temp/audio/files \
  --threads 4 \
  --limit-seconds 150
```

Default voices: `--us af_heart`, `--uk bf_emma`. Output format: 48 kbps mono MP3 at 24 kHz, RMS-normalized and silence-trimmed.

3. **Optional phoneme verification** (requires a wav2vec2 phoneme ONNX model compatible with the installed `onnxruntime`):

```bash
python -I src/seed/audio/check_audio.py \
  .temp/audio/list.json \
  <phoneme-model-dir> \
  .temp/audio/files \
  --worst 25
```

## 100-Word Trial Measurements (2026-12-26)

- **Full dataset scope**: 5,693 words -> **11,118 MP3 files** (US + UK + 110 SEED-12 sense-level pronunciations across 80 heteronym words).
- **Trial sample generated**: 215 MP3 files (48 kbps mono, 24 kHz), 0 empty or corrupt files.
- **Measured file sizes**: min 3,549 B, max 8,013 B, mean **5,346 B/file** (1,149,387 B total for 215 files).
- **Projected full-set size**: **~56.7 MiB** (~59.4 MB) for all 11,118 MP3 files.
- **Throughput**: ~1.84 s/file on 4 CPU threads (~5.7 hours total for the full set, resumable in batches).
- **Notes**:
  - `check_audio.py` with `model_int8.onnx` hit `ConvInteger(10)` `NOT_IMPLEMENTED` on this `onnxruntime` CPU build; an unquantized or QOperator ONNX export is needed for automated phoneme checking.
  - Human listening review of the UK voice (`bf_emma`) on the trial MP3s is required before running the full 11,118-file generation.
