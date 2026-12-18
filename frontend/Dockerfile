# Frontend image (sys_split2): the operator app (Streamlit, port 8501). It imports the backend package lews (live
# store, pack readers), so the image holds both; it runs no simulator, worker or detector. Build context = repo root.
FROM python:3.12.16-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

COPY pyproject.toml ./
RUN pip install pandas==3.0.2 numpy==2.4.4 pyarrow==25.0.1 PyYAML==6.0.3 \
 && python -c "import tomllib; e = tomllib.load(open('pyproject.toml', 'rb'))['project']['optional-dependencies']; print('\n'.join(e['dashboard'] + e['db']))" > /tmp/extras.txt \
 && pip install -r /tmp/extras.txt

COPY backend/ /app/backend/
COPY frontend/ /app/frontend/
# .streamlit/config.toml is read from the working directory (static serving of lews_ui/static, no usage stats)
WORKDIR /app/frontend
EXPOSE 8501
CMD ["streamlit", "run", "lews_ui/ops_app.py", "--server.address", "0.0.0.0", "--server.port", "8501"]
