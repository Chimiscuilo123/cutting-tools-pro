#!/usr/bin/env python3
"""Convertidor local de proyectos Brother CanvasWorkspace (.cwprj) a SVG por capas.

Uso:
    python cwprj_a_svg.py proyecto.cwprj -o carpeta_de_salida

Opciones útiles:
    --por-corte          Genera además un SVG por cada grupo principal ("corte N").
    --ocultos            Incluye las guías ocultas en el SVG principal (con display="none").
    --solo-contornos     Genera una variante sin relleno y con todos los contornos en negro.
    --sin-png            No intenta crear la vista previa PNG.

Solo usa la biblioteca estándar de Python. No modifica el archivo .cwprj original.
"""

from __future__ import annotations

import argparse
import copy
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unicodedata
import xml.etree.ElementTree as ET
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, Optional

_DEPS = Path(__file__).resolve().parent.parent / "python-deps"
if _DEPS.is_dir():
    sys.path.insert(0, str(_DEPS))


# ---------------------------------------------------------------------------
# Descifrado del contenedor .cwprj
# ---------------------------------------------------------------------------

# Brother CanvasWorkspace guarda el proyecto como XML UTF-8 cifrado con AES-256-CBC.
# La aplicación instalada usa esta clave y este IV estáticos para el formato FCMX.
_KEY = bytes.fromhex(
    "56B5EC09CB25CDF34023B58ECE3A209F99FADE73BAA24F89F9924EB1BC354AFA"
)
_IV = bytes.fromhex("9A8DE9D623E2B1ADCFA5AEFACD9139CF")


def _gf_mul_slow(a: int, b: int) -> int:
    """Multiplicación en GF(2^8), usada solo al construir las tablas de AES."""
    r = 0
    for _ in range(8):
        if b & 1:
            r ^= a
        carry = a & 0x80
        a = (a << 1) & 0xFF
        if carry:
            a ^= 0x1B
        b >>= 1
    return r


def _gf_pow(a: int, e: int) -> int:
    r = 1
    while e:
        if e & 1:
            r = _gf_mul_slow(r, a)
        a = _gf_mul_slow(a, a)
        e >>= 1
    return r


def _build_aes_tables():
    inv = [0 if x == 0 else _gf_pow(x, 254) for x in range(256)]
    sbox = []
    for x in range(256):
        y = inv[x]
        z = y ^ ((y << 1) | (y >> 7)) ^ ((y << 2) | (y >> 6))
        z ^= ((y << 3) | (y >> 5)) ^ ((y << 4) | (y >> 4))
        sbox.append((z & 0xFF) ^ 0x63)
    inv_sbox = [0] * 256
    for i, v in enumerate(sbox):
        inv_sbox[v] = i
    mul = {c: [_gf_mul_slow(a, c) for a in range(256)] for c in (9, 11, 13, 14)}
    return sbox, inv_sbox, mul


_SBOX, _INV_SBOX, _MUL = _build_aes_tables()
_MUL2 = [_gf_mul_slow(x, 2) for x in range(256)]
_MUL3 = [_gf_mul_slow(x, 3) for x in range(256)]


def _aes256_round_keys(key: bytes) -> list[list[int]]:
    if len(key) != 32:
        raise ValueError("AES-256 requiere una clave de 32 bytes")
    w = [list(key[i : i + 4]) for i in range(0, 32, 4)]
    rcon = 1
    for i in range(8, 60):
        t = w[i - 1][:]
        if i % 8 == 0:
            t = [_SBOX[b] for b in (t[1], t[2], t[3], t[0])]
            t[0] ^= rcon
            rcon = _gf_mul_slow(rcon, 2)
        elif i % 8 == 4:
            t = [_SBOX[b] for b in t]
        w.append([w[i - 8][j] ^ t[j] for j in range(4)])
    return [[b for word in w[4 * r : 4 * r + 4] for b in word] for r in range(15)]


_ROUND_KEYS = _aes256_round_keys(_KEY)

# PyCryptodome es opcional. El ejecutable portable lo incluye para descifrar en
# milisegundos; el script también funciona sin él con la implementación pura.
try:  # pragma: no cover - depende del entorno de ejecución
    from Crypto.Cipher import AES as _FAST_AES
except Exception:  # ImportError o extensión nativa ausente
    _FAST_AES = None


def _aes256_decrypt_block(block: bytes) -> bytes:
    """Descifra un bloque AES-256 (16 bytes). Implementación pura en Python."""
    rk = _ROUND_KEYS
    s = [a ^ b for a, b in zip(block, rk[14])]
    mul9, mul11, mul13, mul14 = _MUL[9], _MUL[11], _MUL[13], _MUL[14]
    ib = _INV_SBOX
    for rnd in range(13, -1, -1):
        # InvShiftRows + InvSubBytes
        s = [
            ib[s[0]], ib[s[13]], ib[s[10]], ib[s[7]],
            ib[s[4]], ib[s[1]], ib[s[14]], ib[s[11]],
            ib[s[8]], ib[s[5]], ib[s[2]], ib[s[15]],
            ib[s[12]], ib[s[9]], ib[s[6]], ib[s[3]],
        ]
        k = rk[rnd]
        s = [s[i] ^ k[i] for i in range(16)]
        if rnd:
            out = [0] * 16
            for c in range(0, 16, 4):
                a0, a1, a2, a3 = s[c : c + 4]
                out[c] = mul14[a0] ^ mul11[a1] ^ mul13[a2] ^ mul9[a3]
                out[c + 1] = mul9[a0] ^ mul14[a1] ^ mul11[a2] ^ mul13[a3]
                out[c + 2] = mul13[a0] ^ mul9[a1] ^ mul14[a2] ^ mul11[a3]
                out[c + 3] = mul11[a0] ^ mul13[a1] ^ mul9[a2] ^ mul14[a3]
            s = out
    return bytes(s)


def _aes256_encrypt_block(block: bytes) -> bytes:
    """Cifra un bloque AES-256 (16 bytes). Necesario para escribir .cwprj."""
    rk = _ROUND_KEYS
    s = [a ^ b for a, b in zip(block, rk[0])]
    sb, mul2, mul3 = _SBOX, _MUL2, _MUL3
    for rnd in range(14):
        s = [sb[b] for b in s]
        # ShiftRows (la matriz AES se representa por columnas).
        s = [
            s[0], s[5], s[10], s[15],
            s[4], s[9], s[14], s[3],
            s[8], s[13], s[2], s[7],
            s[12], s[1], s[6], s[11],
        ]
        if rnd < 13:
            out = [0] * 16
            for c in range(0, 16, 4):
                a0, a1, a2, a3 = s[c : c + 4]
                out[c] = mul2[a0] ^ mul3[a1] ^ a2 ^ a3
                out[c + 1] = a0 ^ mul2[a1] ^ mul3[a2] ^ a3
                out[c + 2] = a0 ^ a1 ^ mul2[a2] ^ mul3[a3]
                out[c + 3] = mul3[a0] ^ a1 ^ a2 ^ mul2[a3]
            s = out
        k = rk[rnd + 1]
        s = [s[i] ^ k[i] for i in range(16)]
    return bytes(s)


def encrypt_cwprj(xml_bytes: bytes) -> bytes:
    """Empaqueta XML FCMX como un .cwprj cifrado (AES-256-CBC, PKCS#7)."""
    pad = 16 - (len(xml_bytes) % 16)
    data = xml_bytes + bytes([pad]) * pad
    if _FAST_AES is not None:
        try:
            return _FAST_AES.new(_KEY, _FAST_AES.MODE_CBC, _IV).encrypt(data)
        except Exception:
            pass
    out = bytearray()
    prev = _IV
    for off in range(0, len(data), 16):
        block = bytes(a ^ b for a, b in zip(data[off : off + 16], prev))
        enc = _aes256_encrypt_block(block)
        out.extend(enc)
        prev = enc
    return bytes(out)


def decrypt_cwprj(data: bytes) -> bytes:
    """Devuelve el XML del proyecto. Acepta también XML sin cifrar por comodidad."""
    stripped = data.lstrip()
    if stripped.startswith(b"<FCMX") or stripped.startswith(b"<?xml"):
        if b"<FCMX" in data[:300]:
            return data
    if not data or len(data) % 16:
        raise ValueError("El archivo no tiene un contenedor CWPRJ/FCMX válido.")
    if _FAST_AES is not None:
        try:
            out = _FAST_AES.new(_KEY, _FAST_AES.MODE_CBC, _IV).decrypt(data)
            pad = out[-1]
            if 1 <= pad <= 16 and out[-pad:] == bytes([pad]) * pad:
                result = out[:-pad]
                if b"<FCMX" in result[:300]:
                    return result
        except Exception:
            pass  # Se intenta la implementación pura y se da un error claro abajo.
    out = bytearray()
    prev = _IV
    for off in range(0, len(data), 16):
        block = data[off : off + 16]
        plain = _aes256_decrypt_block(block)
        out.extend(a ^ b for a, b in zip(plain, prev))
        prev = block
    pad = out[-1]
    if pad < 1 or pad > 16 or out[-pad:] != bytes([pad]) * pad:
        raise ValueError(
            "No se pudo descifrar el proyecto: no es un CWPRJ de CanvasWorkspace "
            "o usa una versión/clave distinta."
        )
    result = bytes(out[:-pad])
    if b"<FCMX" not in result[:300]:
        raise ValueError("El proyecto se descifró, pero no contiene el formato FCMX esperado.")
    return result


# ---------------------------------------------------------------------------
# Modelo geométrico
# ---------------------------------------------------------------------------


def _tag(name: str) -> str:
    return "{" + NS_SVG + "}" + name


def _ink(name: str) -> str:
    return "{" + NS_INK + "}" + name


def _sod(name: str) -> str:
    return "{" + NS_SOD + "}" + name


def _txt(parent: Optional[ET.Element], path: str, default: str = "") -> str:
    if parent is None:
        return default
    v = parent.findtext(path)
    return default if v is None else v.strip()


def _bool(s: str) -> bool:
    return s.strip().lower() == "true"


# Una operación es ("L", ((x,y),)) o ("C", (p1,p2,p3)).
Operation = tuple[str, tuple[tuple[float, float], ...]]


@dataclass
class Subpath:
    start: tuple[float, float]
    ops: list[Operation]
    closed: bool

    def iter_points(self):
        yield self.start
        for _, pts in self.ops:
            yield from pts

    def rotate(self, center: tuple[float, float], degrees: float) -> None:
        a = math.radians(degrees)
        co, si = math.cos(a), math.sin(a)
        cx, cy = center

        def apply(p):
            dx, dy = p[0] - cx, p[1] - cy
            return (cx + dx * co - dy * si, cy + dx * si + dy * co)

        self.start = apply(self.start)
        new_ops = []
        for kind, pts in self.ops:
            new_ops.append((kind, tuple(apply(p) for p in pts)))
        self.ops = new_ops

    def copy(self) -> "Subpath":
        return Subpath(self.start, list(self.ops), self.closed)


@dataclass
class Piece:
    index: int
    freeform_id: str
    group_id: str
    name: str
    visible: bool
    locked: bool
    rotation: float
    stroke_thickness: float
    stroke_color: str
    fill_color: str
    fill_text: str
    paths: list[Subpath]
    group: Optional["Group"] = None
    paint: dict = field(default_factory=dict)

    def signature(self) -> dict:
        return {
            "tipo": "pieza",
            "id": self.freeform_id,
            "nombre": self.name,
            "grupo_id": self.group_id,
            "rotacion_original": self.rotation,
            "visible_original": self.visible,
            "subrutas": len(self.paths),
            "segmentos_curva": sum(
                1 for sp in self.paths for k, _ in sp.ops if k == "C"
            ),
            "segmentos_rectos": sum(
                1 for sp in self.paths for k, _ in sp.ops if k == "L"
            ),
        }


@dataclass
class Group:
    group_id: str
    parent_id: str
    name: str
    rotation: float
    visible: bool
    locked: bool
    asset: bool
    seq: int
    children: list["Group"] = field(default_factory=list)
    pieces: list[Piece] = field(default_factory=list)
    parent: Optional["Group"] = None
    layer_id: str = ""
    layer_visible: bool = True

    def max_index(self) -> int:
        vals = [p.index for p in self.pieces]
        vals += [c.max_index() for c in self.children if c.max_index() >= 0]
        return max(vals) if vals else -1

    def all_pieces(self) -> Iterable[Piece]:
        yield from self.pieces
        for c in self.children:
            yield from c.all_pieces()

    def is_effectively_visible(self) -> bool:
        g: Optional[Group] = self
        while g is not None:
            if not g.visible or not g.layer_visible:
                return False
            g = g.parent
        return True


@dataclass
class LayerBlock:
    """Una capa real de CanvasWorkspace y sus grupos superiores."""

    layer_id: str
    name: str
    visible: bool
    locked: bool
    roots: list[Group]
    direct_pieces: list[Piece]

    def all_groups(self) -> list[Group]:
        out: list[Group] = []

        def walk(g: Group):
            out.append(g)
            for c in g.children:
                walk(c)

        for r in self.roots:
            walk(r)
        return out

    def all_pieces(self) -> list[Piece]:
        out: list[Piece] = list(self.direct_pieces)
        for r in self.roots:
            out.extend(r.all_pieces())
        return out


def _parse_subpath(elem: ET.Element) -> Optional[Subpath]:
    ls = elem.find("LineSegmentSection")
    if ls is None:
        return None
    st = ls.find("StartPointCoordinates")
    if st is None:
        return None
    start = (float(st.findtext("X")), float(st.findtext("Y")))
    ops: list[Operation] = []
    for outline in ls.findall("Outline"):
        code = _txt(outline, "OutlineControlCode", "0")
        pts = [
            (float(c.findtext("X")), float(c.findtext("Y")))
            for c in outline.findall("CoordinateData")
        ]
        if code == "1":
            if len(pts) % 3:
                raise ValueError("Curva Bézier con cantidad de puntos no válida.")
            for i in range(0, len(pts), 3):
                ops.append(("C", tuple(pts[i : i + 3])))
        elif code == "0":
            for p in pts:
                ops.append(("L", (p,)))
        else:
            raise ValueError(f"Tipo de contorno no soportado: {code}")
    closed = _txt(elem, "PathHeaderSection/OpenOrClosePath", "0") != "1"
    return Subpath(start, ops, closed)


def _argb(value: Optional[int]) -> Optional[tuple[int, int, int, int]]:
    if value is None:
        return None
    value &= 0xFFFFFFFF
    return ((value >> 24) & 255, (value >> 16) & 255, (value >> 8) & 255, value & 255)


def _color_from_argb_int(text: str) -> Optional[tuple[int, int, int, int]]:
    if not text:
        return None
    try:
        color = _argb(int(float(text)))
    except ValueError:
        return None
    return color if color and color[0] else None


def _color_from_paint(text: str) -> Optional[tuple[int, int, int, int]]:
    """Lee los colores sólidos que usa CanvasWorkspace (#AARRGGBB / #RRGGBB)."""
    s = (text or "").strip()
    if not s or s.lower() in ("none", "transparent"):
        return None
    if s.startswith("#"):
        h = s[1:]
        if len(h) == 8:
            try:
                a, r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4, 6))
                return (a, r, g, b) if a else None
            except ValueError:
                return None
        if len(h) == 6:
            try:
                return (255, int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
            except ValueError:
                return None
    return None


def _paint_attributes(piece: Piece, only_outline: bool = False) -> dict[str, str]:
    """Traduce el color nativo a atributos SVG.

    En FCMX, Fill vacío significa usar FillColor (negro de 32 bits en estos proyectos).
    StrokeColor 0/alfa 0 significa sin contorno. El PDF de Brother usa relleno
    even-odd para todas las piezas visibles.
    """
    fill = _color_from_paint(piece.fill_text)
    if fill is None and not (piece.fill_text or "").strip():
        fill = _color_from_argb_int(piece.fill_color)
    stroke = _color_from_argb_int(piece.stroke_color)
    if only_outline:
        fill = None
        stroke = (255, 0, 0, 0)
        width = piece.stroke_thickness or 35.0
    else:
        width = piece.stroke_thickness
        if stroke is not None and width <= 0:
            stroke = None
    attrs: dict[str, str] = {"fill-rule": "evenodd"}
    if fill is None:
        attrs["fill"] = "none"
    else:
        a, r, g, b = fill
        attrs["fill"] = f"#{r:02x}{g:02x}{b:02x}"
        if a != 255:
            attrs["fill-opacity"] = _fmt(a / 255.0, 5)
    if stroke is None:
        attrs["stroke"] = "none"
    else:
        a, r, g, b = stroke
        attrs["stroke"] = f"#{r:02x}{g:02x}{b:02x}"
        attrs["stroke-width"] = _fmt(width, 4)
        if a != 255:
            attrs["stroke-opacity"] = _fmt(a / 255.0, 5)
        # Brother usa extremos planos, unión en esquina y sin guiones.
        attrs["stroke-linecap"] = "butt"
        attrs["stroke-linejoin"] = "miter"
        attrs["stroke-dasharray"] = "none"
    return attrs


def parse_project(xml_bytes: bytes) -> tuple[list[Piece], list[LayerBlock], ET.Element]:
    root = ET.fromstring(xml_bytes)
    if root.tag != "FCMX":
        raise ValueError("El XML descifrado no es un proyecto FCMX.")
    blocks: list[LayerBlock] = []
    pieces: list[Piece] = []
    global_piece_index = 0
    layer_section = root.find("CutDataSection/LayerSection")
    if layer_section is None:
        raise ValueError("El proyecto no contiene datos de capas (LayerSection).")
    for layer_elem in layer_section.findall("LayerDataSection"):
        layer_id = _txt(layer_elem, "LayerId")
        layer_name = _txt(layer_elem, "Name")
        layer_visible = _bool(_txt(layer_elem, "Visible", "true"))
        layer_locked = _bool(_txt(layer_elem, "Locked", "false"))
        table = layer_elem.find("PieceTable")
        if table is None:
            blocks.append(LayerBlock(layer_id, layer_name, layer_visible, layer_locked, [], []))
            continue
        groups_by_id: dict[str, Group] = {}
        ordered_groups: list[Group] = []
        group_section = table.find("GroupSection")
        if group_section is not None:
            for seq, ge in enumerate(group_section.findall("Group")):
                gid = _txt(ge, "GroupID")
                grp = Group(
                    group_id=gid,
                    parent_id=_txt(ge, "ParentGroupID", "-1"),
                    name=_txt(ge, "Name"),
                    rotation=float(_txt(ge, "RotationAngle", "0") or 0),
                    visible=_bool(_txt(ge, "Visible", "true")),
                    locked=_bool(_txt(ge, "Lock", "false")),
                    asset=_bool(_txt(ge, "Asset", "true")),
                    seq=seq,
                    layer_id=layer_id,
                    layer_visible=layer_visible,
                )
                groups_by_id[gid] = grp
                ordered_groups.append(grp)
        for grp in ordered_groups:
            parent = groups_by_id.get(grp.parent_id)
            if parent is not None and parent is not grp:
                grp.parent = parent
                parent.children.append(grp)
        roots = [g for g in ordered_groups if g.parent is None]
        # Los datos de pieza pueden venir antes o después de sus grupos en teoría.
        # En FCMX van después de GroupSection; se procesan todos los hijos PieceSection.
        direct: list[Piece] = []
        for pe in table.findall("PieceSection"):
            he = pe.find("OriginalPieceHeaderSection")
            if he is None:
                continue
            gid = _txt(he, "GroupId", "0")
            paths = [
                sp
                for orig in pe.findall("OriginalPathSection")
                if (sp := _parse_subpath(orig)) is not None
            ]
            # Algunos proyectos pueden guardar una imagen incrustada en vez de rutas.
            # No se rasteriza ni se inventa geometría: se informa en la salida de consola.
            piece = Piece(
                index=global_piece_index,
                freeform_id=_txt(he, "FreeFormId"),
                group_id=gid,
                name=_txt(he, "Name"),
                visible=_bool(_txt(he, "Visible", "true")),
                locked=_bool(_txt(he, "Lock", "false")),
                rotation=float(_txt(he, "RotationAngle", "0") or 0),
                stroke_thickness=float(_txt(he, "StrokeThickness", "35") or 35),
                stroke_color=_txt(he, "StrokeColor", "0"),
                fill_color=_txt(he, "FillColor", "0"),
                fill_text=_txt(he, "Fill"),
                paths=paths,
            )
            if pe.find("ImageElement") is not None:
                print(
                    f"AVISO: pieza {piece.freeform_id} es una imagen; se conserva su "
                    "posición en el informe, pero no se incrusta como trazado vectorial.",
                    file=sys.stderr,
                )
            piece.paint = _paint_attributes(piece)
            grp = groups_by_id.get(gid)
            if grp is None:
                piece.group_id = "0"
                direct.append(piece)
            else:
                piece.group = grp
                grp.pieces.append(piece)
            pieces.append(piece)
            global_piece_index += 1
        blocks.append(LayerBlock(layer_id, layer_name, layer_visible, layer_locked, roots, direct))
    return pieces, blocks, root


# ---------------------------------------------------------------------------
# Rotaciones reales y geometría final
# ---------------------------------------------------------------------------


def _cubic_extrema(p0: float, p1: float, p2: float, p3: float) -> list[float]:
    vals = [p0, p3]
    a = -p0 + 3 * p1 - 3 * p2 + p3
    b = 2 * (p0 - 2 * p1 + p2)
    c = p1 - p0
    if abs(a) < 1e-12:
        if abs(b) > 1e-12:
            t = -c / b
            if 0 < t < 1:
                vals.append(
                    (1 - t) ** 3 * p0
                    + 3 * (1 - t) ** 2 * t * p1
                    + 3 * (1 - t) * t * t * p2
                    + t**3 * p3
                )
    else:
        disc = b * b - 4 * a * c
        if disc >= 0:
            for t in ((-b + math.sqrt(disc)) / (2 * a), (-b - math.sqrt(disc)) / (2 * a)):
                if 0 < t < 1:
                    vals.append(
                        (1 - t) ** 3 * p0
                        + 3 * (1 - t) ** 2 * t * p1
                        + 3 * (1 - t) * t * t * p2
                        + t**3 * p3
                    )
    return vals


def paths_bounds(paths: Iterable[Subpath]) -> Optional[tuple[float, float, float, float]]:
    """Límites exactos de las curvas (extremos de Bézier, no solo su caja de control)."""
    xs: list[float] = []
    ys: list[float] = []
    for sp in paths:
        cur = sp.start
        xs.append(cur[0])
        ys.append(cur[1])
        for kind, pts in sp.ops:
            if kind == "L":
                cur = pts[0]
                xs.append(cur[0])
                ys.append(cur[1])
            else:
                c1, c2, end = pts
                xs += _cubic_extrema(cur[0], c1[0], c2[0], end[0])
                ys += _cubic_extrema(cur[1], c1[1], c2[1], end[1])
                cur = end
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def _union_bounds(items: Iterable[Optional[tuple[float, float, float, float]]]):
    boxes = [b for b in items if b is not None]
    if not boxes:
        return None
    return (
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    )


def apply_real_rotations(blocks: list[LayerBlock]) -> None:
    """Replica las rotaciones que aplica CanvasWorkspace al cargar y exportar.

    El XML guarda la geometría sin el giro final y el ángulo por separado.
    Las piezas giran alrededor del centro de sus límites exactos. Un grupo gira
    alrededor del centro de la unión de sus hijos ya transformados. Los giros
    se aplican de dentro hacia fuera. Se incorporan a las coordenadas (no se
    dejan como transformaciones SVG) para que cualquier plotter los entienda.
    """

    def transform_piece(piece: Piece) -> list[Subpath]:
        paths = [sp.copy() for sp in piece.paths]
        if piece.rotation and paths:
            bb = paths_bounds(paths)
            if bb is not None:
                center = ((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)
                for sp in paths:
                    sp.rotate(center, piece.rotation)
        return paths

    def transform_group(group: Group) -> tuple[list[tuple[Piece, list[Subpath]]], list[Subpath], Optional[tuple]]:
        results: list[tuple[Piece, list[Subpath]]] = []
        all_paths: list[Subpath] = []
        for piece in group.pieces:
            paths = transform_piece(piece)
            results.append((piece, paths))
            all_paths += paths
        for child in group.children:
            child_results, child_paths, child_bounds = transform_group(child)
            results += child_results
            all_paths += child_paths
        bb = _union_bounds(paths_bounds(paths) for _, paths in results)
        if group.rotation and all_paths and bb is not None:
            center = ((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)
            for sp in all_paths:
                sp.rotate(center, group.rotation)
            bb = _union_bounds(paths_bounds(paths) for _, paths in results)
        return results, all_paths, bb

    # Guardamos el resultado en el campo paths de cada pieza. Cada objeto se
    # transforma una sola vez aunque el mismo grupo se use en varias salidas.
    for block in blocks:
        for root in block.roots:
            results, _, _ = transform_group(root)
            for piece, paths in results:
                piece.paths = paths
        for piece in block.direct_pieces:
            piece.paths = transform_piece(piece)


# ---------------------------------------------------------------------------
# Escritura SVG por capas
# ---------------------------------------------------------------------------

NS_SVG = "http://www.w3.org/2000/svg"
NS_INK = "http://www.inkscape.org/namespaces/inkscape"
NS_SOD = "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
ET.register_namespace("", NS_SVG)
ET.register_namespace("inkscape", NS_INK)
ET.register_namespace("sodipodi", NS_SOD)

_XML_INVALID = dict.fromkeys(
    [i for i in range(32) if i not in (9, 10, 13)], "\ufffd"
)


def _clean(text: str) -> str:
    return (text or "").translate(_XML_INVALID)


def _slug(text: str, fallback: str = "elemento") -> str:
    s = unicodedata.normalize("NFKD", _clean(text)).encode("ascii", "ignore").decode("ascii")
    s = "".join(ch.lower() if ch.isalnum() else "-" for ch in s)
    s = "-".join(part for part in s.split("-") if part)
    return s or fallback


def _fmt(v: float, digits: int = 3) -> str:
    s = f"{v:.{digits}f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def _d_for_paths(paths: list[Subpath], ox: float, oy: float) -> str:
    chunks: list[str] = []
    for sp in paths:
        chunks.append(f"M{_fmt(sp.start[0]-ox)} {_fmt(sp.start[1]-oy)}")
        for kind, pts in sp.ops:
            if kind == "L":
                p = pts[0]
                chunks.append(f"L{_fmt(p[0]-ox)} {_fmt(p[1]-oy)}")
            else:
                c1, c2, p = pts
                chunks.append(
                    f"C{_fmt(c1[0]-ox)} {_fmt(c1[1]-oy)} "
                    f"{_fmt(c2[0]-ox)} {_fmt(c2[1]-oy)} "
                    f"{_fmt(p[0]-ox)} {_fmt(p[1]-oy)}"
                )
        if sp.closed:
            chunks.append("Z")
    return " ".join(chunks)


def _svg_root(width_sc: float, height_sc: float, title: str, desc: str) -> ET.Element:
    attrs = {
        "version": "1.1",
        "width": f"{width_sc/100.0:.3f}mm",
        "height": f"{height_sc/100.0:.3f}mm",
        "viewBox": f"0 0 {_fmt(width_sc)} {_fmt(height_sc)}",
        "id": "svg-cwprj",
        "data-cwprj-unidad": "0.01mm",
        "data-cwprj-escala": "1 unidad SVG = 0,01 mm; tamaño físico en width/height",
    }
    svg = ET.Element(_tag("svg"), attrs)
    ET.SubElement(svg, _tag("title")).text = _clean(title)
    ET.SubElement(svg, _tag("desc")).text = _clean(desc)
    return svg


def _add_path(parent: ET.Element, piece: Piece, ox: float, oy: float, only_outline: bool, hidden: bool):
    attrs = {
        "id": "pieza-" + _slug(piece.freeform_id, "sin-id"),
        "data-cwprj-tipo": "pieza",
        "data-cwprj-freeform-id": piece.freeform_id,
        "data-cwprj-nombre-original": _clean(piece.name),
        _ink("label"): _clean(piece.name or "Forma"),
        "d": _d_for_paths(piece.paths, ox, oy),
    }
    attrs.update(_paint_attributes(piece, only_outline))
    if hidden:
        attrs["display"] = "none"
        attrs["data-cwprj-visible-original"] = "false"
    if piece.locked:
        attrs["data-cwprj-bloqueado-original"] = "true"
    ET.SubElement(parent, _tag("path"), attrs)


def _add_group_children(
    parent: ET.Element,
    group: Group,
    ox: float,
    oy: float,
    include_hidden: bool,
    only_outline: bool,
    inherited_hidden: bool = False,
    is_existing_layer: bool = False,
):
    hidden_here = inherited_hidden or not group.visible or not group.layer_visible
    if hidden_here and not include_hidden:
        return
    if is_existing_layer:
        # La capa SVG ya es el propio grupo superior: no se duplica dentro de sí misma.
        g = parent
    else:
        attrs = {
            "id": "grupo-" + _slug(group.group_id, "sin-id"),
            "data-cwprj-tipo": "grupo",
            "data-cwprj-grupo-id": group.group_id,
            "data-cwprj-nombre-original": _clean(group.name),
            "data-cwprj-rotacion-original": _fmt(group.rotation, 6),
            _ink("label"): _clean(group.name or "Grupo"),
        }
        if hidden_here:
            attrs["display"] = "none"
            attrs["data-cwprj-visible-original"] = "false"
        if group.locked:
            attrs["data-cwprj-bloqueado-original"] = "true"
            attrs[_sod("insensitive")] = "true"
        g = ET.SubElement(parent, _tag("g"), attrs)
    # El PDF de Brother pinta las piezas en orden inverso al XML. Para conservar
    # exactamente el apilado se intercalan hijos y piezas por su índice original.
    items: list[tuple[int, int, object]] = []
    for p in group.pieces:
        if not p.paths:
            continue
        if not p.visible and not include_hidden:
            continue
        items.append((p.index, 0, p))
    for c in group.children:
        mi = c.max_index()
        if mi >= 0:
            items.append((mi, 1, c))
    for _, typ, obj in sorted(items, key=lambda t: (-t[0], t[1])):
        if typ == 0:
            p = obj  # type: ignore[assignment]
            _add_path(g, p, ox, oy, only_outline, inherited_hidden or hidden_here or not p.visible)
        else:
            _add_group_children(g, obj, ox, oy, include_hidden, only_outline, hidden_here)  # type: ignore[arg-type]


def _layer_items_for_block(block: LayerBlock) -> list[tuple[str, object, int]]:
    """Elementos que se promoverán a capas SVG: grupos raíz y piezas sueltas."""
    items: list[tuple[str, object, int]] = []
    for g in block.roots:
        items.append(("group", g, g.max_index()))
    for p in block.direct_pieces:
        if p.paths:
            items.append(("piece", p, p.index))
    return sorted(items, key=lambda t: -t[2])


def _visible_pieces_in_layeritem(kind: str, obj: object, include_hidden: bool) -> list[Piece]:
    if kind == "group":
        g: Group = obj  # type: ignore[assignment]
        if not include_hidden and not g.is_effectively_visible():
            return []
        return [
            p
            for p in g.all_pieces()
            if p.paths
            and (include_hidden or (p.visible and g.is_effectively_visible() and _piece_visible(p)))
        ]
    p: Piece = obj  # type: ignore[assignment]
    if not p.visible and not include_hidden:
        return []
    return [p] if p.paths else []


def _piece_visible(piece: Piece) -> bool:
    return piece.visible and (piece.group is None or piece.group.is_effectively_visible())


def _bounds_for_pieces(pieces: Iterable[Piece]):
    return _union_bounds(paths_bounds(p.paths) for p in pieces)


_MARGIN_SC = 100.0  # 1 mm de margen limpio; el trazo máximo observado mide 0.35 mm.


def _piezas_visibles_grupo(g: "Group") -> list["Piece"]:
    return _visible_pieces_in_layeritem("group", g, False)


def generar_lineas_division(blocks: list[LayerBlock], *, margen_mm: float = 0.8) -> dict:
    """Detecta islas visibles y crea una retícula de líneas que las separa.

    Para cada grupo superior visible se separan sus subgrupos de arte visual
    (los grupos ocultos, como las guías manuales, no participan). La partición
    es guillotina: en cada zona se elige el mayor hueco libre vertical u
    horizontal, se traza una línea por el centro del hueco y se repite en ambos
    lados. Las líneas exteriores rodean cada zona de trabajo. Se devuelven en
    las mismas unidades internas (0,01 mm) que las piezas CWPRJ.
    """
    margen = max(0.0, margen_mm) * 100.0
    lineas: list[tuple[float, float, float, float]] = []
    zonas: list[dict] = []

    def bbox_grupo(g: "Group"):
        return _bounds_for_pieces(_piezas_visibles_grupo(g))

    for block in blocks:
        if not block.visible:
            continue
        for root in block.roots:
            if not root.is_effectively_visible():
                continue
            elementos: list[tuple[str, tuple[float, float, float, float]]] = []
            # Los hijos visibles representan los grupos de arte (iconos/logos).
            # Si un hijo contiene a su vez subgrupos, se usa su envolvente.
            for child in sorted(root.children, key=lambda g: g.seq):
                if not child.is_effectively_visible():
                    continue
                bb = bbox_grupo(child)
                if bb is not None:
                    elementos.append((child.name or f"grupo-{child.group_id}", bb))
            # Algunas piezas están directamente en el grupo superior, sin un
            # subgrupo propio (p. ej. DEMONIO, helcat y BRAZZERS). Cada una es
            # una isla independiente: no se deben sumar en una sola envolvente.
            for piece in sorted(root.pieces, key=lambda p: p.index):
                if piece.paths and _piece_visible(piece):
                    bb = paths_bounds(piece.paths)
                    if bb is not None:
                        elementos.append((piece.name or f"pieza-{piece.freeform_id}", bb))
            if not elementos:
                # Un grupo visible sin hijos: puede dividirse por piezas sueltas
                # únicamente si están efectivamente presentes.
                bb = bbox_grupo(root)
                if bb is None:
                    continue
                elementos.append((root.name or "dibujo", bb))
            todos = [bb for _, bb in elementos]
            region = (min(b[0] for b in todos) - margen, min(b[1] for b in todos) - margen,
                      max(b[2] for b in todos) + margen, max(b[3] for b in todos) + margen)
            # Marco exterior de la zona de trabajo.
            x0, y0, x1, y1 = region
            lineas.extend([(x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)])
            zonas.append({"grupo": root.name, "piezas": len(elementos), "lineas": 4})

            def partir(zona, indices):
                if len(indices) <= 1:
                    return
                zx0, zy0, zx1, zy1 = zona
                mejor = None  # (hueco, orientación, corte, izquierda, derecha)
                por_x = sorted(indices, key=lambda i: (elementos[i][1][0] + elementos[i][1][2]) / 2)
                for k in range(1, len(por_x)):
                    izq, der = por_x[:k], por_x[k:]
                    gap = min(elementos[i][1][0] for i in der) - max(elementos[i][1][2] for i in izq)
                    if gap > 0 and (mejor is None or gap > mejor[0]):
                        corte = (max(elementos[i][1][2] for i in izq) + min(elementos[i][1][0] for i in der)) / 2
                        mejor = (gap, "V", corte, izq, der)
                por_y = sorted(indices, key=lambda i: (elementos[i][1][1] + elementos[i][1][3]) / 2)
                for k in range(1, len(por_y)):
                    arriba, abajo = por_y[:k], por_y[k:]
                    gap = min(elementos[i][1][1] for i in abajo) - max(elementos[i][1][3] for i in arriba)
                    if gap > 0 and (mejor is None or gap > mejor[0]):
                        corte = (max(elementos[i][1][3] for i in arriba) + min(elementos[i][1][1] for i in abajo)) / 2
                        elegido = (gap, "H", corte, arriba, abajo)
                        if mejor is None or gap > mejor[0]:
                            mejor = elegido
                if mejor is None:
                    return
                _gap, orient, corte, uno, dos = mejor
                if orient == "V":
                    lineas.append((corte, zy0, corte, zy1))
                    zonas[-1]["lineas"] += 1
                    partir((zx0, zy0, corte, zy1), uno)
                    partir((corte, zy0, zx1, zy1), dos)
                else:
                    lineas.append((zx0, corte, zx1, corte))
                    zonas[-1]["lineas"] += 1
                    partir((zx0, zy0, zx1, corte), uno)
                    partir((zx0, corte, zx1, zy1), dos)

            partir(region, list(range(len(elementos))))
    # Quitar posibles duplicados exactos manteniendo el orden.
    vistas = set()
    limpias = []
    for a, b, c, d in lineas:
        k = tuple(round(v, 3) for v in (a, b, c, d))
        if k not in vistas:
            vistas.add(k)
            limpias.append((a, b, c, d))
    return {"lineas": limpias, "zonas": zonas, "numero_lineas": len(limpias),
            "grupos_mayores": len(zonas), "islas": sum(z["piezas"] for z in zonas)}


def make_guides_svg(blocks: list[LayerBlock], title: str = "Líneas de división automáticas",
                    desc: str = "") -> tuple[str, dict]:
    """SVG vectorial independiente con las líneas automáticas en negro (0,35 mm)."""
    piezas = [p for b in blocks for g in b.roots for p in _visible_pieces_in_layeritem("group", g, False)]
    # Incluir también posibles piezas sueltas visibles de la capa.
    piezas += [p for b in blocks for p in b.direct_pieces if p.paths and _piece_visible(p)]
    bb = _bounds_for_pieces(piezas)
    if bb is None:
        raise ValueError("No hay arte visible para calcular divisiones.")
    info = generar_lineas_division(blocks)
    lineas = info["lineas"]
    if not lineas:
        raise ValueError("No se detectaron zonas divisibles.")
    todas_x = [bb[0], bb[2]] + [v for a, b, c, d in lineas for v in (a, c)]
    todas_y = [bb[1], bb[3]] + [v for a, b, c, d in lineas for v in (b, d)]
    ox, oy = min(todas_x) - _MARGIN_SC, min(todas_y) - _MARGIN_SC
    w, h = max(todas_x) - ox + _MARGIN_SC, max(todas_y) - oy + _MARGIN_SC
    svg = _svg_root(w, h, title, desc or "Líneas para dividir y separar los grupos visibles del proyecto. Trazo negro de 0,35 mm.")
    svg.set("data-cwprj-tipo", "divisiones-automaticas")
    g = ET.SubElement(svg, _tag("g"), {"id": "lineas-division-automaticas", "fill": "none",
                                        "stroke": "#000000", "stroke-width": "35", "stroke-linecap": "butt"})
    for i, (x1, y1, x2, y2) in enumerate(lineas, 1):
        ET.SubElement(g, _tag("path"), {"id": f"division-{i}", "d": f"M{_fmt(x1 - ox)} {_fmt(y1 - oy)} L{_fmt(x2 - ox)} {_fmt(y2 - oy)}"})
    info = dict(info)
    info.update({"width_mm": w / 100.0, "height_mm": h / 100.0})
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(svg, encoding="unicode"), info


def make_svg_document(
    blocks: list[LayerBlock],
    *,
    title: str,
    include_hidden: bool = False,
    only_outline: bool = False,
    single_layer: Optional[tuple[str, object, LayerBlock]] = None,
    source_name: str = "",
) -> tuple[str, dict]:
    """Construye un SVG completo. Si single_layer se indica, recorta a ese elemento."""
    if single_layer is None:
        layer_entries = []
        for block in blocks:
            for kind, obj, idx in _layer_items_for_block(block):
                layer_entries.append((block, kind, obj, idx))
        frame_pieces: list[Piece] = []
        for block, kind, obj, _ in layer_entries:
            frame_pieces += _visible_pieces_in_layeritem(kind, obj, include_hidden)
    else:
        name, obj, block = single_layer
        kind = "group" if isinstance(obj, Group) else "piece"
        layer_entries = [(block, kind, obj, 0)]
        frame_pieces = _visible_pieces_in_layeritem(kind, obj, include_hidden)
    bb = _bounds_for_pieces(frame_pieces)
    if bb is None:
        raise ValueError("El proyecto no contiene trazados vectoriales visibles para exportar.")
    ox = bb[0] - _MARGIN_SC
    oy = bb[1] - _MARGIN_SC
    w = (bb[2] - bb[0]) + 2 * _MARGIN_SC
    h = (bb[3] - bb[1]) + 2 * _MARGIN_SC
    desc = (
        f"Convertido de {source_name or 'un proyecto Brother CanvasWorkspace (.cwprj)'} al formato SVG. "
        "Cada grupo superior del proyecto se ha promovido a una capa SVG con nombre editable y sus "
        "subgrupos originales se conservan anidados. Las capas están en orden de apilado; "
        "las piezas y curvas son vectores independientes, no una imagen. "
        "Los giros están incorporados en las coordenadas. "
        "El color y el relleno de cada forma son los del proyecto original, no los de la interfaz. "
    )
    if only_outline:
        desc += "Variante SOLO CONTORNOS: todas las piezas se han dejado sin relleno y con trazo negro. "
    if include_hidden:
        desc += "Se incluyen las guías ocultas del original con display=none (no se dibujan). "
    svg = _svg_root(w, h, title, desc)
    svg.set("data-cwprj-margen-mm", "1")
    svg.set("data-cwprj-variante", "solo-contornos" if only_outline else ("completo-con-ocultos" if include_hidden else "fiel"))

    if single_layer is None:
        for block, kind, obj, _ in layer_entries:
            if kind == "group":
                g: Group = obj  # type: ignore[assignment]
                layer_name = g.name or f"Capa {g.group_id}"
                eid = _slug(layer_name, f"capa-{g.group_id}")
                attrs = {
                    "id": "capa-" + eid,
                    _ink("groupmode"): "layer",
                    _ink("label"): _clean(layer_name),
                    "data-cwprj-tipo": "capa-svg",
                    "data-cwprj-origen": "grupo-superior-canvasworkspace",
                    "data-cwprj-grupo-id": g.group_id,
                    "data-cwprj-nombre-original": _clean(g.name),
                    "data-cwprj-rotacion-original": _fmt(g.rotation, 6),
                    "data-cwprj-capa-original-id": block.layer_id,
                    "data-cwprj-capa-original-nombre": _clean(block.name),
                    "data-cwprj-visible-original": "true" if g.is_effectively_visible() else "false",
                }
                if not include_hidden and not g.is_effectively_visible():
                    continue
                if include_hidden and not g.is_effectively_visible():
                    attrs["display"] = "none"
                if g.locked:
                    attrs[_sod("insensitive")] = "true"
                layer = ET.SubElement(svg, _tag("g"), attrs)
                _add_group_children(layer, g, ox, oy, include_hidden, only_outline, not g.is_effectively_visible(), is_existing_layer=True)
            else:
                p: Piece = obj  # type: ignore[assignment]
                if not p.visible and not include_hidden:
                    continue
                layer_name = p.name or f"Pieza {p.freeform_id}"
                # Una pieza suelta de la capa real también recibe categoría de capa.
                layer_id = f"capa-{_slug(layer_name, 'pieza')}-{_slug(p.freeform_id)}"
                attrs = {
                    "id": layer_id,
                    _ink("groupmode"): "layer",
                    _ink("label"): _clean(layer_name),
                    "data-cwprj-tipo": "capa-svg",
                    "data-cwprj-origen": "pieza-suelta-de-capa",
                    "data-cwprj-freeform-id": p.freeform_id,
                    "data-cwprj-capa-original-id": block.layer_id,
                    "data-cwprj-capa-original-nombre": _clean(block.name),
                }
                if include_hidden and not _piece_visible(p):
                    attrs["display"] = "none"
                layer = ET.SubElement(svg, _tag("g"), attrs)
                _add_path(layer, p, ox, oy, only_outline, not _piece_visible(p))
    else:
        name, obj, block = single_layer
        kind = "group" if isinstance(obj, Group) else "piece"
        if kind == "group":
            g = obj
            attrs = {
                "id": "capa-" + _slug(g.name, "corte"),
                _ink("groupmode"): "layer",
                _ink("label"): _clean(g.name),
                "data-cwprj-tipo": "capa-svg",
                "data-cwprj-grupo-id": g.group_id,
                "data-cwprj-nombre-original": _clean(g.name),
                "data-cwprj-rotacion-original": _fmt(g.rotation, 6),
                "data-cwprj-capa-original-id": block.layer_id,
                "data-cwprj-capa-original-nombre": _clean(block.name),
            }
            if include_hidden and not g.is_effectively_visible():
                attrs["display"] = "none"
            layer = ET.SubElement(svg, _tag("g"), attrs)
            _add_group_children(layer, g, ox, oy, include_hidden, only_outline, not g.is_effectively_visible(), is_existing_layer=True)
        else:
            p = obj
            layer = ET.SubElement(
                svg,
                _tag("g"),
                {
                    "id": "capa-" + _slug(p.name, "pieza"),
                    _ink("groupmode"): "layer",
                    _ink("label"): _clean(p.name or "Forma"),
                },
            )
            _add_path(layer, p, ox, oy, only_outline, not _piece_visible(p))
    body = ET.tostring(svg, encoding="unicode")
    output = '<?xml version="1.0" encoding="UTF-8"?>\n' + body + "\n"
    stats = {"width_mm": w / 100.0, "height_mm": h / 100.0, "piezas": len(frame_pieces)}
    return output, stats


def _file_metadata(blocks: list[LayerBlock], include_hidden: bool) -> dict:
    all_pieces = [p for b in blocks for p in b.all_pieces()]
    def ok(p: Piece) -> bool:
        return include_hidden or _piece_visible(p)
    considered = [p for p in all_pieces if p.paths and ok(p)]
    return {
        "capas_canvasworkspace": len(blocks),
        "capas_svg": sum(len(_layer_items_for_block(b)) for b in blocks),
        "grupos_originales": sum(len(b.all_groups()) for b in blocks),
        "piezas_totales": len(all_pieces),
        "piezas_incluidas": len(considered),
        "piezas_ocultas_omitidas": sum(1 for p in all_pieces if p.paths and not _piece_visible(p)) if not include_hidden else 0,
        "subrutas": sum(len(p.paths) for p in considered),
        "segmentos_curva": sum(1 for p in considered for sp in p.paths for k, _ in sp.ops if k == "C"),
        "segmentos_rectos": sum(1 for p in considered for sp in p.paths for k, _ in sp.ops if k == "L"),
    }


def _find_browser() -> Optional[str]:
    for cand in (
        os.environ.get("CHROME_PATH"),
        shutil.which("chrome"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        shutil.which("msedge"),
        shutil.which("chromium"),
        shutil.which("google-chrome"),
    ):
        if cand and Path(cand).is_file():
            return cand
    return None


def render_preview(svg_path: Path, png_path: Path, width_px: int = 1500, background: str = "white") -> bool:
    """Vista previa opcional con Chrome/Edge en modo sin ventana (no es parte del SVG)."""
    browser = _find_browser()
    if not browser:
        return False
    try:
        import re
        import tempfile
        text = svg_path.read_text(encoding="utf-8")
        m = re.search(r'viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"', text)
        if not m:
            return False
        wu, hu = float(m.group(3)), float(m.group(4))
        height_px = max(1, round(width_px * hu / wu))
        html_path = svg_path.with_suffix(".preview.html")
        html = (
            '<!doctype html><meta charset="utf-8">'
            f'<style>html,body{{margin:0;width:100%;height:100%;overflow:hidden;background:{background}}}'
            'img{display:block;width:100vw;height:auto}</style>'
            f'<img src="{svg_path.name}" alt="vista previa">'
        )
        html_path.write_text(html, encoding="utf-8")
        profile = tempfile.mkdtemp(prefix="cwprj-preview-")
        cmd = [
            browser, "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--no-first-run", "--no-default-browser-check", "--disable-extensions",
            "--allow-file-access-from-files", "--user-data-dir=" + profile,
            f"--window-size={width_px},{height_px}",
            "--force-device-scale-factor=1",
            f"--screenshot={png_path.resolve()}", html_path.resolve().as_uri(),
        ]
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            p = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=40, creationflags=creationflags)
        finally:
            shutil.rmtree(profile, ignore_errors=True)
        try:
            html_path.unlink()
        except OSError:
            pass
        return p.returncode == 0 and png_path.is_file()
    except Exception:
        return False


# Colores de la vista previa interactiva de la aplicación (no afectan a los SVG).
PREVIEW_PAPER = "#FCFAF4"
PREVIEW_HIDDEN = "#F97316"
PREVIEW_HIDDEN_WIDTH = 150.0
PREVIEW_OUTLINE_WIDTH = 125.0
PREVIEW_OUTLINE_COLOR = "#172033"


def make_live_preview_document(
    source: Path,
    *,
    show_hidden: bool = True,
    outline_mode: bool = False,
    auto_guides: bool = False,
    raw_xml: Optional[bytes] = None,
) -> tuple[str, dict]:
    """SVG temporal para la vista previa de la aplicación.

    La vista previa muestra el arte visible en papel claro. Si show_hidden=True,
    las guías ocultas se dibujan encima como líneas naranjas discontinuas.
    En outline_mode se muestran todos los contornos engrosados para que se
    distingan al tamaño reducido de la ventana. Esto NO modifica los SVG finales.
    """
    raw = raw_xml if raw_xml is not None else decrypt_cwprj(source.read_bytes())
    pieces, blocks, _ = parse_project(raw)
    apply_real_rotations(blocks)
    doc, sizes = make_svg_document(
        blocks,
        title=f"{source.stem} — vista previa",
        include_hidden=show_hidden and not auto_guides,
        only_outline=outline_mode,
        source_name=source.name,
    )
    root = ET.fromstring(doc)
    root.set("width", "1200")
    root.set("height", str(max(1, round(1200 * sizes["height_mm"] / sizes["width_mm"]))))
    root.set("data-cwprj-vista-previa", "1")
    root.set("data-cwprj-previa-ocultos", "1" if show_hidden else "0")
    root.set("data-cwprj-previa-contornos", "1" if outline_mode else "0")
    paper = ET.Element(
        _tag("rect"),
        {"id": "fondo-papel-vista-previa", "x": "0", "y": "0",
         "width": root.get("viewBox", "0 0 1 1").split()[2],
         "height": root.get("viewBox", "0 0 1 1").split()[3], "fill": PREVIEW_PAPER},
    )
    root.insert(0, paper)
    if show_hidden:
        for elem in root.iter():
            if elem.get("display") == "none":
                elem.attrib.pop("display", None)
    for elem in root.iter(_tag("path")):
        hidden = elem.get("data-cwprj-visible-original") == "false"
        if hidden:
            # Las guías ocultas se revelan solo en esta imagen de vista previa.
            for k in ("fill-opacity", "stroke-opacity"):
                elem.attrib.pop(k, None)
            elem.set("display", "inline")
            elem.set("fill", "none")
            elem.set("fill-opacity", "0")
            elem.set("stroke", PREVIEW_HIDDEN)
            elem.set("stroke-width", _fmt(PREVIEW_HIDDEN_WIDTH))
            elem.set("stroke-dasharray", "620 360")
            elem.set("stroke-linecap", "round")
            elem.set("stroke-linejoin", "round")
            elem.set("opacity", "0.94")
        elif outline_mode:
            elem.set("stroke", PREVIEW_OUTLINE_COLOR)
            elem.set("stroke-width", _fmt(PREVIEW_OUTLINE_WIDTH))
    guias_info = None
    if auto_guides:
        guias_info = generar_lineas_division(blocks)
        visibles = [p for b in blocks for g in b.roots for p in _visible_pieces_in_layeritem("group", g, False)]
        visibles += [p for b in blocks for p in b.direct_pieces if p.paths and _piece_visible(p)]
        bb = _bounds_for_pieces(visibles)
        if bb is not None:
            ox, oy = bb[0] - _MARGIN_SC, bb[1] - _MARGIN_SC
            grupo = ET.SubElement(root, _tag("g"), {
                "id": "divisiones-automaticas-vista", "fill": "none", "stroke": PREVIEW_HIDDEN,
                "stroke-width": "115", "stroke-dasharray": "620 360", "stroke-linecap": "round",
                "stroke-linejoin": "round", "opacity": "0.94", "data-cwprj-tipo": "guias-automaticas",
            })
            for i, (x1, y1, x2, y2) in enumerate(guias_info["lineas"], 1):
                ET.SubElement(grupo, _tag("path"), {"id": f"division-automatica-{i}", "d":
                    f"M{_fmt(x1 - ox)} {_fmt(y1 - oy)} L{_fmt(x2 - ox)} {_fmt(y2 - oy)}"})
    sizes = dict(sizes)
    sizes["ocultos_en_vista"] = sum(1 for p in pieces if p.paths and not _piece_visible(p)) if show_hidden and not auto_guides else 0
    sizes["guias_automaticas"] = guias_info["numero_lineas"] if guias_info else 0
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode"), sizes


def build_live_preview_png(
    source: Path,
    png_path: Path,
    *,
    width_px: int = 1100,
    show_hidden: bool = True,
    outline_mode: bool = False,
    auto_guides: bool = False,
    raw_xml: Optional[bytes] = None,
) -> tuple[bool, dict]:
    """Genera la PNG que muestra la aplicación; devuelve (correcto, metadatos)."""
    svg, info = make_live_preview_document(
        source, show_hidden=show_hidden, outline_mode=outline_mode, auto_guides=auto_guides, raw_xml=raw_xml
    )
    png_path = Path(png_path)
    png_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="cwprj-vista-") as td:
        svg_path = Path(td) / "vista_previa.svg"
        svg_path.write_text(svg, encoding="utf-8", newline="\n")
        ok = render_preview(svg_path, png_path, width_px)
    return ok, info


def _report(stats: dict, blocks: list[LayerBlock]) -> None:
    print(f"  Capas SVG: {stats['capas_svg']} | grupos originales: {stats['grupos_originales']}")
    print(f"  Piezas incluidas: {stats['piezas_incluidas']} de {stats['piezas_totales']}")
    print(f"  Subrutas: {stats['subrutas']} | curvas Bézier: {stats['segmentos_curva']} | rectas: {stats['segmentos_rectos']}")
    if stats["piezas_ocultas_omitidas"]:
        print(f"  Guías/piezas ocultas omitidas en esta versión: {stats['piezas_ocultas_omitidas']}")


def convert_file(
    source: Path,
    out_dir: Path,
    *,
    split: bool = False,
    include_hidden: bool = False,
    only_outline: bool = False,
    preview: bool = True,
    output_faithful: bool = True,
    output_outline: bool = True,
    output_complete: bool = True,
    split_faithful: bool = True,
    split_outline: bool = True,
    auto_guides: bool = False,
) -> list[Path]:
    """Convierte un proyecto y devuelve todos los archivos creados.

    Los parámetros output_* y split_* permiten a la interfaz elegir exactamente
    qué variantes generar. Los valores predeterminados conservan el comportamiento
    de la versión de línea de comandos.
    """
    data = source.read_bytes()
    xml = decrypt_cwprj(data)
    pieces, blocks, _ = parse_project(xml)
    apply_real_rotations(blocks)
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = source.stem.strip() or "proyecto"
    base_slug = _slug(stem, "proyecto")
    produced: list[Path] = []
    print(f"Convirtiendo: {source.name}")
    print(f"  Formato FCMX descifrado; {len(pieces)} piezas; {len(blocks)} capa(s) real(es) de CanvasWorkspace.")
    if auto_guides:
        docg, infog = make_guides_svg(blocks, title=f"{stem} — líneas de división automáticas")
        guide_path = out_dir / f"{stem}_lineas_division.svg"
        guide_path.write_text(docg, encoding="utf-8", newline="\n")
        produced.append(guide_path)
        print(f"  Líneas de división automáticas: {guide_path.name} ({infog['numero_lineas']} líneas; "
              f"{infog['islas']} islas en {infog['grupos_mayores']} zonas).")
        if preview:
            gui_png = out_dir / f"{base_slug}_lineas_division_vista_previa.png"
            if render_preview(guide_path, gui_png):
                produced.append(gui_png)
                print(f"  Vista previa de divisiones: {gui_png}")
    main: Optional[Path] = None
    outline: Optional[Path] = None
    split_dir = out_dir / "por_corte"
    plotter_dir = out_dir / "plotter_por_corte"

    if only_outline:
        # Compatibilidad con la opción histórica --solo-contornos.
        title = f"{stem} — solo contornos para plotter"
        doc, sizes = make_svg_document(blocks, title=title, include_hidden=include_hidden,
                                       only_outline=True, source_name=source.name)
        stats = _file_metadata(blocks, include_hidden)
        stats.update(sizes)
        suffix = "_completo_con_ocultos" if include_hidden else ""
        outline = out_dir / f"{stem}_solo_contornos{suffix}.svg"
        outline.write_text(doc, encoding="utf-8", newline="\n")
        produced.append(outline)
        print(f"  SVG solo contornos: {outline} ({outline.stat().st_size:,} bytes; {sizes['width_mm']:.2f} × {sizes['height_mm']:.2f} mm)")
        _report(stats, blocks)
        if preview:
            png = out_dir / f"{base_slug}_solo_contornos{suffix}_vista_previa.png"
            if render_preview(outline, png):
                produced.append(png)
                print(f"  Vista previa: {png}")
        split_faithful = False
        split_outline = bool(split)
    else:
        if output_faithful:
            doc, sizes = make_svg_document(blocks, title=f"{stem} — SVG por capas",
                                           include_hidden=include_hidden, only_outline=False,
                                           source_name=source.name)
            stats = _file_metadata(blocks, include_hidden)
            stats.update(sizes)
            suffix = "_completo_con_ocultos" if include_hidden else ""
            main = out_dir / f"{stem}{suffix}.svg"
            main.write_text(doc, encoding="utf-8", newline="\n")
            produced.append(main)
            print(f"  SVG principal: {main} ({main.stat().st_size:,} bytes; {sizes['width_mm']:.2f} × {sizes['height_mm']:.2f} mm)")
            _report(stats, blocks)
        if output_outline:
            doc2, sizes2 = make_svg_document(blocks, title=f"{stem} — solo contornos para plotter",
                                              include_hidden=include_hidden, only_outline=True,
                                              source_name=source.name)
            suffix2 = "_completo_con_ocultos" if include_hidden else ""
            outline = out_dir / f"{stem}_solo_contornos{suffix2}.svg"
            outline.write_text(doc2, encoding="utf-8", newline="\n")
            produced.append(outline)
            print(f"  Variante solo contornos: {outline.name} ({sizes2['width_mm']:.2f} × {sizes2['height_mm']:.2f} mm)")
        if output_complete and not include_hidden:
            # Variante documental: conserva también las guías originales, pero apagadas.
            doc3, sizes3 = make_svg_document(blocks, title=f"{stem} — completo con guías ocultas",
                                              include_hidden=True, only_outline=False, source_name=source.name)
            complete = out_dir / f"{stem}_completo_con_ocultos.svg"
            complete.write_text(doc3, encoding="utf-8", newline="\n")
            produced.append(complete)
            print(f"  Variante documental (guías ocultas con display=none): {complete.name}")
        if preview:
            if main is not None:
                png = out_dir / f"{base_slug}_vista_previa.png"
                if render_preview(main, png):
                    produced.append(png)
                    print(f"  Vista previa: {png}")
            if outline is not None:
                png2 = out_dir / f"{base_slug}_solo_contornos_vista_previa.png"
                if render_preview(outline, png2):
                    produced.append(png2)
                    print(f"  Vista previa de contornos: {png2}")
            if main is None and outline is None:
                # El usuario puede querer solo archivos por corte y aun así recibir PNG.
                docp, _ = make_svg_document(blocks, title=f"{stem} — vista previa",
                                            include_hidden=include_hidden, only_outline=False,
                                            source_name=source.name)
                with tempfile.TemporaryDirectory(prefix="cwprj-preview-src-") as td:
                    temporary = Path(td) / "vista.svg"
                    temporary.write_text(docp, encoding="utf-8", newline="\n")
                    png3 = out_dir / f"{base_slug}_vista_previa.png"
                    if render_preview(temporary, png3):
                        produced.append(png3)
                        print(f"  Vista previa: {png3}")

    if split and (split_faithful or split_outline):
        used_names: set[str] = set()
        for block in blocks:
            for kind, obj, _ in _layer_items_for_block(block):
                name = obj.name if hasattr(obj, "name") else ""
                if kind == "group" and not include_hidden and not obj.is_effectively_visible():
                    continue
                label = name or f"grupo-{getattr(obj, 'group_id', getattr(obj, 'freeform_id', 'pieza'))}"
                base_name = _slug(label, "grupo").replace("-", "_")
                candidate = base_name
                n = 2
                while candidate in used_names:
                    candidate = f"{base_name}_{n}"
                    n += 1
                used_names.add(candidate)
                out_name = f"{stem}_{candidate}.svg"
                wanted_variants: list[tuple[Path, bool]] = []
                if split_faithful:
                    wanted_variants.append((split_dir, False))
                if split_outline:
                    wanted_variants.append(((split_dir if only_outline else plotter_dir), True))
                for variant_dir, want_outline in wanted_variants:
                    try:
                        doc4, sizes4 = make_svg_document(
                            blocks, title=f"{stem} — {label}" + (" — solo contornos" if want_outline else ""),
                            include_hidden=include_hidden, only_outline=want_outline,
                            single_layer=(label, obj, block), source_name=source.name)
                    except ValueError:
                        continue
                    variant_dir.mkdir(exist_ok=True)
                    p4 = variant_dir / out_name
                    p4.write_text(doc4, encoding="utf-8", newline="\n")
                    produced.append(p4)
                    tag = "contornos para plotter" if want_outline else "fiel, con rellenos"
                    print(f"  Capa independiente ({tag}): {variant_dir.name}/{p4.name} ({sizes4['width_mm']:.2f} × {sizes4['height_mm']:.2f} mm)")
    return produced


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(
        description="Convierte proyectos .cwprj de Brother CanvasWorkspace a SVG por capas, sin subir nada a Internet."
    )
    ap.add_argument("entrada", nargs="+", help="Archivo .cwprj o carpeta que los contiene")
    ap.add_argument("-o", "--salida", default="SVG_convertido", help="Carpeta donde dejar los SVG")
    ap.add_argument("--por-corte", action="store_true", help="Crear además un SVG independiente por cada grupo principal")
    ap.add_argument("--ocultos", action="store_true", help="Incluir guías ocultas en el SVG principal (con display=none)")
    ap.add_argument("--solo-contornos", action="store_true", help="SVG principal con todas las piezas sin relleno y perfiladas")
    ap.add_argument("--sin-png", action="store_true", help="No crear vista previa PNG")
    ap.add_argument("--divisiones", action="store_true", help="Crear líneas automáticas para dividir los grupos visibles")
    ap.add_argument("--sin-preview", action="store_true", help=argparse.SUPPRESS)
    args = ap.parse_args(argv)
    preview = not (args.sin_png or args.sin_preview)
    sources: list[Path] = []
    for text in args.entrada:
        p = Path(text).expanduser()
        if p.is_dir():
            sources += sorted(q for q in p.iterdir() if q.suffix.lower() == ".cwprj")
        elif p.is_file():
            if p.suffix.lower() != ".cwprj":
                print(f"AVISO: {p} no tiene extensión .cwprj; se intentará de todos modos.", file=sys.stderr)
            sources.append(p)
        else:
            print(f"ERROR: no existe {p}", file=sys.stderr)
    if not sources:
        print("No se encontraron archivos .cwprj.", file=sys.stderr)
        return 2
    outdir = Path(args.salida).expanduser()
    had_error = False
    for source in sources:
        try:
            convert_file(source, outdir, split=args.por_corte, include_hidden=args.ocultos,
                         only_outline=args.solo_contornos, preview=preview, auto_guides=args.divisiones)
        except Exception as exc:
            had_error = True
            print(f"ERROR al convertir {source.name}: {exc}", file=sys.stderr)
    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
