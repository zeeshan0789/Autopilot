from app.settings import BASE_DIR, load_fallbacks_config, load_providers_config

PATH = BASE_DIR / "config" / "providers.cloud.yaml"


def test_the_cloud_has_no_local_model_server():
    assert all(p["type"] != "ollama" for p in load_providers_config(PATH))


def test_it_serves_the_models_of_the_gateway_through_groq():
    served = {m for p in load_providers_config(PATH) for m in p["models"]}
    assert {"openai/gpt-oss-20b", "openai/gpt-oss-120b"} <= served


def test_every_fallback_names_a_served_model():
    served = {m for p in load_providers_config(PATH) for m in p["models"]}
    for model, chain in load_fallbacks_config(PATH).items():
        assert model in served and set(chain) <= served