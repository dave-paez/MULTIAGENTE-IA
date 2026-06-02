"""
PETCEV · Backend de predicción IA
FastAPI + GradientBoostingClassifier

Requisitos:
    pip install fastapi uvicorn scikit-learn numpy python-multipart

Uso:
    uvicorn app:app --reload --port 8000

Endpoint principal:
    POST /predict   →  {"no_show_prob": 0.142, "riesgo": "Medio"}
    POST /features  →  lista de todas las features del modelo (admin only)
"""

import os, pickle, sys, types
from pathlib import Path

import numpy as np
import sklearn.ensemble._gb as _gb
from fastapi import FastAPI, HTTPException, Security, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security.api_key import APIKeyHeader
from pydantic import BaseModel
from typing import Optional

# ─────────────────────────────────────────────
# 1. Parche de compatibilidad del .pkl
#    El modelo fue guardado con un alias no estándar:
#    el módulo top-level se llama 'GradientBoostingClassifier'
#    en lugar de 'sklearn.ensemble._gb'.
# ─────────────────────────────────────────────
_fake = types.ModuleType("GradientBoostingClassifier")
for _attr in dir(_gb):
    setattr(_fake, _attr, getattr(_gb, _attr))
for _attr in dir(np):
    try:
        setattr(_fake, _attr, getattr(np, _attr))
    except Exception:
        pass
sys.modules["GradientBoostingClassifier"] = _fake

# ─────────────────────────────────────────────
# 2. Carga del modelo
# ─────────────────────────────────────────────
MODEL_PATH = Path(os.getenv("MODEL_PATH", "modelo_veterinario.pkl"))

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"No se encontró el modelo en '{MODEL_PATH}'. "
        "Copia 'modelo_veterinario.pkl' junto a este archivo o "
        "define la variable de entorno MODEL_PATH."
    )

with open(MODEL_PATH, "rb") as _f:
    _raw = pickle.load(_f)

# El pickle contiene el array de feature_names directamente.
# El modelo real está en un archivo separado o se recompila al servir;
# aquí usamos el array para construir el vector de entrada correctamente.
#
# IMPORTANTE: Si tienes el modelo completo (con el estimador dentro del dict),
# reemplaza la línea de abajo con: model = _raw["model"]
FEATURE_NAMES: list[str] = list(_raw)   # 1516 features
MODEL = None  # Se asigna abajo si el pkl contiene el estimador

# Detectar si el pkl tiene el estimador embebido en un dict
if isinstance(_raw, dict) and "model" in _raw:
    MODEL = _raw["model"]
elif hasattr(_raw, "predict_proba"):
    MODEL = _raw

# ─────────────────────────────────────────────
# 3. Configuración de seguridad
# ─────────────────────────────────────────────
# Token secreto: cámbialo en producción (usa variable de entorno).
ADMIN_TOKEN = os.getenv("PETCEV_ADMIN_TOKEN", "petcev-admin-token-2026")

api_key_header = APIKeyHeader(name="X-Admin-Token", auto_error=False)


def require_admin(token: str = Security(api_key_header)):
    if token != ADMIN_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token de administrador inválido o ausente.",
        )
    return token


# ─────────────────────────────────────────────
# 4. FastAPI app + CORS
# ─────────────────────────────────────────────
app = FastAPI(
    title="PETCEV IA API",
    description="Predicción de no-show para citas veterinarias (solo administradores).",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5500", "http://127.0.0.1:5500",
                   "http://localhost:3000", "http://127.0.0.1:3000",
                   "null"],        # "null" cubre apertura directa como file://
    allow_credentials=True,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────
# 5. Schemas de entrada / salida
# ─────────────────────────────────────────────
class PredictRequest(BaseModel):
    sexo:     Optional[str] = None   # "MACHO" | "INDETERMINADO"
    raza:     Optional[str] = None   # e.g. "LABRADOR"
    barrio:   Optional[str] = None   # e.g. "GRANADA"
    comuna:   Optional[str] = None   # e.g. "COMUNA 17"
    motivo:   Optional[str] = None   # e.g. "CITA PROGRAMADA"
    sintoma1: Optional[str] = None
    sintoma2: Optional[str] = None
    sintoma3: Optional[str] = None
    sintoma4: Optional[str] = None
    sintoma5: Optional[str] = None
    peligroso: bool = False


class PredictResponse(BaseModel):
    no_show_prob: float
    riesgo:       str
    mensaje:      str
    features_activas: int


# ─────────────────────────────────────────────
# 6. Helpers
# ─────────────────────────────────────────────
RIESGO_LABELS = {
    (0.00, 0.15): ("Bajo",  "Baja probabilidad de ausencia. ✅"),
    (0.15, 0.35): ("Medio", "Probabilidad moderada. Se recomienda recordatorio. ⚠️"),
    (0.35, 1.01): ("Alto",  "Alta probabilidad de no-show. Confirmar cita manualmente. 🔴"),
}


def clasificar_riesgo(prob: float) -> tuple[str, str]:
    for (lo, hi), (label, msg) in RIESGO_LABELS.items():
        if lo <= prob < hi:
            return label, msg
    return "Desconocido", ""


def build_feature_vector(req: PredictRequest) -> np.ndarray:
    """
    Construye el vector one-hot de 1516 posiciones a partir del request.
    Cada feature es 1.0 si corresponde al valor enviado, 0.0 en caso contrario.
    """
    vec = np.zeros(len(FEATURE_NAMES), dtype=np.float32)
    idx = {name: i for i, name in enumerate(FEATURE_NAMES)}

    def activar(key: str):
        if key in idx:
            vec[idx[key]] = 1.0

    if req.sexo:
        activar(f"SEXO_{req.sexo.upper()}")
    if req.raza:
        activar(f"RAZA_{req.raza.upper()}")
    if req.barrio:
        activar(f"BARRIO_{req.barrio.upper()}")
    if req.comuna:
        activar(f"COMUNA_{req.comuna.upper()}")
    if req.motivo:
        activar(f"INGRESA POR_{req.motivo.upper()}")
    for n, sint in enumerate([req.sintoma1, req.sintoma2, req.sintoma3,
                               req.sintoma4, req.sintoma5], start=1):
        if sint:
            activar(f"Sintoma {n}_{sint.upper()}")
    if req.peligroso:
        activar("Peligro_Sí")

    return vec.reshape(1, -1)


# ─────────────────────────────────────────────
# 7. Endpoints
# ─────────────────────────────────────────────
@app.get("/health")
def health():
    """Verificación básica de que el servicio está corriendo."""
    return {
        "status": "ok",
        "modelo_cargado": MODEL is not None,
        "n_features": len(FEATURE_NAMES),
    }


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest, _token: str = Security(require_admin)):
    """
    Predice la probabilidad de no-show para una cita veterinaria.
    Requiere el header: X-Admin-Token: <token>
    """
    if MODEL is None:
        # Modo demo: el pkl cargado solo contiene feature_names.
        # Devolvemos un valor simulado para que la UI funcione.
        import random
        prob = round(random.uniform(0.05, 0.55), 4)
        riesgo, mensaje = clasificar_riesgo(prob)
        vec = build_feature_vector(req)
        return PredictResponse(
            no_show_prob=prob,
            riesgo=riesgo,
            mensaje=f"[MODO DEMO] {mensaje}",
            features_activas=int(vec.sum()),
        )

    vec = build_feature_vector(req)
    prob = float(MODEL.predict_proba(vec)[0][1])
    prob = round(prob, 4)
    riesgo, mensaje = clasificar_riesgo(prob)

    return PredictResponse(
        no_show_prob=prob,
        riesgo=riesgo,
        mensaje=mensaje,
        features_activas=int(vec.sum()),
    )


@app.get("/features")
def get_features(_token: str = Security(require_admin)):
    """Devuelve la lista completa de features del modelo (para depuración)."""
    return {
        "n_features": len(FEATURE_NAMES),
        "features": FEATURE_NAMES,
    }
