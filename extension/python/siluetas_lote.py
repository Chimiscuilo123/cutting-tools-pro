# -*- coding: utf-8 -*-
"""Analiza varias imágenes en un solo proceso para Acomodar Objetos.

Uso: python siluetas_lote.py <lista.json> [max_side]
La lista es un arreglo JSON de rutas. La salida es un objeto JSON
{ruta: resultado_de_siluetas.py}.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Falta el archivo de lote."}))
        return
    try:
        with open(sys.argv[1], "r", encoding="utf-8-sig") as fh:
            files = json.load(fh)
        max_side = int(sys.argv[2]) if len(sys.argv) > 2 else 700
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        return
    if not isinstance(files, list):
        print(json.dumps({"error": "La lista de imágenes no es válida."}))
        return
    from siluetas import detectar

    out = {}
    for ruta in files:
        try:
            out[str(ruta)] = detectar(str(ruta), max_side=max_side)
        except Exception as exc:
            out[str(ruta)] = {"error": str(exc)}
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdout.write(json.dumps(out))


if __name__ == "__main__":
    main()
