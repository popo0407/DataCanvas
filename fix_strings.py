"""Fix unterminated string literals - phase 4"""
path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

fixes = []

# L1158: どの期間のデータを表示しますか？
# \u30c1E\ufffdE = デー (チE\ufffdE)
# \ufffdE\ufffdE = ？' (end)
old = ('\u306e\u30c1E\ufffdE\u30bf\u3092\u8868\u793a\u3057\u307e\u3059'
       '\u304b\ufffdE\ufffdE);')
new = '\u306e\u30c7\u30fc\u30bf\u3092\u8868\u793a\u3057\u307e\u3059\u304b\uff1f\');'
if old in content:
    content = content.replace(old, new, 1)
    fixes.append('L1158 fixed')
else:
    fixes.append('[WARN] L1158 not found')

# L1172: 対象の工場を選択してください。
# \u3001E = 。' (U+3001=、 corrupted from U+3002=。, E consumed ')
old = '\u3001E);'
new = '\u3002\');'

# But this pattern appears multiple times, need to be selective
# Let's handle each occurrence context

# L1172: ends with ください\u3001E);
old_1172 = '\u3066\u304f\u3060\u3055\u3044\u3001E);'
new_1172 = '\u3066\u304f\u3060\u3055\u3044\u3002\');'
if old_1172 in content:
    content = content.replace(old_1172, new_1172, 1)
    fixes.append('L1172 fixed')
else:
    fixes.append('[WARN] L1172 not found')

# L1194: ...してください\u3001E);
# The string has multiple but the last occurrence before ); in botSay context
# ends with: スキ\u30c1E\ufffdE」してください\u3001E);
old_1194 = '\u3057\u3066\u304f\u3060\u3055\u3044\u3001E);\n    setStep'
new_1194 = '\u3057\u3066\u304f\u3060\u3055\u3044\u3002\');\n    setStep'
if old_1194 in content:
    content = content.replace(old_1194, new_1194, 1)
    fixes.append('L1194 fixed')
else:
    fixes.append('[WARN] L1194 not found')

# L1203: userSay: ...絞り込みなし！E);
# ！E = ！）' consumed (！= U+FF01, ）= U+FF09)
old_1203 = '\u306A\u3057\uff01E);'  # なし！E);
new_1203 = '\u306a\u3057\uff01\uff09\');'  # なし！）');
if old_1203 in content:
    content = content.replace(old_1203, new_1203, 1)
    fixes.append('L1203 fixed')
else:
    fixes.append('[WARN] L1203 not found')

# L1220: グラフのタイトルを入力してください（そのままでも可）。
# ends with: \u3001E);
# context: そのままでも可\ufffdE\ufffd\u3001E);
old_1220 = '\u3067\u3082\u53ef\ufffdE\ufffd\u3001E);'  # でも可\ufffdE\ufffd\u3001E);
new_1220 = '\u3067\u3082\u53ef\uff09\u3002\');'  # でも可）。');
if old_1220 in content:
    content = content.replace(old_1220, new_1220, 1)
    fixes.append('L1220 fixed')
else:
    fixes.append('[WARN] L1220 not found')

# L1305: userSay('ダッシュボードを保存します')
# \u3057\u307e\u3041E); = しまぁ(す)E); → します');
old_1305 = '\u3057\u307e\u3041E);'
new_1305 = '\u3057\u307e\u3059\');'
if old_1305 in content:
    content = content.replace(old_1305, new_1305, 1)
    fixes.append('L1305 fixed')
else:
    fixes.append('[WARN] L1305 not found')

# L1472: ? '保存完了' check context
lines = content.split('\n')
print(f'L1472: {repr(lines[1471][:80])}')
print(f'L1557: {repr(lines[1556][:80])}')

# L1557: same as line 586 - '月'} pattern
old_1557 = "\u6701E}"
new_1557 = "\u6708'}"
count = content.count(old_1557)
if count > 0:
    content = content.replace(old_1557, new_1557)
    fixes.append(f'月E}} fixed ({count} occurrences)')

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)

for f in fixes:
    print(f)
print('Done')
