"""Stage 1 entry point.

    uv run python scripts/run_data_pipeline.py --all [--workers N]   # 1A: stream + tokenize
    uv run python scripts/run_data_pipeline.py --build-vocab          # 1B: shared vocab
    uv run python scripts/run_data_pipeline.py --encode [--workers N] # 1C: ids per year

1A and 1C fan out over snapshots (about 110 of them), not years. Every step is
idempotent: re-running skips whatever is already on disk.
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import TOKENS_DIR, VOCAB_DIR, YEARS
from pipeline.data_pipeline import (
    assemble_year, encode_snapshot, merge_year, snap_dir, tokenize_snapshot, tokens_per_snapshot,
)
from pipeline.snapshot_registry import get_snapshots
from pipeline.vocab import build_shared_vocab, load_vocab, save_vocab, save_year_counts



def _fan_out(kind: str, tasks: list[tuple[str, ...]], workers: int, done) -> None:
    """Run one child process per snapshot, `workers` at a time.

    Children are separate interpreters that leave with os._exit: the streaming
    reader's background threads can hang a normal interpreter shutdown, which
    deadlocked a process pool here. Success is judged by `done(snapshot)` (the
    completion file on disk), not by how the child exited.
    """
    pending = list(tasks)
    running: dict[str, subprocess.Popen] = {}
    finished, failed = 0, []
    while pending or running:
        while pending and len(running) < workers:
            t = pending.pop(0)
            running[t[0]] = subprocess.Popen(
                [sys.executable, "-u", __file__, "--_task", kind, "--_args", *map(str, t)])
        time.sleep(0.5)
        for snap, proc in list(running.items()):
            if proc.poll() is None:
                continue
            del running[snap]
            finished += 1
            if not done(snap):
                failed.append(snap)
                print(f"FAILED {snap} (exit {proc.returncode})", flush=True)
            print(f"[{kind}] {finished}/{len(tasks)} done", flush=True)
    if failed:
        sys.exit(f"{len(failed)} {kind} task(s) failed: {failed}. Re-run to retry just those.")


def _child(kind: str, args: list[str]) -> None:
    if kind == "tokenize":
        tokenize_snapshot(args[0], int(args[1]))
    elif kind == "encode":
        encode_snapshot(args[0], load_vocab(VOCAB_DIR / "vocab.json"),
                        max_tokens=int(args[1]) or None)
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--year", type=int, help="Process a single year")
    parser.add_argument("--years", type=int, nargs="+", help="Process a subset of years (applies to every step)")
    parser.add_argument("--all", action="store_true", help="Process all years")
    parser.add_argument("--build-vocab", action="store_true", help="Build shared vocabulary from frequency files")
    parser.add_argument("--encode", action="store_true", help="Encode tokenized text to ID arrays")
    parser.add_argument("--encode-tokens-per-year", type=int,
                        help="Encode only this many tokens per year (an equal share per snapshot)")
    parser.add_argument("--_task", help=argparse.SUPPRESS)
    parser.add_argument("--_args", nargs="*", help=argparse.SUPPRESS)
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    args = parser.parse_args()

    if args._task:
        _child(args._task, args._args)

    if not any([args.year, args.years, args.all, args.build_vocab, args.encode]):
        parser.print_help()
        return

    years = list(YEARS) if args.all else (args.years or ([args.year] if args.year else []))
    vocab_years = args.years or list(YEARS)

    if years and not args.build_vocab and not args.encode:
        tasks = [(s, tokens_per_snapshot(y)) for y in years for s in get_snapshots(y)]
        print(f"Tokenizing {len(tasks)} snapshots across {len(years)} year(s), {args.workers} workers", flush=True)
        _fan_out("tokenize", tasks, args.workers, lambda s: (snap_dir() / f"{s}.meta.json").exists())
        for y in years:
            m = merge_year(y)
            print(f"Year {y}: {m['total_tokens']:,} tokens, {m['total_docs']:,} docs", flush=True)

    if args.build_vocab:
        vocab = build_shared_vocab(TOKENS_DIR, vocab_years)
        save_vocab(vocab, VOCAB_DIR / "vocab.json")
        save_year_counts(vocab, TOKENS_DIR, VOCAB_DIR / "year_counts.npz", vocab_years)
        print(f"Vocabulary: {len(vocab):,} words -> {VOCAB_DIR / 'vocab.json'}", flush=True)

    if args.encode:
        years = years or vocab_years
        cap = args.encode_tokens_per_year
        tasks = [(s, str(cap // len(get_snapshots(y)) if cap else 0))
                 for y in years for s in get_snapshots(y)]
        print(f"Encoding {len(tasks)} snapshots, {args.workers} workers", flush=True)
        vsize = len(load_vocab(VOCAB_DIR / "vocab.json"))

        def encoded(s: str) -> bool:
            stamp = snap_dir() / f"{s}.npy.json"
            return stamp.exists() and json.loads(stamp.read_text()).get("vocab_size") == vsize

        _fan_out("encode", tasks, args.workers, encoded)
        for y in years:
            assemble_year(y)


if __name__ == "__main__":
    main()
