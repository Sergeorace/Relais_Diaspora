FROM python:3.13-slim
RUN addgroup --gid 10003 nlpgroup && adduser --uid 10003 --gid 10003 --disabled-password --gecos "" nlpuser
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=10003:10003 app.py .
USER 10003:10003
EXPOSE 8001
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8001"]
