# Backend image (sys_split2): loader, simulator, rainfeed, worker, area, ai_shadow. Experimental prototype on a local
# machine; no operational claim. Pinned base image (m16_4). Build context = repo root (docker-compose.yml).
FROM python:3.12.16-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

# The core packages and the extras 'dashboard', 'db' and 'api' (m17_1) of pyproject.toml, at the exact versions of
# requirements-lock.txt (the venv that passed the sys_split2 gate; m17_1 step 1).
COPY pyproject.toml requirements-lock.txt ./
RUN python -c "import tomllib; e = tomllib.load(open('pyproject.toml', 'rb'))['project']['optional-dependencies']; print('\n'.join(e['dashboard'] + e['db'] + e['api']))" > /tmp/extras.txt \
 && pip install -c requirements-lock.txt pandas numpy pyarrow PyYAML pytest -r /tmp/extras.txt

# m17_5: service `area` reads the lsa2_8 raster; the rasterio wheel needs libexpat, which the slim image lacks.
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 && rm -rf /var/lib/apt/lists/* \
 && pip install -c requirements-lock.txt rasterio pyproj && python -c "import pyproj, rasterio.features, rasterio.warp"

# Allow-list in .dockerignore. backend/packs (m16_1, m16_11, lsa2_8, m14_7 manifest, GPM) is in the image.
COPY backend/ /app/backend/
COPY CLAUDE.md /app/
WORKDIR /app/backend
