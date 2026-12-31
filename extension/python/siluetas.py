# -*- coding: utf-8 -*-
"""Detecta las siluetas (contornos de cada pieza) de una imagen PNG/JPG.

Uso:  python siluetas.py <imagen> [--margen-mm X] [--px-por-mm K] [--area-min MM2] [--eps PX]

Salida: JSON en stdout  {"w": ancho_px, "h": alto_px,
                        "polys": [[[x,y],...], ...], "n": numero_de_siluetas}
Cada polígono va en píxeles de la imagen (y hacia abajo).
"""
import argparse
import json
import os
import sys

_DEPS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "python-deps")
if os.path.isdir(_DEPS) and _DEPS not in sys.path:
    sys.path.insert(0, _DEPS)

try:
    import cv2
    import numpy as np
    _faltan = [n for n in ("imread", "findContours", "cvtColor", "approxPolyDP", "connectedComponents") if not hasattr(cv2, n)]
    if _faltan:
        raise ImportError("OpenCV is incomplete (missing: " + ", ".join(_faltan) + ")")
except Exception as exc:  # pragma: no cover
    print(json.dumps({
        "error": "Falta OpenCV/numpy. Ejecuta setup-python.bat o reinstala la extensión. "
                 "Missing OpenCV/NumPy: run setup-python.bat or reinstall the extension. "
                 + str(exc)
    }))
    sys.exit(0)




def _suavizar(pts, veces=0):
    """Chaikin: redondea las esquinas del polígono (cada pasada duplica los puntos).

    Al final se aplica una media móvil circular (ventana 2**veces - 1) que quita el
    "serrucho" del borde de la máscara sin redondear de más las esquinas.  Con una
    pasada la ventana es 1 (no cambia nada).
    """
    if not veces or len(pts) < 3:
        return pts
    out = pts
    for _ in range(int(veces)):
        nuevo = []
        n = len(out)
        for i in range(n):
            x0, y0 = out[i]
            x1, y1 = out[(i + 1) % n]
            nuevo.append([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25])
            nuevo.append([x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75])
        out = nuevo
    v = int(veces)
    w = (2 ** v) + 1
    if w > 1 and len(out) > w + 2:
        r = w // 2
        a = np.asarray(out, dtype=float)
        pad = np.vstack([a[-r:], a, a[:r]])
        k = np.ones(w, dtype=float) / float(w)
        x = np.convolve(pad[:, 0], k, mode="valid")
        y = np.convolve(pad[:, 1], k, mode="valid")
        out = [[float(xx), float(yy)] for xx, yy in zip(x, y)]
    # Reducción de nodos manteniendo la curva (tolerancia de 0.1 px): con 4 pasadas
    # se pasa de ~60 000 puntos a ~5 400 y el resultado se ve igual de suave.
    if len(out) >= 8:
        a32 = np.ascontiguousarray(np.asarray(out, dtype=np.float32)).reshape(-1, 1, 2)
        ap = cv2.approxPolyDP(a32, 0.1, True).reshape(-1, 2)
        if len(ap) >= 3:
            out = [[float(xx), float(yy)] for xx, yy in ap]
    return out


def detectar(ruta, margen_mm=0.0, px_por_mm=0.0, area_min_mm2=10.0, eps=1.2, sin_centros=False, suavizar=0, tol_fondo=12, max_side=0):
    im = cv2.imread(ruta, cv2.IMREAD_UNCHANGED)
    if im is None:
        return {"error": "No se pudo leer la imagen: " + str(ruta)}
    h, w = im.shape[:2]
    if max_side and max(h, w) > max_side:
        k = float(max_side) / float(max(h, w))
        im = cv2.resize(im, (max(1, int(round(w * k))), max(1, int(round(h * k)))), interpolation=cv2.INTER_AREA)
        h, w = im.shape[:2]
    canales = im.shape[2] if im.ndim == 3 else 1
    alpha = None
    if canales == 4:
        alpha = im[:, :, 3]
        cobertura = float((alpha > 128).mean())
        if cobertura > 0.02:
            mask = (alpha > 128).astype(np.uint8) * 255
        else:
            alpha = None
    if alpha is None:
        if canales >= 3:
            gris = cv2.cvtColor(im[:, :, :3], cv2.COLOR_BGR2GRAY)
        else:
            gris = im
        # Sin alfa: el fondo es el blanco/gris claro CONECTADO al borde de la imagen
        # (los stickers suelen tener borde blanco y una línea gris que los separa).
        border = np.concatenate([gris[0, :], gris[-1, :], gris[:, 0], gris[:, -1]])
        med = float(np.median(border))
        T = int(min(250, max(180, med - tol_fondo)))
        white = (gris >= T).astype(np.uint8)
        _num, _lab = cv2.connectedComponents(white, connectivity=4)
        _bl = set(_lab[0, :].tolist()) | set(_lab[-1, :].tolist()) | set(_lab[:, 0].tolist()) | set(_lab[:, -1].tolist())
        _bg = np.isin(_lab, list(_bl)) & (white > 0)
        mask = (~_bg).astype(np.uint8) * 255

    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, k)

    if margen_mm and px_por_mm and margen_mm > 0:
        r = max(1, int(round(margen_mm * px_por_mm)))
        kk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
        mask = cv2.dilate(mask, kk)

    cnts, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hier is None:
        return {"w": w, "h": h, "polys": [], "n": 0}

    area_min_px = area_min_mm2 * (px_por_mm ** 2) if (px_por_mm and px_por_mm > 0) else 800.0
    polys = []
    n = 0
    sils = []
    for i, c in enumerate(cnts):
        if hier[0][i][3] != -1:      # solo contornos exteriores
            continue
        if cv2.contourArea(c) < area_min_px:
            continue
        n += 1
        ap = cv2.approxPolyDP(c, eps, True)
        pts = [[float(p[0][0]), float(p[0][1])] for p in ap]
        pts = _suavizar(pts, suavizar)
        holes = []
        if len(pts) >= 3:
            polys.append(pts)
        # agujeros (hijos directos de este contorno)
        hijo = hier[0][i][2]
        while hijo != -1:
            if cv2.contourArea(cnts[hijo]) >= area_min_px * 0.25:
                ah = cv2.approxPolyDP(cnts[hijo], eps, True)
                hp = [[float(p[0][0]), float(p[0][1])] for p in ah]
                if len(hp) >= 3 and not sin_centros:
                    hp = _suavizar(hp, suavizar)
                    polys.append(hp)
                    holes.append(hp)
            hijo = hier[0][hijo][0]
        if sin_centros:
            holes = []
        if len(pts) >= 3:
            sils.append({"outer": pts, "holes": holes})
    return {"w": w, "h": h, "polys": polys, "n": n, "silhouettes": sils}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("imagen")
    ap.add_argument("--margen-mm", type=float, default=0.0)
    ap.add_argument("--px-por-mm", type=float, default=0.0)
    ap.add_argument("--area-min", type=float, default=10.0)
    ap.add_argument("--eps", type=float, default=1.2)
    ap.add_argument("--sin-centros", action="store_true")
    ap.add_argument("--suavizar", type=int, default=0)
    ap.add_argument("--tol-fondo", type=float, default=12)
    ap.add_argument("--max-side", type=int, default=0)
    a = ap.parse_args()
    try:
        res = detectar(a.imagen, a.margen_mm, a.px_por_mm, a.area_min, a.eps, a.sin_centros, a.suavizar, a.tol_fondo, a.max_side)
    except Exception as exc:
        res = {"error": str(exc)}
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdout.write(json.dumps(res))


if __name__ == "__main__":
    main()
