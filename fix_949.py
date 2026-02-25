"""Fix placeholder and related corruption"""
path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

fixes = []

# Line 949: placeholder="グラフタイトルを入力"
old = '\u30b0\u30e9\u30d5\u30bf\u30a4\u30c8\u30eb\u3092\ufffdE\u5281E'
new = '\u30b0\u30e9\u30d5\u30bf\u30a4\u30c8\u30eb\u3092\u5165\u529b"'
if old in content:
    content = content.replace(old, new, 1)
    fixes.append('line 949 placeholder fixed')
else:
    fixes.append('[WARN] line 949 placeholder not found')

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)

for f in fixes:
    print(f)
