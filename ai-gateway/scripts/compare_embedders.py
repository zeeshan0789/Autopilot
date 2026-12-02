"""Do the torch and the ONNX embedder agree? The cache threshold, the guard and the router's novelty guard were
tuned with the torch one.

From ai-gateway/ (needs: pip install fastembed):   python -m scripts.compare_embedders
"""

import sys

import numpy as np

from app.cache.embedder import Embedder
from app.evals.cases import load_cases
from app.mlrouter.features import prompt_text
from app.settings import BASE_DIR

BENCH = BASE_DIR / "benchmarks"


def main() -> None:
    cases = load_cases(BENCH / "eval_cases.jsonl") + load_cases(BENCH / "router" / "cases.jsonl")[:140]
    texts = [prompt_text(c.messages) for c in cases]
    print(f"{len(texts)} prompts")

    torch_vectors = np.array([Embedder(backend="torch").encode(t) for t in texts[:1]])  # loads the model once below
    torch_embedder, onnx_embedder = Embedder(backend="torch"), Embedder(backend="onnx")
    torch_vectors = np.array([torch_embedder.encode(t) for t in texts])
    onnx_vectors = np.array([onnx_embedder.encode(t) for t in texts])

    same = (torch_vectors * onnx_vectors).sum(axis=1)
    print(f"the same prompt, both embedders: cosine min {same.min():.5f}, mean {same.mean():.5f}")

    a, b = torch_vectors @ torch_vectors.T, onnx_vectors @ onnx_vectors.T
    worst = float(np.abs(a - b).max())
    print(f"similarity between two prompts, largest difference over all {len(texts) ** 2} pairs: {worst:.5f}")

    ok = same.min() >= 0.999 and worst <= 0.01
    print("\nVERDICT:", "equivalent for the cache and the router (thresholds stay valid)" if ok else "NOT equivalent, do not use the ONNX embedder before the thresholds are tuned again")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()