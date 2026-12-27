"""Optional asset rebuild. Requires fonttools 4.69.1. No runtime build step."""
import base64
import io
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1] / 'pdf-assets'
out = root / 'cjk'
out.mkdir(exist_ok=True)
raw = base64.b64decode((root / 'noto.js').read_text().split("'")[1])
codes = TTFont(io.BytesIO(raw)).getBestCmap()
groups = {}
for cp in sorted(codes):
    # Keep frequent Simplified Chinese and Japanese kana together.
    gb = chr(cp).encode('gb2312', errors='ignore')
    if cp < 0x3400 or 0xff00 <= cp < 0xfff0 or (gb and gb[0] <= 0xd7):
        key = 'common'
    else:
        key = str(cp // 2048) if cp < 0xa000 else 'extra'
    groups.setdefault(key, []).append(cp)

for key, points in groups.items():
    font = TTFont(io.BytesIO(raw), recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = []
    options.drop_tables += ['BASE', 'GPOS', 'GSUB', 'GDEF', 'vhea', 'vmtx']
    part = subset.Subsetter(options=options)
    part.populate(unicodes=points)
    part.subset(font)
    font['glyf'].padding = 4
    font.save(out / (key + '.ttf'))
    assert set(TTFont(out / (key + '.ttf')).getBestCmap()) == set(points)
    print(key,len(points))
(out / 'common.json').write_text(json.dumps(''.join(map(chr, groups['common'])),ensure_ascii=False))
