import ast
import re
import sys

from app.settings import BASE_DIR

# import name -> the package that provides it
PROVIDERS = {
    "alembic": "alembic",
    "asyncpg": "asyncpg",
    "dotenv": "python-dotenv",
    "faiss": "faiss-cpu",
    "fastapi": "fastapi",
    "httpx": "httpx",
    "lightgbm": "lightgbm",
    "numpy": "numpy",
    "pydantic": "pydantic",
    "redis": "redis",
    "sqlalchemy": "SQLAlchemy",
    "starlette": "starlette",
    "uvicorn": "uvicorn",
    "yaml": "PyYAML",
}
# Imported only when the matching embedder backend is chosen (the cloud image uses the other one)
OPTIONAL_IMPORTS = {"sentence_transformers", "fastembed"}
NEVER_IN_THE_CLOUD_IMAGE = ("torch", "sentence-transformers", "transformers", "pytest")


def normal(name: str) -> str:
    return name.lower().replace("_", "-")


def requirement_names() -> set:
    names = set()
    for line in (BASE_DIR / "requirements.cloud.txt").read_text(encoding="utf-8-sig").splitlines():
        line = line.split("#")[0].strip()
        if line:
            names.add(normal(re.split(r"[=<>!~\[ ;]", line, maxsplit=1)[0]))
    return names


def imported_modules() -> dict:
    found = {}
    for folder in ("app", "alembic"):
        for path in (BASE_DIR / folder).rglob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8-sig"))  # a BOM at the start of a file is fine for Python
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    names = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                    names = [node.module]
                else:
                    continue
                for name in names:
                    found.setdefault(name.split(".")[0], str(path.relative_to(BASE_DIR)))
    return found


def test_every_package_the_gateway_imports_is_in_the_cloud_requirements():
    names = requirement_names()
    problems = []
    for module, where in sorted(imported_modules().items()):
        if module in sys.stdlib_module_names or module == "app" or module in OPTIONAL_IMPORTS:
            continue
        package = PROVIDERS.get(module)
        if package is None:
            problems.append(f"'{module}' is imported in {where}: add it to PROVIDERS in this test and to requirements.cloud.txt")
        elif normal(package) not in names:
            problems.append(f"{package} is imported in {where} but is not in requirements.cloud.txt")
    assert not problems, "\n".join(problems)


def test_the_cloud_image_installs_neither_pytorch_nor_its_friends():
    names = requirement_names()
    for forbidden in NEVER_IN_THE_CLOUD_IMAGE:
        assert forbidden not in names


def test_the_cloud_image_has_the_onnx_embedder():
    assert "fastembed" in requirement_names()