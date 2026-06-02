# PETCEV · Guía de integración IA

## Estructura del proyecto

```
petcev_backend/
├── app.py                   ← Backend FastAPI (NUEVO)
├── requirements.txt         ← Dependencias Python (NUEVO)
├── main.js                  ← Frontend modificado (reemplaza al original)
├── modelo_veterinario.pkl   ← Copia aquí el modelo
index.html                   ← Sin cambios (mantén el original)
styles.css                   ← Sin cambios (mantén el original)
```

---

## Paso 1 · Instalar dependencias

```bash
pip install -r requirements.txt
```

---

## Paso 2 · Copiar el modelo

Copia `modelo_veterinario.pkl` dentro de la carpeta `petcev_backend/`:

```bash
cp modelo_veterinario.pkl petcev_backend/
```

---

## Paso 3 · Arrancar el backend

```bash
cd petcev_backend
uvicorn app:app --reload --port 8000
```

Verifica que funcione abriendo en tu navegador:
→ http://localhost:8000/health

Deberías ver:
```json
{"status": "ok", "modelo_cargado": true, "n_features": 1516}
```

> **Nota sobre `modelo_cargado: false` (modo demo):**
> El `.pkl` actual solo contiene el array de feature_names (1516 features),
> no el estimador entrenado. En modo demo el endpoint /predict devuelve
> valores simulados realistas. Para activar el modelo real, exporta el
> estimador desde tu notebook con:
> ```python
> import pickle
> with open('modelo_veterinario.pkl', 'wb') as f:
>     pickle.dump({'model': tu_modelo_entrenado,
>                  'feature_names': list(tu_modelo.feature_names_in_)}, f)
> ```

---

## Paso 4 · Abrir la página web

Abre `index.html` con un servidor local (necesario para que los `fetch()` funcionen).
La forma más fácil:

```bash
# Opción A – Python (desde la carpeta raíz del proyecto)
python3 -m http.server 5500

# Opción B – VS Code: instala la extensión "Live Server" y haz clic en "Go Live"
```

Luego abre: http://localhost:5500

---

## Paso 5 · Probar el agente

1. Inicia sesión como administrador:
   - Usuario: `admin`
   - Contraseña: `admin2026$`

2. En la **Consola Copiloto IA**, escribe alguna de estas frases:
   - `"riesgo labrador macho"`  → llama al modelo y muestra % de no-show
   - `"predicción pitbull urgencia"` → predicción con motivo de urgencia
   - `"kpi"` → métricas del dashboard
   - `"parvovirus"` → respuesta del RAG clínico
   - `"cita"` → disponibilidad de agenda

---

## Seguridad

El token de administrador está en dos lugares:

| Archivo | Variable | Valor por defecto |
|---------|----------|-------------------|
| `app.py` | `PETCEV_ADMIN_TOKEN` (env var o hardcoded) | `petcev-admin-token-2026` |
| `main.js` | `IA_ADMIN_TOKEN` | `petcev-admin-token-2026` |

Para producción, usa una variable de entorno:
```bash
export PETCEV_ADMIN_TOKEN="mi-token-super-secreto-2026"
uvicorn app:app --port 8000
```
Y actualiza `IA_ADMIN_TOKEN` en `main.js` con el mismo valor.

---

## Features del modelo (resumen)

| Grupo | Cantidad | Ejemplo |
|-------|----------|---------|
| SEXO | 2 | MACHO, INDETERMINADO |
| RAZA | 69 | LABRADOR, POODLE, PITBULL… |
| BARRIO | 290 | GRANADA, MENGA, SILOE… |
| COMUNA | 35 | COMUNA 17, COMUNA 2… |
| Motivo ingreso | 31 | CONSULTA EXTERNA, URGENCIA… |
| Síntomas (1–5) | 880 | VOMITING, LETARGO, FEVER… |
| Peligroso | 1 | Peligro_Sí |
| **Total** | **1516** | |

---

## API Reference

### `POST /predict`
**Header:** `X-Admin-Token: petcev-admin-token-2026`

**Body:**
```json
{
  "sexo": "MACHO",
  "raza": "LABRADOR",
  "barrio": "GRANADA",
  "motivo": "CONSULTA EXTERNA",
  "peligroso": false
}
```

**Respuesta:**
```json
{
  "no_show_prob": 0.142,
  "riesgo": "Bajo",
  "mensaje": "Baja probabilidad de ausencia. ✅",
  "features_activas": 3
}
```

### `GET /health`
Sin autenticación. Verifica que el servicio corra.

### `GET /features`
**Header:** `X-Admin-Token: ...`
Devuelve las 1516 features del modelo.
