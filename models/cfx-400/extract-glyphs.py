"""Writes the letters of the CFX-400 as paths, so that the site needs no font file.

Usage: uv run --no-project --with fonttools models/cfx-400/extract-glyphs.py
It reads the two fonts of the desktop plugin of Calcseum, in the folder beside this repository or in the one that
CALCSEUM names, and writes *.glyphs.ts with their licences beside itself. Each letter has its advance, its outline, and
the box around its outline, because the labels are stretched to their measured boxes.
Run it again after a change of the labels: a letter that is missing there is an error in the browser.
"""
import os
import shutil
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

TARGET = Path(__file__).resolve().parent
CALCSEUM = Path(os.environ.get("CALCSEUM") or TARGET.parents[2] / "Calcseum")
FONTS = CALCSEUM / "src" / "Calcseum.CasioCfx400.Plugin" / "Assets" / "Fonts"

# The texts of key-labels.ts, front-labels.ts, and liquid-crystal-display.ts, with the reference letter H.
SANS = (
    "0123456789 Calcseum CFX-400 SCIENTIFIC CALCULATOR C/ADJ MODE/AC LIGHT/F1 F2/INV "
    "+/_ 1/ ! 10 MR DEG RAD GRA DEC BIN OCT HEX log ln Min sin cos tan -1 M− M+ % [ ] EXP XOR AND NEG OR "
    "A B C D E F PM AM SPLIT KEY"
)
SERIF = "x y e π H"


def extract(name, font_file, licence_file, characters):
    font = TTFont(FONTS / font_file)  # A variable font gives its default: the normal weight.
    names = font.getBestCmap()
    glyphs = font.getGlyphSet()
    lines = []
    for character in sorted(set(characters)):
        glyph = glyphs[names[ord(character)]]
        pen = SVGPathPen(glyphs)
        glyph.draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 0)))  # In SVG, y goes down.
        bounds = BoundsPen(glyphs)
        glyph.draw(bounds)
        box = ""
        if bounds.bounds:
            left, bottom, right, top = bounds.bounds
            box = f" box: [{fmt(left)}, {fmt(-top)}, {fmt(right)}, {fmt(-bottom)}],"
        quoted = character.replace("\\", "\\\\").replace("'", "\\'")
        lines.append(f"    '{quoted}': {{ width: {glyph.width},{box} path: '{pen.getCommands()}' }},")

    variable = name[0].lower() + name[1:].replace(" ", "")
    text = "\n".join([
        f"/** Letters of the font {name}, written by extract-glyphs.py. Do not edit. */",
        f"export const {variable} = {{",
        f"  unitsPerEm: {font['head'].unitsPerEm},",
        f"  ascender: {font['hhea'].ascent},",
        f"  descender: {font['hhea'].descent},",
        "  glyphs: {",
        *lines,
        "  },",
        "};",
        "",
    ])
    file = name.lower().replace(" ", "-")
    (TARGET / f"{file}.glyphs.ts").write_text(text, encoding="utf-8", newline="\n")
    shutil.copyfile(FONTS / licence_file, TARGET / f"{file}.glyphs.licence.txt")


def fmt(number):
    """Whole numbers without a point, the others as short as possible."""
    return str(int(number)) if float(number).is_integer() else f"{number:.6g}"


extract("Arimo", "Arimo-Variable.ttf", "Arimo-OFL.txt", SANS)
extract("Tinos Italic", "Tinos-Italic.ttf", "Tinos-OFL.txt", SERIF)
