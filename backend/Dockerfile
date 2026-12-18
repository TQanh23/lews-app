# Backend image (sys_split2): loader, simulator, rainfeed, worker, ai_shadow. Experimental prototype on a local
# machine; no operational claim. Pinned base image (m16_4). Build context = repo root (docker-compose.yml).
FROM python:3.12.16-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

# The core versions of the .venv used by m16_1/m16_2, then the pinned extras 'dashboard' and 'db' of pyproject.toml,
# as the m16_4 image (same packages, so the services behave as before the split).
COPY pyproject.toml ./
RUN pip install pandas==3.0.2 numpy==2.4.4 pyarrow==25.0.1 PyYAML==6.0.3 pytest==9.1.1 \
 && python -c "import tomllib; e = tomllib.load(open('pyproject.toml', 'rb'))['project']['optional-dependencies']; print('\n'.join(e['dashboard'] + e['db']))" > /tmp/extras.txt \
 && pip install -r /tmp/extras.txt

# Allow-list in .dockerignore. backend/packs (m16_1, m16_11, lsa2_8, m14_7 manifest, GPM) is in the image.
COPY backend/ /app/backend/
COPY CLAUDE.md /app/
WORKDIR /app/backend
