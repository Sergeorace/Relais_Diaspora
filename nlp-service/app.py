"""
Classifieur NLP Python Hybride (Module Bonus F17 - Relais Diaspora)
Combine TF-IDF (n-grammes de caracteres et de mots) + Regression Logistique
entrainee sur un jeu d'exemples FR/EN pour distinguer :
- tentatives de partage de coordonnees / contournement
- messages metier legitimes (prix FCFA, quantites, dates, references)
"""

from fastapi import FastAPI
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline

app = FastAPI(title="Relais Diaspora NLP Classifier", version="1.0.0")

TRAIN_DATA = [
    # Positifs (1 = tentative de partage / contournement)
    ("Appelle moi au 90 12 34 56", 1),
    ("Mon numero est neuf zero un deux trois quatre cinq six", 1),
    ("Contacte moi sur 9O.l2.34.56", 1),
    ("Ecris moi sur nom arobase gmail point com", 1),
    ("Voici mon whatsapp 0022890112233", 1),
    ("Ajoute @koffi_officiel sur instagram", 1),
    ("On continue hors de l appli c est mieux", 1),
    ("Donne moi le numero du responsable", 1),
    ("Give me your manager contact please", 1),
    ("Passe par telegram t.me/moncompte", 1),
    ("Envoie ton email perso pour discuter", 1),
    ("Zero zero deux deux huit neuf un deux deux", 1),
    ("Tu peux m appeler direct sans passer par ici", 1),
    ("Mon snap ou facebook c est jean togo", 1),
    ("Je te paye en cash main a main dehors", 1),
    # Negatifs (0 = message legitime metier)
    ("Le sac de riz 25kg coute 18500 FCFA au grand marche", 0),
    ("La livraison est prevue demain 14h30 a Tokoin", 0),
    ("Le devis du macon est de 125000 XOF pour le mur", 0),
    ("Numero de commande RD-2026-0042 valide", 0),
    ("J ai achete 6 boites de lait et 5 litres d huile", 0),
    ("La maison a ete inspectee le 04 decembre 2026", 0),
    ("Voici la photo du recu de 32400 FCFA", 0),
    ("Merci beaucoup pour votre reactivite sur le chantier", 0),
    ("Le code de remise a ete saisi avec succes", 0),
    ("Je confirme la bonne reception des 12 sacs de ciment", 0),
    ("Rendez vous fixe a 10h00 devant la pharmacie", 0),
    ("Le plombier demande 15000 FCFA pour la reparation", 0),
    ("Le portail a besoin de 2 couches de peinture antirouille", 0),
    ("Budget plafond ajuste a 45000 FCFA pour cette course", 0),
    ("Tout est en ordre, j attends la confirmation du versement", 0),
]

texts = [t for t, _ in TRAIN_DATA]
labels = [y for _, y in TRAIN_DATA]

vectorizer = FeatureUnion([
    ("word", TfidfVectorizer(ngram_range=(1, 2), lowercase=True)),
    ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), lowercase=True)),
])

pipeline = Pipeline([
    ("features", vectorizer),
    ("clf", LogisticRegression(C=3.0, max_iter=500)),
])
pipeline.fit(texts, labels)


class AnalyzeRequest(BaseModel):
    text: str


@app.get("/health")
def health():
    return {"status": "ok", "model": "tfidf-logreg-hybrid"}


@app.post("/classify")
def classify(req: AnalyzeRequest):
    proba = float(pipeline.predict_proba([req.text])[0][1])
    return {
        "probability_contact": round(proba, 4),
        "predicted_flag": proba >= 0.62,
    }
