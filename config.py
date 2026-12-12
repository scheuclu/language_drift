import os
from pathlib import Path

YEARS = list(range(2014, 2026))

# LD_* environment overrides exist for smoke tests and budget experiments;
# production values are the literals here.
TARGET_TOKENS_PER_YEAR = int(os.environ.get("LD_TARGET_TOKENS_PER_YEAR", 1_000_000_000))
LANGUAGE_SCORE_THRESHOLD = 0.65

EMBEDDING_DIM = 300
WINDOW_SIZE = 10
NUM_NEGATIVE_SAMPLES = 15
MIN_WORD_PM = 0.05  # vocab threshold, uses per million in a year (50 per 1B tokens)
MAX_VOCAB_SIZE = 200_000
LEARNING_RATE = 0.0075
BATCH_SIZE = 32768
NUM_EPOCHS = 3
SUBSAMPLING_THRESHOLD = 1e-4
SEED = 42
MIN_WORD_LENGTH = 3

# A word needs MIN_WORD_PM in this many years. Was 11, which shut out every
# word that arrived during the period (chatgpt, tiktok, brexit, ozempic).
MIN_YEARS_FOR_VOCAB = 2
# TWEC compass: tokens taken from each year (an equal share of every snapshot).
COMPASS_TOKENS_PER_YEAR = 300_000_000
ANCHOR_YEAR = 2018

DATA_DIR = Path(os.environ.get("LD_DATA_DIR", "data"))
TOKENS_DIR = DATA_DIR / "tokens"
VOCAB_DIR = DATA_DIR / "vocab"
MODELS_DIR = Path("models")
EMBEDDINGS_DIR = MODELS_DIR / "embeddings"
ALIGNED_DIR = MODELS_DIR / "aligned"
DRIFT_DIR = MODELS_DIR / "drift"
TENSORBOARD_DIR = Path("runs")
