"""Writes the letters on the HP-35 as paths, so that the site needs no font file.

Usage: uv run --no-project --with fonttools models/hp-35/extract-glyphs.py
It reads the two fonts of the desktop app of Calcseum, in the folder beside this repository or in the one that CALCSEUM
names, and writes *.glyphs.ts with their licences beside itself.
Run it again after a change of the labels: a letter that is missing there is an error in the browser tests.
"""
import os
import shutil
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

TARGET = Path(__file__).resolve().parent
CALCSEUM = Path(os.environ.get("CALCSEUM") or TARGET.parents[2] / "Calcseum")
FONTS = CALCSEUM / "src" / "Calcseum.Hp35.Plugin" / "Assets" / "Fonts"

LABELS = "CALCSEUM 35 OFF ON log ln CLR arc sin cos tan 1/ R STO RCL ENTER CH S E EX CL 0123456789"
FORMULAS = "xyeπ"


def extract(name, font_file, licence_file, characters):
    font = TTFont(FONTS / font_file)  # A variable font gives its default: the normal weight.
    names = font.getBestCmap()
    glyphs = font.getGlyphSet()
    lines = []
    for character in sorted(set(characters)):
        glyph = glyphs[names[ord(character)]]
        pen = SVGPathPen(glyphs)
        glyph.draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 0)))  # In SVG, y goes down.
        lines.append(f"    '{character}': {{ width: {glyph.width}, path: '{pen.getCommands()}' }},")

    text = "\n".join([
        f"/** Letters of the font {name}, written by extract-glyphs.py. Do not edit. */",
        f"export const {name.lower()} = {{",
        f"  unitsPerEm: {font['head'].unitsPerEm},",
        "  glyphs: {",
        *lines,
        "  },",
        "};",
        "",
    ])
    (TARGET / f"{name.lower()}.glyphs.ts").write_text(text, encoding="utf-8", newline="\n")
    shutil.copyfile(FONTS / licence_file, TARGET / f"{name.lower()}.glyphs.licence.txt")


extract("Arimo", "Arimo-Variable.ttf", "Arimo-OFL.txt", LABELS)
extract("Tinos", "Tinos-Italic.ttf", "Tinos-OFL.txt", FORMULAS)
