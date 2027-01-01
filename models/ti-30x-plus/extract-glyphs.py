"""Writes the letters of the TI-30X Plus as paths, so that the site needs no font file.

Usage: uv run --no-project --with fonttools models/ti-30x-plus/extract-glyphs.py
It reads the five fonts of the desktop plugin of Calcseum, in the folder beside this repository or in the one that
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
FONTS = CALCSEUM / "src" / "Calcseum.Ti30xPlus.Plugin" / "Assets" / "Fonts"

# The texts of label-part.ts, key-labels.ts, and front-labels.ts, with the reference letter H.
LIGHT = "Plus 0 2 3 4 5 6 7 8 9"
REGULAR = "MathPrint 2nd ! ( )"
SEMIBOLD = (
    "H Calcseum mode delete ln log math data e 10 EE nCr nPr table clear sin cos tan ( ) sto on enter quit insert "
    "stat-reg/distr random expr-eval complex % constants op set op convert base n clear var A B C D E F recall off f d "
    "reset , answer"
)
BOLD = "TI-30X"
ITALIC = "π e i x 2 yzt abcd"


def extract(name, font_file, licence_file, characters):
    font = TTFont(FONTS / font_file)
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


extract("Source Sans 3 Light", "SourceSans3-Light.ttf", "SourceSans3-OFL.txt", LIGHT)
extract("Source Sans 3 Regular", "SourceSans3-Regular.ttf", "SourceSans3-OFL.txt", REGULAR)
extract("Source Sans 3 Semibold", "SourceSans3-Semibold.ttf", "SourceSans3-OFL.txt", SEMIBOLD)
extract("Source Sans 3 Bold", "SourceSans3-Bold.ttf", "SourceSans3-OFL.txt", BOLD)
extract("Source Serif 4 Semibold Italic", "SourceSerif4-SemiboldIt.ttf", "SourceSerif4-OFL.txt", ITALIC)
