"""Fix L1472: 保存完了 unterminated string"""
path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# 保存完亁E" → 保存完了'
# 保存完 = U+4FDD U+5B58 U+5B8C
# 亁 = U+4E81, correct char = 了 = U+4E86
# The string ends with: 亁E" where " should be '
old = '\u4fdd\u5b58\u5b8c\u4e81E"'
new = '\u4fdd\u5b58\u5b8c\u4e86' + "'"

if old in content:
    content = content.replace(old, new, 1)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    print('fixed: 保存完了')
else:
    print('NOT FOUND: check pattern')
    lines = content.split('\n')
    print(repr(lines[1471][:80]))
