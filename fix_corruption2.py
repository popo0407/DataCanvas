"""Fix remaining UTF-8 corruption in CreatePage.tsx - Phase 2"""

path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

original_len = len(content)
replacements = []

# ============================================================
# CRITICAL SYNTAX FIX: 保存</button> was corrupted
# Line 1077: >\u4fdd\u5b41E/button>  →  >\u4fdd\u5b58</button>
# 保存 = U+4FDD U+5B58, but 存< got corrupted to 孁E (U+5B41 + 'E')
# ============================================================
old1 = '\u4fdd\u5b41E/button>'   # 保孁E/button>
new1 = '\u4fdd\u5b58</button>'   # 保存</button>
count1 = content.count(old1)
if count1 > 0:
    content = content.replace(old1, new1)
    replacements.append(f'保存</button> tag fixed ({count1} occurrences)')
else:
    replacements.append('[WARN] 保孁E/button> pattern not found')

# ============================================================
# Scan for any other broken closing tags: <CharE/ pattern
# e.g., chars followed by 'E/' missing the '<'  
# These are patterns where 存< or similar 2-byte+< got mangled
# ============================================================
import re

# Find patterns like \u????E followed by / that should be </something>
# i.e., where a closing tag's '<' was lost
matches = list(re.finditer(r'[\u4e00-\u9fff\ufffd]E/[a-zA-Z]', content))
if matches:
    print(f'Found {len(matches)} potential broken closing tag patterns:')
    for m in matches[:20]:
        start = max(0, m.start() - 30)
        end = min(len(content), m.end() + 30)
        print(f'  pos {m.start()}: ...{ascii(content[start:end])}...')
else:
    print('No more broken closing tag patterns found.')

# Summary
print(f'Original length: {original_len}, New length: {len(content)}')
print('Changes applied:')
for r in replacements:
    print(f'  {r}')

remaining_ufffd = content.count('\ufffd')
print(f'Remaining \\ufffd chars: {remaining_ufffd}')

# Write fixed file
with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)
print('File written successfully.')
