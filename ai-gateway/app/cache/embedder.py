import os

import numpy as np

DEFAULT_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
BACKENDS = ("torch", "onnx")


class Embedder:
    """Sentence embeddings, normalized to unit length.

    backend "torch" (the default) uses sentence-transformers. Backend "onnx" uses fastembed, which runs
    the same model with ONNX Runtime and needs far less memory (no PyTorch): it is what the free cloud
    deployment uses. The backend comes from the argument or from the environment variable EMBEDDER_BACKEND.
    """

    def __init__(self, model_name: str = DEFAULT_MODEL, backend: str | None = None):
        self.model_name = model_name
        self.backend = (backend or os.environ.get("EMBEDDER_BACKEND", "torch")).strip().lower()
        if self.backend not in BACKENDS:
            raise ValueError(f"unknown embedder backend '{self.backend}', use one of {BACKENDS}")
        self._model = None
        self._dimension: int | None = None

    def _load(self):
        if self._model is None:
            if self.backend == "onnx":
                from fastembed import TextEmbedding

                self._model = TextEmbedding(
                    model_name=self.model_name,
                    cache_dir=os.environ.get("FASTEMBED_CACHE_PATH") or None,
                    threads=1,
                )
            else:
                from sentence_transformers import SentenceTransformer

                self._model = SentenceTransformer(self.model_name)
        return self._model

    @property
    def dimension(self) -> int:
        if self._dimension is None:
            if self.backend == "onnx":
                self._dimension = int(self.encode("dimension").shape[0])
            else:
                model = self._load()
                getter = getattr(model, "get_embedding_dimension", None) or getattr(
                    model, "get_sentence_embedding_dimension"
                )
                self._dimension = int(getter())
        return self._dimension

    def encode(self, text: str) -> np.ndarray:
        model = self._load()
        if self.backend == "onnx":
            vector = np.asarray(next(iter(model.embed([text]))), dtype=np.float32)
            norm = float(np.linalg.norm(vector))
            return vector / norm if norm > 0 else vector
        vector = model.encode(text, normalize_embeddings=True)
        return np.asarray(vector, dtype=np.float32)