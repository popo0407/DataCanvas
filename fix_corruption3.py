"""Fix remaining broken closing JSX tags in CreatePage.tsx - Phase 3"""
import re

path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

original_len = len(content)
replacements = []

# ============================================================
# Fix broken closing tags: CJK_char + E + /tag> → CJK_char + E + </tag>
# Also fix the garbled CJK character where known
# ============================================================

# 1. \u8fc1E/span> → 近</span>  (appears twice: lines 20386 and 61960)
old = '\u8fc1E/span>'
new = '\u8fd1</span>'  # 近
count = content.count(old)
content = content.replace(old, new)
replacements.append(f'近</span> fixed ({count} occurrences)')

# 2. \u65e5\u5201E/div> → 日分</div>  (appears twice: lines 24608 and 64616)
old = '\u65e5\u5201E/div>'
new = '\u65e5\u5206</div>'  # 日分 (日 U+65E5, 分 U+5206)
count = content.count(old)
content = content.replace(old, new)
replacements.append(f'日分</div> fixed ({count} occurrences)')

# 3. \u96c1E\ufffd\ufffd\u65b9\u6cc1E/div> → 集計方法</div>  (appears twice)
old = '\u96c1E\ufffd\ufffd\u65b9\u6cc1E/div>'
new = '\u96c6\u8a08\u65b9\u6cd5</div>'  # 集計方法 (集U+96C6 計U+8A08 方U+65B9 法U+6CD5)
count = content.count(old)
content = content.replace(old, new)
replacements.append(f'集計方法</div> fixed ({count} occurrences)')

# ============================================================
# Verify no more broken closing tag patterns
# ============================================================
matches = list(re.finditer(r'[\u4e00-\u9fff\ufffd]E/[a-zA-Z]', content))
if matches:
    print(f'[WARN] Still {len(matches)} broken closing tag patterns remaining:')
    for m in matches:
        s = max(0, m.start()-30)
        e = min(len(content), m.end()+20)
        print(f'  pos {m.start()}: {ascii(content[s:e])}')
else:
    print('All broken closing tags fixed!')

# Summary
print(f'\nOriginal length: {original_len}, New length: {len(content)}')
print('Changes applied:')
for r in replacements:
    print(f'  {r}')

remaining_ufffd = content.count('\ufffd')
print(f'Remaining \\ufffd chars: {remaining_ufffd}')

# Write fixed file
with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)
print('File written successfully.')
