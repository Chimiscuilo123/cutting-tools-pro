#!/usr/bin/env python3
"""Conversión inversa: SVG → proyecto Brother CanvasWorkspace (.cwprj).

Lee rutas, formas básicas, colores sólidos y transformaciones SVG, construye el
árbol de grupos y escribe un proyecto FCMX cifrado con AES-256-CBC. El proyecto
resultante se puede abrir y seguir editando en Brother CanvasWorkspace.

La función principal es convertir_svg_a_cwprj(origen, destino).
También se puede usar como módulo desde la interfaz CWPRJ a SVG.
"""

from __future__ import annotations

import base64
import copy
import io
import json
import math
import os
import re
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, Optional

_DEPS = Path(__file__).resolve().parent.parent / "python-deps"
if _DEPS.is_dir():
    sys.path.insert(0, str(_DEPS))

import cwprj_a_svg as base

# svgelements se distribuye con la aplicación compilada; para ejecutar el código
# fuente:  python -m pip install svgelements
try:
    import svgelements as se
except ImportError as exc:  # mensaje claro para quien use el código fuente
    raise ImportError(
        "SVG → CWPRJ necesita el módulo svgelements. "
        "Instálalo con: python -m pip install svgelements"
    ) from exc


# svgelements reifica la geometría en píxeles CSS (96 px = 1 pulgada).
# CanvasWorkspace usa SC = 0,01 mm.
PX_A_SC = 25.4 / 96.0 * 100.0
# CanvasWorkspace toma como origen (0, 0) la esquina superior izquierda del
# área de corte. No se debe sumar un margen: hacerlo desplazaba todo el diseño
# 10 mm a la derecha y abajo respecto a la hoja (A4, Carta, etc.).
MARGEN_MUNDO_SC = 0.0

NS_INK = "http://www.inkscape.org/namespaces/inkscape"
_TAGS_IGNORAR = {"defs", "clippath", "mask", "pattern", "symbol", "marker", "metadata",
                 "title", "desc", "style", "script", "switch", "filter"}


@dataclass
class SubrutaSvg:
    start: tuple[float, float]
    ops: list[tuple[str, tuple]] = field(default_factory=list)
    closed: bool = False
    current: tuple[float, float] = (0.0, 0.0)

    def copy_scaled(self, factor: float, dx: float, dy: float) -> "SubrutaSvg":
        def tr(p):
            return (p[0] * factor + dx, p[1] * factor + dy)
        start = tr(self.start)
        cur = start
        ops = []
        for kind, pts in self.ops:
            moved = tuple(tr(p) for p in pts)
            ops.append((kind, moved))
            cur = moved[-1]
        return SubrutaSvg(start, ops, self.closed, cur)


@dataclass
class PiezaSvg:
    nombre: str
    visible: bool
    subrutas: list[SubrutaSvg]
    fill: Optional[tuple[int, int, int, int]]
    stroke: Optional[tuple[int, int, int, int]]
    stroke_width_sc: float
    freeform_id: int = 0
    parent_group_id: object = 0


@dataclass
class GrupoSvg:
    nombre: str
    visible: bool = True
    items: list[object] = field(default_factory=list)  # GrupoSvg o PiezaSvg en orden de pintado
    group_id: int = 0
    parent: Optional["GrupoSvg"] = None

    def total_piezas(self) -> int:
        return sum(1 if isinstance(it, PiezaSvg) else it.total_piezas() for it in self.items)


class SvgInvalido(ValueError):
    pass


def _attr(elem, name: str) -> Optional[str]:
    values = getattr(elem, "values", {}) or {}
    for key in (name, "{" + NS_INK + "}" + name):
        value = values.get(key)
        if value is not None:
            return str(value)
    return None


def _label(elem, fallback: str) -> str:
    value = (_attr(elem, "label") or _attr(elem, "data-cwprj-nombre-original")
             or _attr(elem, "aria-label") or getattr(elem, "id", None) or fallback)
    value = str(value).strip()
    # Illustrator escapa los guiones bajos en los id: Snake_x5F_Cut_x5F_Contorno.
    value = re.sub(r"_x([0-9A-Fa-f]{2,4})_", lambda m: chr(int(m.group(1), 16)), value)
    return value or fallback


def _esta_oculto(elem) -> bool:
    values = getattr(elem, "values", {}) or {}
    display = str(values.get("display", "")).strip().lower()
    visibility = str(values.get("visibility", "")).strip().lower()
    opacity = str(values.get("opacity", "") or getattr(elem, "opacity", "")).strip()
    if display == "none" or visibility in ("hidden", "collapse"):
        return True
    if opacity:
        try:
            if float(opacity.removesuffix("%")) <= 0:
                return True
        except ValueError:
            pass
    return False


def _p(elem) -> tuple[float, float]:
    return (float(elem.x), float(elem.y))


def _segmentos_a_subrutas(path: "se.Path") -> list[SubrutaSvg]:
    """Convierte la lista de segmentos de svgelements a líneas y cúbicas."""
    subrutas: list[SubrutaSvg] = []
    cur: Optional[SubrutaSvg] = None

    def cerrar_actual():
        nonlocal cur
        if cur is not None and cur.ops:
            subrutas.append(cur)
        cur = None

    for seg in path:
        if isinstance(seg, se.Move):
            cerrar_actual()
            cur = SubrutaSvg(_p(seg.end), [], False, _p(seg.end))
            continue
        if cur is None:
            inicio = _p(seg.start) if getattr(seg, "start", None) is not None else _p(seg.end)
            cur = SubrutaSvg(inicio, [], False, inicio)
        elif cur.closed:
            # Algunos SVG dibujan otro trazo después de Z sin repetir M.
            viejo = cur
            cur = SubrutaSvg(viejo.start, [], False, viejo.start)
        if isinstance(seg, se.Close):
            cur.closed = True
            cur.current = cur.start
        elif isinstance(seg, se.CubicBezier):
            c1, c2, p3 = _p(seg.control1), _p(seg.control2), _p(seg.end)
            cur.ops.append(("C", (c1, c2, p3)))
            cur.current = p3
        elif isinstance(seg, se.QuadraticBezier):
            p0, p2 = _p(seg.start), _p(seg.end)
            q = _p(seg.control)
            # Elevación exacta de una cuadrática a cúbica.
            c1 = (p0[0] + 2.0 / 3.0 * (q[0] - p0[0]), p0[1] + 2.0 / 3.0 * (q[1] - p0[1]))
            c2 = (p2[0] + 2.0 / 3.0 * (q[0] - p2[0]), p2[1] + 2.0 / 3.0 * (q[1] - p2[1]))
            cur.ops.append(("C", (c1, c2, p2)))
            cur.current = p2
        elif isinstance(seg, se.Arc):
            for cubic in seg.as_cubic_curves():
                if isinstance(cubic, se.CubicBezier):
                    c1, c2, p3 = _p(cubic.control1), _p(cubic.control2), _p(cubic.end)
                    cur.ops.append(("C", (c1, c2, p3)))
                    cur.current = p3
        elif isinstance(seg, se.Line):
            p = _p(seg.end)
            cur.ops.append(("L", (p,)))
            cur.current = p
        # Los Move sin dibujo no producen una subruta vacía.
    cerrar_actual()
    return subrutas


def _color_svge(c) -> Optional[tuple[int, int, int, int]]:
    if c is None:
        return None
    if isinstance(c, se.Color):
        try:
            red, green, blue = int(c.red), int(c.green), int(c.blue)
        except Exception:
            return None
        alpha = getattr(c, "alpha", None)
        alpha = 255 if alpha is None else int(alpha)
        if alpha <= 0:
            return None
        return alpha, red, green, blue
    return None  # gradientes / patrones no son colores sólidos representables aquí


def _parse_shape(shape, nombre_por_defecto: str, contador: list[int], avisos: list[str]) -> Optional[PiezaSvg]:
    try:
        p = se.Path(shape)
        p.reify()
    except Exception as exc:
        avisos.append(f"{type(shape).__name__} {getattr(shape, 'id', '')}: {exc}")
        return None
    subs = _segmentos_a_subrutas(p)
    if not subs:
        return None
    fill_obj = getattr(p, "fill", None)
    stroke_obj = getattr(p, "stroke", None)
    fill = _color_svge(fill_obj)
    stroke = _color_svge(stroke_obj)
    transparent_fill = isinstance(fill_obj, se.Color) and _color_svge(fill_obj) is None
    transparent_stroke = isinstance(stroke_obj, se.Color) and _color_svge(stroke_obj) is None
    if fill_obj is not None and fill is None and not transparent_fill:
        avisos.append(f"Relleno no sólido omitido en {getattr(shape, 'id', '') or nombre_por_defecto}.")
    if stroke_obj is not None and stroke is None and not transparent_stroke:
        avisos.append(f"Trazo no sólido omitido en {getattr(shape, 'id', '') or nombre_por_defecto}.")
    if fill is None and stroke is None:
        return None
    try:
        width_px = float(getattr(p, "stroke_width", 1.0) or 1.0)
    except Exception:
        width_px = 1.0
    width_sc = max(1.0, round(width_px * PX_A_SC)) if stroke is not None else 35.0
    contador[0] += 1
    name = _label(shape, nombre_por_defecto)
    return PiezaSvg(name, not _esta_oculto(shape), subs, fill, stroke, width_sc)


def _procesar_contenedor(container, parent: GrupoSvg, contador: list[int], avisos: list[str], incluir_ocultos: bool):
    for elem in list(container):
        tag = str((getattr(elem, "values", {}) or {}).get("tag", "")).lower()
        if isinstance(elem, se.Group):
            if tag in _TAGS_IGNORAR:
                continue
            hidden = _esta_oculto(elem)
            if hidden and not incluir_ocultos:
                continue
            g = GrupoSvg(_label(elem, f"Grupo {len(parent.items) + 1}"), not hidden, [], parent=parent)
            _procesar_contenedor(elem, g, contador, avisos, incluir_ocultos)
            if g.items:
                parent.items.append(g)
        elif isinstance(elem, se.Shape):
            if _esta_oculto(elem) and not incluir_ocultos:
                continue
            piece = _parse_shape(elem, "FORMA", contador, avisos)
            if piece is not None:
                if not piece.visible and not incluir_ocultos:
                    continue
                parent.items.append(piece)
        elif tag in ("text", "tspan", "image", "use", "foreignobject", "path"):
            # svgelements ya convierte <path> en Shape. Texto, imágenes y <use>
            # no se inventan como contornos; se avisa para que el usuario lo sepa.
            if tag == "path":
                continue
            avisos.append(f"Elemento SVG <{tag}> omitido: no es un trazado vectorial directo.")


def _todos_los_grupos(roots: Iterable[GrupoSvg]) -> list[GrupoSvg]:
    out: list[GrupoSvg] = []

    def walk(g):
        out.append(g)
        for it in g.items:
            if isinstance(it, GrupoSvg):
                walk(it)

    for r in roots:
        if isinstance(r, GrupoSvg):
            walk(r)
    return out


def _todas_las_piezas(items: Iterable[object]) -> list[PiezaSvg]:
    out: list[PiezaSvg] = []
    for it in items:
        if isinstance(it, GrupoSvg):
            out += _todas_las_piezas(it.items)
        elif isinstance(it, PiezaSvg):
            out.append(it)
    return out


def _normalizar_raiz(virtual: GrupoSvg, nombre: str, root_svg, incluir_ocultos: bool) -> list[GrupoSvg]:
    """Raíces tal cual: piezas sueltas y grupos SVG explícitos.

    No se envuelven las piezas directas en un grupo inventado: así
    CanvasWorkspace las muestra como objetos independientes (y los grupos
    explícitos del SVG se conservan).
    """
    return list(virtual.items)


# ---------------------------------------------------------------------------
# Escritura del XML FCMX y cifrado
# ---------------------------------------------------------------------------


def _e(parent, tag, text=None, **attrs):
    el = ET.SubElement(parent, tag, attrs)
    if text is not None:
        el.text = str(text)
    return el


def _n(value: float, digits: int = 6) -> str:
    s = f"{float(value):.{digits}f}"
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def _argb_dec(color: tuple[int, int, int, int]) -> int:
    a, r, g, b = color
    return ((a & 255) << 24) | ((r & 255) << 16) | ((g & 255) << 8) | (b & 255)


def _fill_hex(color: Optional[tuple[int, int, int, int]]) -> str:
    if color is None:
        return ""
    return "#" + "".join(f"{v:02X}" for v in color)


def _thumbnail_png_bytes(source_svg: Path) -> Optional[bytes]:
    """Intenta producir una miniatura real del SVG con Chrome/Edge; si no, devuelve None."""
    try:
        text = source_svg.read_text(encoding="utf-8-sig", errors="replace")
        if not base._find_browser():
            return None
        with tempfile.TemporaryDirectory(prefix="cwprj-mini-") as td:
            p = Path(td) / "origen.svg"
            p.write_text(text, encoding="utf-8")
            out = Path(td) / "miniatura.png"
            if base.render_preview(p, out, width_px=331) and out.is_file():
                return out.read_bytes()
    except Exception:
        return None
    return None


def construir_xml(roots: list[GrupoSvg], thumbnail_png: Optional[bytes] = None,
                  app_icon_png: Optional[Path] = None, diseno_nombre: str = "",
                  imagen_fondo: Optional[dict] = None, registros_canvas: bool = False,
                  mat_id: Optional[int] = None, area_w: Optional[int] = None, area_h: Optional[int] = None) -> bytes:
    """Construye el XML FCMX completo que espera CanvasWorkspace."""
    groups = _todos_los_grupos(roots)
    next_gid = 1001
    for g in groups:
        g.group_id = next_gid
        next_gid += 1001
    piezas = _todas_las_piezas(roots)  # orden de pintado del SVG: de abajo hacia arriba
    for i, p in enumerate(piezas):
        p.freeform_id = 100001 + i * 997  # únicos y holgados frente a los IDs de grupo

    if imagen_fondo is None:
        imagenes_fondo = []
    elif isinstance(imagen_fondo, dict):
        imagenes_fondo = [imagen_fondo]
    else:
        imagenes_fondo = list(imagen_fondo)
    _n_img = len(imagenes_fondo)
    img_group = None
    if _n_img:
        img_group = GrupoSvg("IMAGENES_IMPRESION", True)
        img_group.group_id = next_gid
        next_gid += 1001
        groups = groups + [img_group]

    if thumbnail_png is None and app_icon_png is not None and app_icon_png.is_file():
        thumbnail_png = app_icon_png.read_bytes()
    if thumbnail_png is None:
        # PNG RGBA 1×1 transparente válido, por si no existe ni el icono.
        thumbnail_png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==")

    root = ET.Element("FCMX")
    fh = _e(root, "FileHeaderSection")
    _e(fh, "FormatIdentifier", "#FCMX")
    _e(fh, "FileVersion", "0100")
    _e(fh, "ContentID", "400000002")
    _e(fh, "SelectLabelName", "")
    _e(fh, "DesignName", diseno_nombre[:100])
    _e(fh, "AuthorName", "")
    _e(fh, "CopyrightNotice", "")
    tbs = _e(fh, "ThumbnailBlockSize")
    _e(tbs, "Width", "3")
    _e(tbs, "Height", "3")
    _e(fh, "ThumbnailImage", base64.b64encode(thumbnail_png).decode("ascii"))
    _e(fh, "StorageMachineModelID", "1APP")
    _e(fh, "SaveMachineVer", "207")
    _e(fh, "SaveOsVer", "Windows 11.0;x64")

    cut = _e(root, "CutDataSection")
    cdh = _e(cut, "CutDataHeaderSection")
    _e(cdh, "CuttingMatID", str(mat_id if mat_id is not None else 17))
    _e(cdh, "CuttingAreaWidth", str(area_w if area_w is not None else 27339))
    _e(cdh, "CuttingAreaHeight", str(area_h if area_h is not None else 42580))
    ls = _e(cut, "LayerSection")
    lhs = _e(ls, "LayerHeaderSection")
    _e(lhs, "SelectedLayerId", "100000")
    _e(lhs, "TotalNumberOfLayers", "1")
    ld = _e(ls, "LayerDataSection")
    _e(ld, "Name", "Layer_0")
    _e(ld, "LayerId", "100000")
    _e(ld, "Visible", "true")
    _e(ld, "Locked", "false")
    pt = _e(ld, "PieceTable")
    pth = _e(pt, "PieceTableHeader")
    _e(pth, "TotalNumberOfPieceTypes", len(piezas) + _n_img)
    _e(pth, "TotalNumberOfAllPieces", len(piezas) + _n_img)
    gs = _e(pt, "GroupSection")
    for g in groups:
        ge = _e(gs, "Group")
        _e(ge, "GroupID", g.group_id)
        _e(ge, "ParentGroupID", g.parent.group_id if g.parent is not None else -1)
        _e(ge, "Name", g.nombre[:100])
        _e(ge, "RotationAngle", "0")
        _e(ge, "Lock", "false")
        _e(ge, "Visible", "true" if g.visible else "false")
        _e(ge, "Asset", "true")

    # Orden del XML = de arriba hacia abajo (el inverso del pintado del SVG).
    for p in reversed(piezas):
        pe = _e(pt, "PieceSection")
        he = _e(pe, "OriginalPieceHeaderSection")
        _e(he, "GroupId", p.parent_group_id)  # se asigna abajo antes de construir
        _e(he, "FreeFormId", p.freeform_id)
        _e(he, "StrokeThickness", _n(p.stroke_width_sc, 0))
        _e(he, "StrokeColor", _argb_dec(p.stroke) if p.stroke is not None else "0")
        _e(he, "FillColor", _argb_dec(p.fill) if p.fill is not None else "0")
        _e(he, "Fill", _fill_hex(p.fill))
        _e(he, "RotationAngle", "0")
        _e(he, "LineType", "0")
        _e(he, "Name", p.nombre[:100] or "FORMA")
        _e(he, "Lock", "false")
        _e(he, "Visible", "true" if p.visible else "false")
        _e(he, "Pierce", "false")
        _e(he, "PierceSpacing", "0")
        _e(he, "CutDrawType", "1")
        _e(he, "AsuraType", "0")
        _e(he, "AdditionalInformation", "")
        dvs = _e(he, "DrawVectorSection")
        _e(dvs, "LineSewType", "0")
        _e(dvs, "SatinZigzagWidth", _n(p.stroke_width_sc, 0))
        for sp in p.subrutas:
            ops = list(sp.ops)
            # Z se representa como punto final explícito de regreso al inicio.
            closed = sp.closed
            if closed:
                end = ops[-1][1][-1] if ops else sp.start
                if math.hypot(end[0] - sp.start[0], end[1] - sp.start[1]) > 1e-6:
                    ops.append(("L", (sp.start,)))
            if not ops:
                continue
            op = _e(pe, "OriginalPathSection")
            ph = _e(op, "PathHeaderSection")
            _e(ph, "OpenOrClosePath", "0" if closed else "1")
            _e(ph, "TargetSeamAllowance", "1")
            _e(ph, "Rhinestone", "0")
            _e(ph, "PaintTheFaceWhenDrawing", "0")
            _e(ph, "CorrectionByScannerCorrectionValue", "0")
            _e(ph, "AddAdditionalLineAtDraw", "0")
            mt = _e(ph, "FcmxMatrixTransform")
            for k in ("m11", "m12", "m21", "m22", "OffsetX", "OffsetY"):
                _e(mt, k, "0")
            # Agrupar operaciones consecutivas del mismo tipo en un Outline.
            outlines: list[tuple[str, list[tuple[float, float]]]] = []
            for kind, pts in ops:
                if outlines and outlines[-1][0] == kind:
                    outlines[-1][1].extend(pts)
                else:
                    outlines.append((kind, list(pts)))
            seg = _e(op, "LineSegmentSection")
            _e(seg, "NumberOfSegments", len(outlines))
            _e(seg, "CutStartPointLineNumber", "0")
            _e(seg, "CutStartPointInteriorPointParameter", "0.5" if closed else "0")
            st = _e(seg, "StartPointCoordinates")
            _e(st, "X", _n(sp.start[0]))
            _e(st, "Y", _n(sp.start[1]))
            for kind, pts in outlines:
                o = _e(seg, "Outline")
                code = "1" if kind == "C" else "0"
                _e(o, "OutlineControlCode", code)
                _e(o, "NumberOfLines", len(pts))
                for x, y in pts:
                    cd = _e(o, "CoordinateData")
                    _e(cd, "X", _n(x))
                    _e(cd, "Y", _n(y))

    for i_img, _img in enumerate(imagenes_fondo):
        gi = img_group.group_id if img_group is not None else (groups[0].group_id if groups else 0)
        pe = _e(pt, "PieceSection")
        he = _e(pe, "OriginalPieceHeaderSection")
        _e(he, "GroupId", gi)
        _e(he, "FreeFormId", 9950001 + i_img * 997)
        _e(he, "StrokeThickness", "0")
        _e(he, "StrokeColor", "0")
        _e(he, "FillColor", "0")
        _e(he, "Fill", "")
        _e(he, "RotationAngle", "0")
        _e(he, "LineType", "0")
        _e(he, "Name", _img.get("nombre") or ("IMAGEN_IMPRESION" if len(imagenes_fondo) == 1 else "IMAGEN_IMPRESION_%02d" % (i_img + 1)))
        _e(he, "Lock", "false")
        _e(he, "Visible", "true")
        _e(he, "Pierce", "false")
        _e(he, "PierceSpacing", "0")
        _e(he, "CutDrawType", "0")
        _e(he, "AsuraType", "0")
        _e(he, "AdditionalInformation", "")
        ie = _e(pe, "ImageElement")
        _e(ie, "Base64Image", _img["base64"])
        mt = _e(ie, "FcmxMatrixTransform")
        for k in ("m11", "m12", "m21", "m22", "OffsetX", "OffsetY"):
            _e(mt, k, _n(_img[k]))
        _e(ie, "DpiAware", "true")
        _e(ie, "Effect", "")

    ed = _e(root, "EditorSection")
    es = _e(ed, "EditorSelectionSection")
    _e(es, "Angle", "0")
    egs = _e(ed, "EditorGroupSelection")
    _e(egs, "GroupId", "-1")
    ecs = _e(ed, "EditorCanvasSection")
    _e(ecs, "ScalePercent", "47.107712")
    _e(ecs, "GridVisible", "true")
    _e(ecs, "CutAreaVisible", "true")
    _e(ecs, "MatVisible", "true")
    _e(ecs, "GridSize", "2540")
    _e(ecs, "GridSizeUnit", "3")
    _e(ecs, "GridColor", "4290756543")
    _e(ecs, "NeedAdjustPosition", "true" if registros_canvas else "false")
    _e(ecs, "AlignMarkVisible", "true" if registros_canvas else "false")
    _e(ecs, "OutputDegree", "0")
    _e(ecs, "EmbPesxMerge", "")
    return ET.tostring(root, encoding="utf-8", xml_declaration=False)


# ---------------------------------------------------------------------------
# API pública
# ---------------------------------------------------------------------------


def leer_svg(svg_path: Path, *, incluir_ocultos: bool = False) -> tuple[list[GrupoSvg], list[PiezaSvg], list[str]]:
    try:
        svg = se.SVG.parse(str(svg_path), reify=False)
    except Exception as exc:
        raise SvgInvalido(f"No se pudo leer el SVG: {exc}") from exc
    contador = [0]
    avisos: list[str] = []
    virtual = GrupoSvg("raíz")
    _procesar_contenedor(svg, virtual, contador, avisos, incluir_ocultos)
    roots = _normalizar_raiz(virtual, svg_path.name, svg, incluir_ocultos)
    if not _todas_las_piezas(roots):
        raise SvgInvalido("El SVG no contiene trazados vectoriales visibles que se puedan convertir.")

    # Asignar a cada pieza su grupo inmediato.
    piezas: list[PiezaSvg] = []

    def walk(items, parent=None):
        for it in items:
            if isinstance(it, GrupoSvg):
                it.parent = parent
                walk(it.items, it)
            elif isinstance(it, PiezaSvg):
                it.parent_group_id = parent if parent is not None else 0
                piezas.append(it)

    walk(roots)
    # El orden de piezas se usa luego invertido; convertir cada subruta a SC y
    # trasladarla al lienzo de CanvasWorkspace.
    piezas_salida: list[PiezaSvg] = []
    for it in piezas:
        it.subrutas = [sp.copy_scaled(PX_A_SC, MARGEN_MUNDO_SC, MARGEN_MUNDO_SC) for sp in it.subrutas]
        piezas_salida.append(it)
    return roots, piezas_salida, avisos


def _png_dimensiones(ruta) -> tuple[int, int]:
    with open(ruta, "rb") as fh:
        cab = fh.read(24)
    if len(cab) < 24 or cab[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("No es un PNG válido: " + str(ruta))
    return int.from_bytes(cab[16:20], "big"), int.from_bytes(cab[20:24], "big")


def _viewbox_numerico(svg_path):
    root = ET.parse(str(svg_path)).getroot()
    vb = root.attrib.get("viewBox")
    if vb:
        v = [float(x) for x in vb.replace(",", " ").split()]
        if len(v) == 4 and v[2] > 0 and v[3] > 0:
            return v
    wa = (root.attrib.get("width") or "").replace("px", "").strip()
    ha = (root.attrib.get("height") or "").replace("px", "").strip()
    try:
        w = float(wa)
        h = float(ha)
        if w > 0 and h > 0:
            return [0.0, 0.0, w, h]
    except Exception:
        pass
    return None


_CANVAS_MAT_IDS = [
    (210.0, 297.0, 5), (297.0, 210.0, 6),        # A4 P/L
    (215.9, 279.4, 7), (279.4, 215.9, 8),        # Letter P/L
    (297.0, 420.0, 15), (420.0, 297.0, 16),      # A3 P/L
    (279.4, 431.8, 17), (431.8, 279.4, 18),      # Ledger P/L
    (305.0, 305.0, 0), (305.0, 610.0, 1), (610.0, 305.0, 4),  # mats 12x12 / 12x24
    (100.0, 148.0, 9), (148.0, 100.0, 10),       # PostCard P/L
]

# Áreas de corte que usa Brother para cada mat estándar, en centésimas de mm
# (los valores de CanvasSizeInfo en CanvasWorkspace). No son simplemente la
# página menos 6 mm: el tapete 12x12, por ejemplo, tiene 296.67 x 298.80 mm.
_CANVAS_CUT_AREAS_SC = {
    0: (29667, 29880),      # 12x12 P
    1: (29667, 60360),      # 12x24 P
    4: (60360, 29667),      # 12x24 L
    5: (20400, 29100),      # A4 P
    6: (29100, 20400),      # A4 L
    7: (20990, 27340),      # Letter P
    8: (27340, 20990),      # Letter L
    9: (9400, 14200),       # Postal P
    10: (14200, 9400),      # Postal L
    15: (29100, 41400),     # A3 P
    16: (41400, 29100),     # A3 L
    17: (27340, 42580),     # Ledger P
    18: (42580, 27340),     # Ledger L
}

_CANVAS_TILING_ID = 11  # "Tamaño personalizado (para Mosaico)"


def _canvas_mat_id(w_mm: float, h_mm: float) -> int:
    """ID de 'mesa de trabajo' de CanvasWorkspace según el tamaño en mm.

    Si no coincide con una medida estándar se usa Tiling (11), que es el
    "Tamaño personalizado (para Mosaico)" del selector de CanvasWorkspace.
    """
    for w, h, i in _CANVAS_MAT_IDS:
        if abs(w - w_mm) <= 1.5 and abs(h - h_mm) <= 1.5:
            return i
    return _CANVAS_TILING_ID


def _quitar_marcas_esquina(roots, pieces, svg_path, k):
    """Quita las piezas de marcas dibujadas en las esquinas (para que el CWPRJ use sus propios registros)."""
    try:
        vb = _viewbox_numerico(svg_path)
        if vb is None:
            return pieces
        W = PX_A_SC * vb[2] * k
        H = PX_A_SC * vb[3] * k
        ax0 = MARGEN_MUNDO_SC
        ay0 = MARGEN_MUNDO_SC
        ax1 = ax0 + W
        ay1 = ay0 + H
        quitados = set()
        for p in pieces:
            bb = base.paths_bounds(list(p.subrutas))
            if not bb:
                continue
            x0, y0, x1, y1 = bb
            w = x1 - x0
            h = y1 - y0
            if w <= 1400 and h <= 1400 and min(x0 - ax0, ax1 - x1) < 3000 and min(y0 - ay0, ay1 - y1) < 3000:
                quitados.add(id(p))
        if not quitados:
            return pieces
        for g in _todos_los_grupos(roots):
            g.items = [it for it in g.items if not (isinstance(it, PiezaSvg) and id(it) in quitados)]
        roots[:] = [it for it in roots if not (isinstance(it, PiezaSvg) and id(it) in quitados)]
        return [p for p in pieces if id(p) not in quitados]
    except Exception:
        return pieces


def _imagen_fondo_dict(svg_path, png_path) -> Optional[dict]:
    """Imagen (captura PNG de la mesa) colocada sobre el mismo viewBox del SVG."""
    if not png_path:
        return None
    vb = _viewbox_numerico(svg_path)
    if vb is None:
        raise ValueError("El SVG no tiene viewBox; no se puede colocar la imagen.")
    w_px, h_px = _png_dimensiones(png_path)
    if w_px <= 0 or h_px <= 0:
        raise ValueError("PNG sin dimensiones válidas.")
    datos = Path(png_path).read_bytes()
    return {
        "base64": base64.b64encode(datos).decode("ascii"),
        "m11": PX_A_SC * vb[2] / w_px,
        "m12": 0.0,
        "m21": 0.0,
        "m22": PX_A_SC * vb[3] / h_px,
        "OffsetX": MARGEN_MUNDO_SC + PX_A_SC * vb[0],
        "OffsetY": MARGEN_MUNDO_SC + PX_A_SC * vb[1],
    }


def _leer_separar_json(ruta) -> dict:
    """Lee el JSON de siluetas que escribe el panel (--separar-json)."""
    datos = json.loads(Path(ruta).read_text(encoding="utf-8-sig"))
    if isinstance(datos, list):
        datos = {"silhouettes": datos}
    if not isinstance(datos, dict):
        raise ValueError("--separar-json: el archivo no contiene un objeto JSON válido.")
    if not (datos.get("silhouettes") or datos.get("piezas")):
        raise ValueError("--separar-json: no trae siluetas ni piezas.")
    return datos


def _imagenes_piezas_dict(png_path, datos: dict, marco: dict) -> list[dict]:
    """Recorta el PNG de impresión por cada silueta (PIL, con transparencia).

    Devuelve una imagen por pieza: mismo m11/m22 que la imagen completa y el
    Offset en la posición real del recorte dentro de la mesa.
    ``marco`` es la imagen completa ya escalada (m11/m22/OffsetX/OffsetY).
    """
    from PIL import Image, ImageDraw

    sils = datos.get("silhouettes") or []
    cap = datos.get("captura") or {}
    try:
        cx0, cy0, cw, ch = float(cap["x"]), float(cap["y"]), float(cap["w"]), float(cap["h"])
    except Exception as exc:
        raise ValueError("--separar-json: faltan las medidas de la captura.") from exc
    if min(cw, ch) <= 0:
        raise ValueError("--separar-json: medidas de captura no válidas.")

    with Image.open(png_path) as original:
        original.load()
        base = original.convert("RGB")
        W, H = base.size

    esc_x = W / cw
    esc_y = H / ch

    # Varias piezas actuales en la cama (p. ej. copias de un sticker): una
    # imagen recortada por cada pieza, aunque la silueta detectada sea una sola
    # (círculos pegados). Se recorta el rectángulo de cada pieza; el contorno
    # de corte sigue siendo el que manda para el corte.
    piezas_cama = datos.get("piezas")
    if isinstance(piezas_cama, list) and len(piezas_cama) >= 1 and (len(piezas_cama) > 1 or not sils):
        salida: list[dict] = []
        for pz in piezas_cama:
            try:
                bx, by, bw, bh = float(pz["x"]), float(pz["y"]), float(pz["w"]), float(pz["h"])
            except (KeyError, TypeError, ValueError):
                continue
            if bw <= 0 or bh <= 0:
                continue
            x0 = max(0, int(math.floor((bx - cx0) * esc_x)) - 1)
            y0 = max(0, int(math.floor((by - cy0) * esc_y)) - 1)
            x1 = min(W, int(math.ceil((bx + bw - cx0) * esc_x)) + 1)
            y1 = min(H, int(math.ceil((by + bh - cy0) * esc_y)) + 1)
            if x1 - x0 < 1 or y1 - y0 < 1:
                continue
            recorte = base.crop((x0, y0, x1, y1))
            buf = io.BytesIO()
            recorte.save(buf, "PNG", compress_level=6)
            img = dict(marco)
            img["base64"] = base64.b64encode(buf.getvalue()).decode("ascii")
            img["OffsetX"] = marco["OffsetX"] + x0 * marco["m11"]
            img["OffsetY"] = marco["OffsetY"] + y0 * marco["m22"]
            img["nombre"] = "IMAGEN_IMPRESION_%02d" % (len(salida) + 1)
            salida.append(img)
        if salida:
            return salida

    try:
        iw = float(datos.get("w") or 0)
        ih = float(datos.get("h") or 0)
        pieza = datos["pieza"]
        px0, py0, pw, ph = float(pieza["x"]), float(pieza["y"]), float(pieza["w"]), float(pieza["h"])
    except Exception as exc:
        raise ValueError("--separar-json: faltan medidas de la imagen o la silueta.") from exc
    if iw <= 0 or ih <= 0 or min(pw, ph) <= 0:
        raise ValueError("--separar-json: medidas de silueta no válidas.")

    ox = (px0 - cx0) * esc_x
    oy = (py0 - cy0) * esc_y
    kx = pw * esc_x / iw
    ky = ph * esc_y / ih
    reescalado = getattr(Image, "Resampling", Image).LANCZOS
    SS = 3  # supermuestreo para suavizar el borde de la máscara
    salida: list[dict] = []
    for sil in sils:
        outer = sil.get("outer") or []
        holes = sil.get("holes") or []
        if len(outer) < 3:
            continue
        pts = [(ox + float(x) * kx, oy + float(y) * ky) for x, y in outer]
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        x0 = max(0, int(math.floor(min(xs))) - 1)
        y0 = max(0, int(math.floor(min(ys))) - 1)
        x1 = min(W, int(math.ceil(max(xs))) + 1)
        y1 = min(H, int(math.ceil(max(ys))) + 1)
        if x1 - x0 < 1 or y1 - y0 < 1:
            continue
        ancho, alto = x1 - x0, y1 - y0
        mask = Image.new("L", (ancho * SS, alto * SS), 0)
        dibujo = ImageDraw.Draw(mask)
        dibujo.polygon([((x - x0) * SS, (y - y0) * SS) for x, y in pts], fill=255)
        for agujero in holes:
            if len(agujero) >= 3:
                hp = [(ox + float(x) * kx, oy + float(y) * ky) for x, y in agujero]
                dibujo.polygon([((x - x0) * SS, (y - y0) * SS) for x, y in hp], fill=0)
        if SS > 1:
            mask = mask.resize((ancho, alto), reescalado)
        recorte = base.crop((x0, y0, x1, y1)).convert("RGBA")
        recorte.putalpha(mask)
        buf = io.BytesIO()
        recorte.save(buf, "PNG", compress_level=6)
        img = dict(marco)
        img["base64"] = base64.b64encode(buf.getvalue()).decode("ascii")
        img["OffsetX"] = marco["OffsetX"] + x0 * marco["m11"]
        img["OffsetY"] = marco["OffsetY"] + y0 * marco["m22"]
        img["nombre"] = "IMAGEN_IMPRESION_%02d" % (len(salida) + 1)
        salida.append(img)
    return salida




def _desplazar_piezas(pieces, dx: float, dy: float) -> None:
    for p in pieces:
        for sp in p.subrutas:
            sp.start = (sp.start[0] + dx, sp.start[1] + dy)
            sp.ops = [
                (kind, tuple((x + dx, y + dy) for x, y in pts))
                for kind, pts in sp.ops
            ]


def _normalizar_piezas_en_mesa(pieces, svg_path):
    """Si todos los trazados quedan fuera de la caja de la mesa, los desplaza dentro."""
    try:
        vb = _viewbox_numerico(svg_path)
        if vb is None or not pieces:
            return (0.0, 0.0)
        ax0 = MARGEN_MUNDO_SC + PX_A_SC * vb[0]
        ay0 = MARGEN_MUNDO_SC + PX_A_SC * vb[1]
        ax1 = ax0 + PX_A_SC * vb[2]
        ay1 = ay0 + PX_A_SC * vb[3]
        todos = [sp for p in pieces for sp in p.subrutas]
        bb = base.paths_bounds(todos)
        if not bb:
            return (0.0, 0.0)
        bx0, by0, bx1, by1 = bb
        dx = dy = 0.0
        tol = 1.0
        hsc = PX_A_SC * vb[3]
        wsc = PX_A_SC * vb[2]
        # Desplazar múltiplos EXACTOS de la página, no alinear al borde: el
        # contenido puede tener su propio margen (p. ej. marcas de registro).
        if hsc > 0:
            if by0 >= ay1 - tol:
                n = int((by0 - ay0) // hsc)
                if n < 1:
                    n = 1
                dy = -n * hsc
            elif by1 <= ay0 + tol:
                n = int((ay0 - by1) // hsc) + 1
                dy = n * hsc
        if wsc > 0:
            if bx0 >= ax1 - tol:
                n = int((bx0 - ax0) // wsc)
                if n < 1:
                    n = 1
                dx = -n * wsc
            elif bx1 <= ax0 + tol:
                n = int((ax0 - bx1) // wsc) + 1
                dx = n * wsc
        if dx or dy:
            _desplazar_piezas(pieces, dx, dy)
        return (dx, dy)
    except Exception:
        return (0.0, 0.0)




def _miniatura_desde_png(ruta, ancho: int = 256):
    """Miniatura cuadrada-ish a partir del PNG de impresión (PIL) o el PNG tal cual."""
    try:
        from PIL import Image
        import io as _io
        with Image.open(ruta) as im:
            im = im.convert("RGB")
            w, h = im.size
            alto = max(1, int(round(ancho * h / float(w))))
            im2 = im.resize((ancho, alto))
            buf = _io.BytesIO()
            im2.save(buf, "PNG")
            return buf.getvalue()
    except Exception:
        try:
            return Path(ruta).read_bytes()
        except Exception:
            return None

def _dpi_png(ruta):
    """DPI horizontal del PNG (chunk pHYs) o None."""
    data = Path(ruta).read_bytes()
    i = 8
    n = len(data)
    while i + 8 <= n:
        ln = int.from_bytes(data[i:i + 4], "big")
        typ = data[i + 4:i + 8]
        if typ == b"pHYs":
            xppm = int.from_bytes(data[i + 8:i + 12], "big")
            unit = data[i + 16]
            if unit == 1 and xppm > 0:
                return xppm * 0.0254
            return None
        i += 12 + ln
    return None


def _factor_escala_fisica(svg_path, png_path):
    """Factor para pasar de la escala px@96 (actual) al tamaño real en mm."""
    if not png_path:
        # Sin PNG: un SVG de Illustrator sin width/height trae el viewBox en puntos (72/in).
        try:
            root = ET.parse(str(svg_path)).getroot()
            if "width" not in root.attrib and "height" not in root.attrib and "viewBox" in root.attrib:
                return 96.0 / 72.0
        except Exception:
            pass
        return 1.0
    try:
        dpi = _dpi_png(png_path)
        if not dpi:
            return 1.0
        vb = _viewbox_numerico(svg_path)
        if vb is None:
            return 1.0
        data = Path(png_path).read_bytes()
        w_px = int.from_bytes(data[16:20], "big")
        mm_real = w_px / dpi * 25.4
        mm_actual = vb[2] * 25.4 / 96.0
        if mm_actual <= 0 or mm_real <= 0:
            return 1.0
        k = mm_real / mm_actual
        if k < 0.2 or k > 5:
            return 1.0
        return k
    except Exception:
        return 1.0


def _escalar_piezas(pieces, k: float) -> None:
    """Escala los trazados y grosores alrededor del margen (origen del lienzo)."""
    for p in pieces:
        for sp in p.subrutas:
            sp.start = (
                MARGEN_MUNDO_SC + (sp.start[0] - MARGEN_MUNDO_SC) * k,
                MARGEN_MUNDO_SC + (sp.start[1] - MARGEN_MUNDO_SC) * k,
            )
            sp.ops = [
                (kind, tuple((MARGEN_MUNDO_SC + (x - MARGEN_MUNDO_SC) * k,
                              MARGEN_MUNDO_SC + (y - MARGEN_MUNDO_SC) * k) for x, y in pts))
                for kind, pts in sp.ops
            ]
        try:
            p.stroke_width_sc = p.stroke_width_sc * k
        except Exception:
            pass

def convertir_svg_a_cwprj(svg_path: Path, cwprj_path: Optional[Path] = None, *,
                          incluir_ocultos: bool = False, miniatura: bool = True,
                          imagen_fondo: Optional[str] = None, registros_canvas: bool = False,
                          separar_json: Optional[str] = None) -> dict:
    """Convierte un SVG a .cwprj y devuelve un diccionario con el informe."""
    source = Path(svg_path).expanduser().resolve()
    if not source.is_file():
        raise FileNotFoundError(f"No existe el SVG: {source}")
    if cwprj_path is None:
        cwprj_path = source.with_suffix(".cwprj")
    dest = Path(cwprj_path).expanduser().resolve()
    roots, pieces, avisos = leer_svg(source, incluir_ocultos=incluir_ocultos)
    img_fondo = _imagen_fondo_dict(source, imagen_fondo) if imagen_fondo else None
    datos_separar = None
    if separar_json:
        datos_separar = _leer_separar_json(separar_json)
        if not imagen_fondo or img_fondo is None:
            raise ValueError("--separar-json necesita el PNG de impresión (--imagen-fondo).")

    # A veces Illustrator exporta el SVG con el contenido desplazado una altura de
    # mesa (el dibujo queda fuera del viewBox). Se recoloca dentro de la caja de
    # la mesa (en unidades SC) para que coincida con la imagen de fondo.
    _ajuste = _normalizar_piezas_en_mesa(pieces, source)

    # El SVG de Illustrator viene en puntos (72/in) pero leer_svg escala como px
    # CSS (96/in): 162 mm en vez de 216. Con los DPI del PNG se conoce el tamaño
    # físico real y se corrige la escala de trazados, grosores e imagen.
    _k_escala = _factor_escala_fisica(source, imagen_fondo)
    if abs(_k_escala - 1.0) > 1e-4:
        _escalar_piezas(pieces, _k_escala)
        if img_fondo:
            img_fondo["m11"] = img_fondo["m11"] * _k_escala
            img_fondo["m22"] = img_fondo["m22"] * _k_escala
    if registros_canvas:
        pieces = _quitar_marcas_esquina(roots, pieces, source, _k_escala)

    # Con --separar-json se recorta el PNG por cada silueta: una ImageElement
    # por pieza (con transparencia) en vez de una sola imagen completa.
    imagenes_piezas = None
    if datos_separar is not None:
        imagenes_piezas = _imagenes_piezas_dict(imagen_fondo, datos_separar, img_fondo)
        if not imagenes_piezas:
            raise ValueError("--separar-json: no se pudo recortar ninguna silueta.")


    # Asignar GroupId a cada pieza antes de serializar.
    groups = _todos_los_grupos(roots)
    next_gid = 1001
    for g in groups:
        g.group_id = next_gid
        next_gid += 1001
    # construir_xml reasigna los mismos IDs de forma determinista; guardar mapa
    # por identidad para que GroupId coincida con el grupo serializado.
    for p in pieces:
        pg = p.parent_group_id
        p.parent_group_id = pg.group_id if isinstance(pg, GrupoSvg) else (int(pg) if isinstance(pg, (int, float)) else 0)

    if imagen_fondo:
        thumb = _miniatura_desde_png(imagen_fondo)
    else:
        thumb = _thumbnail_png_bytes(source) if miniatura else None
    icon = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent)) / "cwprj_icon.png"
    t0 = time.time()
    _vb = _viewbox_numerico(source)
    if _vb is not None and _vb[2] > 0 and _vb[3] > 0:
        _w_mm = PX_A_SC * _vb[2] * _k_escala / 100.0
        _h_mm = PX_A_SC * _vb[3] * _k_escala / 100.0
        _mat_id = _canvas_mat_id(_w_mm, _h_mm)
        if _mat_id in _CANVAS_CUT_AREAS_SC:
            _area_w, _area_h = _CANVAS_CUT_AREAS_SC[_mat_id]
        else:
            # Tiling / personalizado: el área de trabajo es la página completa.
            _area_w = int(round(_w_mm * 100.0))
            _area_h = int(round(_h_mm * 100.0))
    else:
        _mat_id = None
        _area_w = None
        _area_h = None
    xml = construir_xml(roots, thumbnail_png=thumb, app_icon_png=icon, diseno_nombre=source.stem,
                        imagen_fondo=(imagenes_piezas if imagenes_piezas is not None else img_fondo), registros_canvas=registros_canvas,
                        mat_id=_mat_id, area_w=_area_w, area_h=_area_h)
    # construir_xml asigna IDs de grupo de nuevo con el mismo recorrido; las
    # piezas conservan la referencia numérica ya calculada.
    encrypted = base.encrypt_cwprj(xml)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(encrypted)
    return {
        "origen": str(source), "destino": str(dest), "bytes_svg": source.stat().st_size,
        "bytes_cwprj": dest.stat().st_size, "bytes_xml": len(xml), "segundos": time.time() - t0,
        "grupos": len(groups), "piezas": len(pieces),
        "subrutas": sum(len(p.subrutas) for p in pieces),
        "curvas": sum(1 for p in pieces for sp in p.subrutas for k, _ in sp.ops if k == "C"),
        "rectas": sum(1 for p in pieces for sp in p.subrutas for k, _ in sp.ops if k == "L"),
        "imagenes": len(imagenes_piezas) if imagenes_piezas is not None else (1 if img_fondo else 0),
        "avisos": avisos,
    }


def main(argv: Optional[list[str]] = None) -> int:
    import argparse
    ap = argparse.ArgumentParser(description="Convierte SVG a un proyecto editable de Brother CanvasWorkspace (.cwprj).")
    ap.add_argument("entrada", nargs="+", help="Archivo .svg o carpeta con archivos .svg")
    ap.add_argument("-o", "--salida", default="CWPRJ_convertido", help="Carpeta de salida")
    ap.add_argument("--sobrescribir", action="store_true", help="Permite reemplazar un .cwprj existente")
    ap.add_argument("--imagen-fondo", default=None, help="PNG de impresión que se incrusta como pieza de imagen (misma mesa que el SVG)")
    ap.add_argument("--registros-canvas", action="store_true", help="Activa los registros propios de CanvasWorkspace y quita las marcas vectoriales de las esquinas")
    ap.add_argument("--separar-json", default=None, help="JSON con las siluetas (w, h, silhouettes, pieza, captura): recorta el PNG por cada silueta e incrusta una ImageElement por pieza")
    args = ap.parse_args(argv)
    sources: list[Path] = []
    for value in args.entrada:
        p = Path(value).expanduser()
        if p.is_dir():
            sources += sorted(q for q in p.iterdir() if q.suffix.lower() == ".svg")
        elif p.is_file():
            sources.append(p)
        else:
            print(f"ERROR: no existe {p}", file=sys.stderr)
    if not sources:
        print("No se encontraron archivos SVG.", file=sys.stderr)
        return 2
    outdir = Path(args.salida).expanduser()
    had_error = False
    for source in sources:
        dest = outdir / (source.stem + ".cwprj")
        if dest.exists() and not args.sobrescribir:
            print(f"AVISO: ya existe {dest}; usa otro nombre o --sobrescribir.", file=sys.stderr)
            continue
        try:
            info = convertir_svg_a_cwprj(source, dest, imagen_fondo=args.imagen_fondo, registros_canvas=args.registros_canvas, separar_json=args.separar_json)
            print(f"OK: {source.name} → {dest} ({info['piezas']} piezas, {info['imagenes']} imagen(es), {info['curvas']} curvas, {info['segundos']:.2f}s)")
            for warning in info["avisos"][:8]:
                print("  AVISO:", warning)
        except Exception as exc:
            had_error = True
            print(f"ERROR con {source.name}: {exc}", file=sys.stderr)
    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
