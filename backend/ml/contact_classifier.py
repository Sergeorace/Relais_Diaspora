#!/usr/bin/env python3
"""
Classifieur Python de détection de contacts — Relais Diaspora (bonus F17).

Entraîne un classifieur TF-IDF + régression logistique sur le corpus
du cahier des charges (60 messages : 30 à bloquer, 30 légitimes) et
évalue rappel / précision. Peut aussi classifier un texte libre :

    python contact_classifier.py "donne-moi ton numéro"
    python contact_classifier.py --eval
"""

import json
import sys
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_score, recall_score
from sklearn.model_selection import cross_val_predict
from sklearn.pipeline import Pipeline

CORPUS_PATH = Path(__file__).with_name("corpus.json")


def load_corpus():
    data = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    texts = data["block"] + data["legit"]
    labels = [1] * len(data["block"]) + [0] * len(data["legit"])
    return texts, labels


def build_model() -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfVectorizer(
            ngram_range=(1, 2),
            lowercase=True,
            strip_accents="unicode",
            min_df=1,
        )),
        ("clf", LogisticRegression(max_iter=1000, class_weight="balanced")),
    ])


def evaluate() -> dict:
    texts, labels = load_corpus()
    model = build_model()

    # Validation croisée : le corpus est petit, on estime la
    # généralisation plutôt que le simple sur-apprentissage.
    predictions = cross_val_predict(model, texts, labels, cv=5)

    recall = recall_score(labels, predictions)
    precision = precision_score(labels, predictions)

    model.fit(texts, labels)

    return {
        "recall": recall,
        "precision": precision,
        "recall_ok": recall >= 0.90,
        "precision_ok": precision >= 0.85,
        "model": model,
    }


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] != "--eval":
        result = evaluate()
        model = result["model"]
        text = " ".join(sys.argv[1:])
        score = model.predict_proba([text])[0][1]
        verdict = "BLOQUER" if score >= 0.5 else "OK"
        print(f"{verdict} (score={score:.2f}) : {text}")
        return 0

    result = evaluate()
    print(f"Rappel     : {result['recall']:.2%}  (seuil CDC : 90%)")
    print(f"Précision  : {result['precision']:.2%}  (seuil CDC : 85%)")
    print(f"Rappel OK     : {result['recall_ok']}")
    print(f"Précision OK  : {result['precision_ok']}")
    return 0 if result["recall_ok"] and result["precision_ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
