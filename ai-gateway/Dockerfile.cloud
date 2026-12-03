FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    EMBEDDER_BACKEND=onnx \
    FASTEMBED_CACHE_PATH=/opt/fastembed \
    OMP_NUM_THREADS=1


RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app


COPY requirements.cloud.txt .
RUN pip install -r requirements.cloud.txt


RUN python -c "from fastembed import TextEmbedding; TextEmbedding(model_name='sentence-transformers/all-MiniLM-L6-v2', cache_dir='/opt/fastembed')"

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY config ./config

COPY config/providers.cloud.yaml ./config/providers.yaml
COPY models ./models
COPY scripts ./scripts

RUN useradd --create-home appuser && chown -R appuser /opt/fastembed /app
USER appuser

EXPOSE 8000


CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]