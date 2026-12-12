"""Stage 1: stream FineWeb, tokenize, encode.

The unit of work is one Common Crawl snapshot, not one year. Snapshots are
independent (each has its own token budget), so they run in parallel and a
snapshot is "done" exactly when its meta file exists.

    data/tokens/snap/{snapshot}.txt.gz      tokenized text, one document per line
    data/tokens/snap/{snapshot}.freq.json   raw token counts
    data/tokens/snap/{snapshot}.meta.json   written last; marks completion
    data/tokens/snap/{snapshot}.npy         int32 ids (after build-vocab)

Per-year artifacts are assembled from these in registry order, so the result
does not depend on which worker finished first:

    data/tokens/{year}_freqs.json, {year}_meta.json
    data/tokens/{year}_offsets.json               (snapshot order and sizes)
"""
import gzip
import json
import os
import time
from collections import Counter
from pathlib import Path

import numpy as np

from config import LANGUAGE_SCORE_THRESHOLD, TARGET_TOKENS_PER_YEAR, TOKENS_DIR
from pipeline.snapshot_registry import get_snapshots
from pipeline.tokenizer import tokenize

STREAM_RETRIES = 6


def snap_dir(tokens_dir: Path | None = None) -> Path:
    d = (tokens_dir or TOKENS_DIR) / "snap"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _atomic_json(path: Path, obj, **kw) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w") as f:
        json.dump(obj, f, **kw)
    os.replace(tmp, path)


def tokens_per_snapshot(year: int) -> int:
    return TARGET_TOKENS_PER_YEAR // len(get_snapshots(year))


def tokenize_snapshot(snapshot: str, target_tokens: int, tokens_dir: Path | None = None) -> dict:
    """Stream one snapshot until `target_tokens` are collected. Idempotent."""
    d = snap_dir(tokens_dir)
    meta_path = d / f"{snapshot}.meta.json"
    if meta_path.exists():
        with open(meta_path) as f:
            return json.load(f)

    from datasets import load_dataset  # imported here so workers pay for it once

    gz_tmp = d / f"{snapshot}.txt.gz.tmp"
    last_err: Exception | None = None
    for attempt in range(STREAM_RETRIES):
        freq: Counter[str] = Counter()
        n_tokens = n_docs = 0
        t0 = time.time()
        try:
            ds = load_dataset(
                "HuggingFaceFW/fineweb", name=snapshot, streaming=True, split="train",
                columns=["text", "language_score"],
            )
            # A restart re-reads the stream from the top; the stream is
            # deterministic, so the output is the same either way.
            with gzip.open(gz_tmp, "wb", compresslevel=3) as gz:
                for row in ds:
                    if row["language_score"] < LANGUAGE_SCORE_THRESHOLD:
                        continue
                    tokens = tokenize(row["text"])
                    if not tokens:
                        continue
                    gz.write((" ".join(tokens) + "\n").encode())
                    freq.update(tokens)
                    n_tokens += len(tokens)
                    n_docs += 1
                    if n_tokens >= target_tokens:
                        break
            break
        except Exception as e:  # network hiccups, hub rate limits
            last_err = e
            wait = min(600, 30 * 2**attempt)
            print(f"  [{snapshot}] attempt {attempt + 1} failed after {n_tokens:,} tokens: "
                  f"{type(e).__name__}: {e}. Retrying in {wait}s.", flush=True)
            time.sleep(wait)
    else:
        raise RuntimeError(f"{snapshot}: gave up after {STREAM_RETRIES} attempts") from last_err

    os.replace(gz_tmp, d / f"{snapshot}.txt.gz")
    _atomic_json(d / f"{snapshot}.freq.json", dict(freq))
    meta = {
        "snapshot": snapshot,
        "target_tokens": target_tokens,
        "total_tokens": n_tokens,
        "total_docs": n_docs,
        "seconds": round(time.time() - t0, 1),
        # A snapshot can run dry before the target; record it instead of hiding it.
        "exhausted": n_tokens < target_tokens,
    }
    _atomic_json(meta_path, meta)
    print(f"  [{snapshot}] {n_tokens:,} tokens, {n_docs:,} docs in {meta['seconds']:.0f}s"
          f"{' (snapshot exhausted)' if meta['exhausted'] else ''}", flush=True)
    return meta


def merge_year(year: int, tokens_dir: Path | None = None) -> dict:
    """Sum the snapshots' counts into the per-year frequency and meta files."""
    tokens_dir = tokens_dir or TOKENS_DIR
    d = snap_dir(tokens_dir)
    freq: Counter[str] = Counter()
    metas = []
    for s in get_snapshots(year):
        with open(d / f"{s}.meta.json") as f:
            metas.append(json.load(f))
        with open(d / f"{s}.freq.json") as f:
            freq.update(json.load(f))
    _atomic_json(tokens_dir / f"{year}_freqs.json", dict(freq))
    meta = {
        "year": year,
        "snapshots": [m["snapshot"] for m in metas],
        "snapshot_tokens": [m["total_tokens"] for m in metas],
        "total_tokens": sum(m["total_tokens"] for m in metas),
        "total_docs": sum(m["total_docs"] for m in metas),
        "vocab_size_raw": len(freq),
    }
    _atomic_json(tokens_dir / f"{year}_meta.json", meta, indent=2)
    return meta


def encode_snapshot(snapshot: str, vocab: dict[str, int], tokens_dir: Path | None = None,
                    max_tokens: int | None = None) -> int:
    """Map one snapshot's tokens to int32 ids. Idempotent per (vocabulary, max_tokens).

    `max_tokens` encodes only the start of the snapshot. The text on disk may
    hold more than the run wants to train on, and ids cost 4 bytes per token.
    """
    d = snap_dir(tokens_dir)
    out = d / f"{snapshot}.npy"
    stamp = d / f"{snapshot}.npy.json"
    if out.exists() and stamp.exists():
        with open(stamp) as f:
            s = json.load(f)
        if s.get("vocab_size") == len(vocab) and s.get("max_tokens") == max_tokens:
            return s["n"]
    get = vocab.get
    chunks: list[np.ndarray] = []
    n = 0
    with gzip.open(d / f"{snapshot}.txt.gz", "rt") as f:
        buf: list[int] = []
        for line in f:
            buf.extend(get(t, 0) for t in line.split())
            if len(buf) >= 4_000_000:
                chunks.append(np.asarray(buf, dtype=np.int32))
                n += len(buf)
                buf = []
                if max_tokens and n >= max_tokens:
                    break
        if buf:
            chunks.append(np.asarray(buf, dtype=np.int32))
    arr = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.int32)
    if max_tokens:
        arr = arr[:max_tokens]
    tmp = d / f"{snapshot}.tmp.npy"
    np.save(tmp, arr)
    os.replace(tmp, out)
    _atomic_json(stamp, {"n": int(len(arr)), "vocab_size": len(vocab), "max_tokens": max_tokens})
    return int(len(arr))


def assemble_year(year: int, tokens_dir: Path | None = None) -> int:
    """Record a year's snapshot sizes, in registry order, as {year}_offsets.json.

    The ids stay in the per-snapshot arrays; `load_year_tokens` reads them from
    there. Writing a second, concatenated copy per year would double the disk
    use (12 GB per year at 3B tokens) for nothing.
    """
    tokens_dir = tokens_dir or TOKENS_DIR
    d = snap_dir(tokens_dir)
    snaps = get_snapshots(year)
    sizes = []
    for s in snaps:
        with open(d / f"{s}.npy.json") as f:
            sizes.append(json.load(f)["n"])
    _atomic_json(tokens_dir / f"{year}_offsets.json", {"snapshots": snaps, "sizes": sizes})
    print(f"Year {year}: {sum(sizes):,} token ids in {len(snaps)} snapshots", flush=True)
    return int(sum(sizes))


def load_year_tokens(year: int, cap: int | None = None, tokens_dir: Path | None = None) -> np.ndarray:
    """A year's ids as one int32 array, snapshots in registry order.

    With `cap`, take an equal share from the start of every snapshot, so a
    smaller budget still spans the whole year. Falls back to a legacy
    concatenated {year}.npy (plain prefix) when there is no offsets file.
    """
    tokens_dir = tokens_dir or TOKENS_DIR
    off_path = tokens_dir / f"{year}_offsets.json"
    if not off_path.exists():
        arr = np.load(tokens_dir / f"{year}.npy", mmap_mode="r")
        return np.ascontiguousarray(arr[:cap] if cap else arr)
    with open(off_path) as f:
        off = json.load(f)
    d = snap_dir(tokens_dir)
    share = cap // len(off["sizes"]) if cap else None
    takes = [n if share is None else min(share, n) for n in off["sizes"]]
    out = np.empty(sum(takes), dtype=np.int32)
    pos = 0
    for s, n in zip(off["snapshots"], takes):
        out[pos:pos + n] = np.load(d / f"{s}.npy", mmap_mode="r")[:n]
        pos += n
    return out
