"""Fix UTF-8 corruption in CreatePage.tsx"""
import re

path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

original_len = len(content)
replacements = []

# ============================================================
# SYNTAX-BREAKING fixes (critical)
# ============================================================

# Fix 1: copyTitle template literal
# `${entry.graph.title}\ufffdE\ufffd\u30b3\u30d4\ufffdE\ufffdE\ufffd`
# → `${entry.graph.title}（コピー）`
old1 = '\ufffdE\ufffd\u30b3\u30d4\ufffdE\ufffdE\ufffd'
new1 = '\uff08\u30b3\u30d4\u30fc\uff09'  # （コピー）
if old1 in content:
    content = content.replace(old1, new1)
    replacements.append(f'copyTitle fixed: （コピー）')
else:
    replacements.append(f'[WARN] copyTitle pattern not found')

# Fix 2: alert tab label + icon
# label: 'アラート設宁E,   icon: '⚠\ufffdE\ufffdE },
# → label: 'アラート設定',   icon: '⚠️' },
old2 = '\u30a2\u30e9\u30fc\u30c8\u8a2d\u5b81E,   icon: \'\u26a0\ufffdE\ufffdE },'
new2 = '\u30a2\u30e9\u30fc\u30c8\u8a2d\u5b9a\',   icon: \'\u26a0\ufe0f\' },'  # アラート設定', ⚠️
if old2 in content:
    content = content.replace(old2, new2)
    replacements.append('alert tab label+icon fixed')
else:
    replacements.append('[WARN] alert tab pattern not found')

# Fix 3: グラフコピ\ufffdE' → グラフコピー'  (line 339, copy tab label)
old3 = '\u30b0\u30e9\u30d5\u30b3\u30d4\ufffdE\''
new3 = '\u30b0\u30e9\u30d5\u30b3\u30d4\u30fc\''  # グラフコピー'
if old3 in content:
    content = content.replace(old3, new3)
    replacements.append('copy tab label fixed: グラフコピー')
else:
    replacements.append('[WARN] copy tab グラフコピ\ufffdE not found')

# ============================================================
# Non-fatal visual fixes: \ufffdE patterns (broken ー / ）/ ）etc)
# ============================================================

# Fix 4: ⚠\ufffdE\ufffdE for the quick-action button (line 1708)
# label: '⚠\ufffdE\ufffdEアラート設定を変更する'
old4 = '\u26a0\ufffdE\ufffdE\u30a2\u30e9\u30fc\u30c8\u8a2d\u5b9a\u3092\u5909\u66f4\u3059\u308b'
new4 = '\u26a0\ufe0f\u30a2\u30e9\u30fc\u30c8\u8a2d\u5b9a\u3092\u5909\u66f4\u3059\u308b'  # ⚠️アラート設定を変更する
if old4 in content:
    content = content.replace(old4, new4)
    replacements.append('quick-action ⚠️ label fixed')
else:
    # Try variant without full string
    old4b = '\u26a0\ufffdE\ufffdE'
    if old4b in content:
        content = content.replace(old4b, '\u26a0\ufe0f')
        replacements.append('⚠\\ufffdE\\ufffdE → ⚠️ fixed (all occurrences)')
    else:
        replacements.append('[WARN] ⚠ corruption pattern not found')

# Fix 5: コピ\ufffdE patterns (various)
# コピー: U+30B3 U+30D4 U+30FC
old5 = '\u30b3\u30d4\ufffdE'
new5 = '\u30b3\u30d4\u30fc'  # コピー
count5 = content.count(old5)
if count5 > 0:
    content = content.replace(old5, new5)
    replacements.append(f'コピ\\ufffdE → コピー fixed ({count5} occurrences)')

# Fix 6: 設宁E → 設定  (where 設 is followed by 宁E instead of 定)
# 設: U+8A2D, 宁: U+5B81, 定: U+5B9A
old6 = '\u8a2d\u5b81E'
new6 = '\u8a2d\u5b9a'  # 設定
count6 = content.count(old6)
if count6 > 0:
    content = content.replace(old6, new6)
    replacements.append(f'設宁E → 設定 fixed ({count6} occurrences)')

# Fix 7: ダッシュボード fragments
# ダッシュ: U+30C0 U+30C3 U+30B7 U+30E5
# ダチE\ufffd\ufffdュボ\ufffdEド  (チE\ufffd\ufffd=ッシ, ボ\ufffdE=ボー?)
# Actually: ダ+ッ+シ+ュ+ボ+ー+ド = ダッシュボード
# The corruption: ッ→チE, シュ→\ufffd\ufffdュ?  Let me check
# '\u30c0\u30c1E\ufffd\ufffd\u30e5\u30dc\ufffdE\u30c9' -> ダッシュボード
old7 = '\u30c0\u30c1E\ufffd\ufffd\u30e5\u30dc\ufffdE\u30c9'
new7 = '\u30c0\u30c3\u30b7\u30e5\u30dc\u30fc\u30c9'  # ダッシュボード
count7 = content.count(old7)
if count7 > 0:
    content = content.replace(old7, new7)
    replacements.append(f'ダッシュボード fixed ({count7} occurrences)')
else:
    replacements.append('[skip] ダッシュボード pattern not found (check manually)')

# Summary
print(f'Original length: {original_len}, New length: {len(content)}')
print(f'Changes applied:')
for r in replacements:
    print(f'  {r}')

# Count remaining \ufffd
remaining = content.count('\ufffd')
print(f'Remaining \\ufffd chars: {remaining}')

# Write fixed file
with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)
print('File written successfully.')
