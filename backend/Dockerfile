FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY backend backend
COPY quant_engine quant_engine
COPY data data
COPY reports reports
RUN pip install --no-cache-dir . && useradd --create-home researcher && mkdir runtime && chown researcher runtime
USER researcher
EXPOSE 8000
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
