import sys
import types

import numpy as np
import pytest

from app.cache.embedder import Embedder


class FakeTextEmbedding:
    def __init__(self, model_name, cache_dir=None, threads=None):
        self.model_name, self.cache_dir, self.threads = model_name, cache_dir, threads

    def embed(self, texts):
        for _ in texts:
            yield np.array([3.0, 4.0, 0.0], dtype=np.float64)


@pytest.fixture
def fake_fastembed(monkeypatch):
    module = types.ModuleType("fastembed")
    module.TextEmbedding = FakeTextEmbedding
    monkeypatch.setitem(sys.modules, "fastembed", module)


def test_an_unknown_backend_is_refused():
    with pytest.raises(ValueError):
        Embedder(backend="nonsense")


def test_the_backend_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("EMBEDDER_BACKEND", "onnx")
    assert Embedder().backend == "onnx"
    monkeypatch.delenv("EMBEDDER_BACKEND")
    assert Embedder().backend == "torch"
    assert Embedder(backend="ONNX").backend == "onnx"


def test_the_onnx_backend_returns_a_unit_vector_of_float32(fake_fastembed):
    embedder = Embedder(backend="onnx")
    vector = embedder.encode("hello")
    assert vector.dtype == np.float32
    assert np.allclose(vector, [0.6, 0.8, 0.0])
    assert embedder.dimension == 3


def test_the_onnx_backend_uses_the_cache_folder_of_the_environment(fake_fastembed, monkeypatch):
    monkeypatch.setenv("FASTEMBED_CACHE_PATH", "/somewhere")
    embedder = Embedder(backend="onnx")
    embedder.encode("hello")
    assert embedder._model.cache_dir == "/somewhere" and embedder._model.threads == 1


def test_the_model_is_loaded_once(fake_fastembed):
    embedder = Embedder(backend="onnx")
    embedder.encode("a")
    first = embedder._model
    embedder.encode("b")
    assert embedder._model is first