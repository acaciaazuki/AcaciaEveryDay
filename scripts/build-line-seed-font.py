#!/usr/bin/env python3
"""
把官方 LINE Seed TW 字體轉成網站用的自託管 WOFF2 分片（字體名稱改為「Acacia Sans TW」）。

來源：LINE Seed 官方網站 https://seed.line.me/ 的「LINE_Seed_TW.zip」（Version 1.400，© LY Corporation）。
授權：SIL Open Font License 1.1，保留字型名稱（Reserved Font Name）為「LINE Seed TW」。
依 OFL 第 3 條，子集化／加入功能後的修改版不可再使用保留名稱，所以這裡把字體內部名稱改為「Acacia Sans TW」，
CSS 也用這個名稱；授權全文隨字體檔一起放在 src/assets/fonts/acacia-sans-tw/OFL.txt。

做了哪些處理：
1. 只取 Regular（400）與 Bold（700）兩個字重（官方只有 Thin／Regular／Bold／ExtraBold，沒有 500、600）。
2. 原字體的數字是比例寬度、沒有 tnum 功能：加入 0–9 的等寬版字形與 OpenType「tnum」功能，
   CSS 的 font-variant-numeric: tabular-nums 才能真的生效（預設仍是原本的比例數字）。
3. 依 @fontsource/noto-sans-tc（Google Fonts 的繁中切法）的 unicode-range 切成多個小檔：
   瀏覽器只下載頁面上實際用到的字所在的分片。
4. 移除 TrueType hinting（網頁上由瀏覽器自行處理）以縮小檔案。

使用方式（需要 Python 套件 fonttools 與 brotli：pip install fonttools brotli）：
  1. 到 https://seed.line.me/ 下載 LINE_Seed_TW.zip 並解壓縮
  2. python3 scripts/build-line-seed-font.py "<解壓縮後的 LINE Seed TW_ver02 資料夾>"
產生的檔案：src/assets/fonts/acacia-sans-tw/*.woff2、src/assets/fonts/acacia-sans-tw.css
"""

import json
import shutil
import sys
from copy import deepcopy
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'src/assets/fonts/acacia-sans-tw'
CSS_FILE = ROOT / 'src/assets/fonts/acacia-sans-tw.css'
RANGES_FILE = ROOT / 'node_modules/@fontsource/noto-sans-tc/unicode.json'
FAMILY = 'Acacia Sans TW'
SLUG = 'acacia-sans-tw'
WEIGHTS = {400: ('Rg', 'Regular'), 700: ('Bd', 'Bold')}
DIGITS = '0123456789'


def parse_ranges(text: str) -> list[int]:
    """把 'U+0-ff,U+131' 這類 unicode-range 轉成碼位清單"""
    points: list[int] = []
    for part in text.split(','):
        part = part.strip().removeprefix('U+')
        if not part:
            continue
        if '-' in part:
            a, b = part.split('-')
            points.extend(range(int(a, 16), int(b, 16) + 1))
        else:
            points.append(int(part, 16))
    return points


def rename(font: TTFont, style: str) -> None:
    """依 OFL 改掉保留名稱：家族名稱、完整名稱、PostScript 名稱都換成 Acacia Sans TW"""
    names = {
        1: FAMILY,
        2: style,
        3: f'{FAMILY} {style}; derived from LINE Seed TW 1.400',
        4: f'{FAMILY} {style}',
        6: f'AcaciaSansTW-{style}',
        16: FAMILY,
        17: style,
    }
    # 原檔 Bold 的 head.macStyle 沒標粗體，和 OS/2 不一致：補上
    if style == 'Bold':
        font['head'].macStyle |= 1
    table = font['name']
    for rec in list(table.names):
        if rec.nameID in (1, 2, 3, 4, 6, 16, 17, 18, 21, 22):
            table.removeNames(nameID=rec.nameID)
    for name_id, value in names.items():
        table.setName(value, name_id, 3, 1, 0x409)
        table.setName(value, name_id, 1, 0, 0)
    # 註明是修改版
    table.setName(
        'Modified from LINE Seed TW (Copyright (c) 2025, LY Corporation) for ACACIA Everyday: '
        'subset, tabular figures (tnum) added, hinting removed. Licensed under the SIL Open Font License 1.1.',
        5, 3, 1, 0x409,
    )


def add_tabular_figures(font: TTFont) -> None:
    """加入等寬數字字形（字寬取 0–9 中最寬者、字形置中）與 GSUB 的 tnum 功能"""
    cmap = font.getBestCmap()
    glyf = font['glyf']
    hmtx = font['hmtx']
    order = font.getGlyphOrder()
    vmtx = font['vmtx'] if 'vmtx' in font else None  # 先讀入，之後新增字形時一併補上垂直字寬
    digit_glyphs = [cmap[ord(d)] for d in DIGITS]
    width = max(hmtx[g][0] for g in digit_glyphs)
    mapping: dict[str, str] = {}
    for g in digit_glyphs:
        new = f'{g}.tnum'
        adv, _lsb = hmtx[g]
        shift = (width - adv) // 2
        glyph = deepcopy(glyf[g])
        if glyph.isComposite():
            for comp in glyph.components:
                comp.x += shift
        elif glyph.numberOfContours > 0:
            glyph.coordinates.translate((shift, 0))
        glyf[new] = glyph
        glyph.recalcBounds(glyf)
        hmtx[new] = (width, getattr(glyph, 'xMin', 0))
        if vmtx is not None:
            vmtx[new] = vmtx[g]
        if new not in order:  # glyf 新增字形時可能已自動加進同一份字形順序表
            order.append(new)
        mapping[g] = new
    font.setGlyphOrder(order)
    font['maxp'].numGlyphs = len(order)

    gsub = font['GSUB'].table
    lookup = otTables.Lookup()
    lookup.LookupType = 1
    lookup.LookupFlag = 0
    sub = otTables.SingleSubst()
    sub.mapping = mapping
    lookup.SubTable = [sub]
    lookup.SubTableCount = 1
    gsub.LookupList.Lookup.append(lookup)
    gsub.LookupList.LookupCount = len(gsub.LookupList.Lookup)
    lookup_index = gsub.LookupList.LookupCount - 1

    feature = otTables.Feature()
    feature.FeatureParams = None
    feature.LookupListIndex = [lookup_index]
    feature.LookupCount = 1
    record = otTables.FeatureRecord()
    record.FeatureTag = 'tnum'
    record.Feature = feature
    records = gsub.FeatureList.FeatureRecord
    old_records = list(records)
    # FeatureRecord 必須依標籤排序；排序後把每個語系原本的功能索引換成新位置，再加上 tnum
    records.append(record)
    records.sort(key=lambda r: r.FeatureTag)
    position = {id(r): i for i, r in enumerate(records)}
    remap = {old: position[id(r)] for old, r in enumerate(old_records)}
    new_index = position[id(record)]
    gsub.FeatureList.FeatureCount = len(records)
    for script in gsub.ScriptList.ScriptRecord:
        langsyses = [script.Script.DefaultLangSys] if script.Script.DefaultLangSys else []
        langsyses += [l.LangSys for l in script.Script.LangSysRecord]
        for ls in langsyses:
            ls.FeatureIndex = sorted([remap[i] for i in ls.FeatureIndex] + [new_index])
            ls.FeatureCount = len(ls.FeatureIndex)


def build(src_dir: Path) -> None:
    ranges = json.loads(RANGES_FILE.read_text())
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True)
    shutil.copyfile(src_dir / 'license.txt', OUT_DIR / 'OFL.txt')
    css = [
        '/*',
        ' * Acacia Sans TW：由 LINE Seed TW（Version 1.400，© 2025 LY Corporation）修改而成的自託管網頁字體。',
        ' * 授權：SIL Open Font License 1.1（全文見 ./acacia-sans-tw/OFL.txt）。保留字型名稱「LINE Seed TW」不用於此修改版。',
        ' * 這個檔案由 scripts/build-line-seed-font.py 產生，請勿手動修改。',
        ' */',
    ]
    total = 0
    for weight, (code, style) in WEIGHTS.items():
        base = TTFont(src_dir / f'TTF/LINESeedTW_TTF_{code}.ttf')
        add_tabular_figures(base)
        rename(base, style)
        available = set(base.getBestCmap())
        for key, text in ranges.items():
            points = [p for p in parse_ranges(text) if p in available]
            if not points:
                continue
            name = key.strip('[]')
            font = deepcopy(base)
            options = subset.Options()
            options.flavor = 'woff2'
            options.layout_features = ['*']
            options.hinting = False
            options.name_IDs = ['*']
            options.name_languages = ['*']
            options.notdef_outline = True
            options.drop_tables += ['DSIG']
            sub = subset.Subsetter(options)
            sub.populate(unicodes=points)
            sub.subset(font)
            file = OUT_DIR / f'{SLUG}-{name}-{weight}.woff2'
            font.flavor = 'woff2'
            font.save(file)
            total += file.stat().st_size
            css.append(
                '@font-face {\n'
                f"  font-family: '{FAMILY}';\n"
                '  font-style: normal;\n'
                '  font-display: swap;\n'
                f'  font-weight: {weight};\n'
                f"  src: url('./{SLUG}/{file.name}') format('woff2');\n"
                f'  unicode-range: {text};\n'
                '}'
            )
    CSS_FILE.write_text('\n'.join(css) + '\n')
    count = len(list(OUT_DIR.glob('*.woff2')))
    print(f'產生 {count} 個分片，共 {total / 1024 / 1024:.1f} MB → {OUT_DIR.relative_to(ROOT)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('用法：python3 scripts/build-line-seed-font.py "<LINE Seed TW_ver02 資料夾>"')
    build(Path(sys.argv[1]))
