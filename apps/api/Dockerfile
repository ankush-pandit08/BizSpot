FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY pyproject.toml ./
COPY bizspot ./bizspot
RUN pip install --no-cache-dir . \
    && useradd --uid 10001 --create-home bizspot \
    && install -d -o bizspot -g bizspot -m 0700 /var/lib/bizspot
USER bizspot
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "bizspot.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "172.30.241.10"]
