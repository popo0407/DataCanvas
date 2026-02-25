"""Fix L1472: 保存完了 - string ends without closing quote"""
path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# The line ends with 保存完亁E (no closing quote)
# 亁E (U+4E81 + 'E') should be 了' (U+4E86 + "'")
old = '\u5b8c\u4e81E\n'   # 完亁E\n (end of line without closing quote)
new = '\u5b8c\u4e86' + "'\n"  # 完了'\n
if old in content:
    content = content.replace(old, new, 1)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    print('fixed: 保存完了')
else:
    # Check what's there
    lines = content.split('\n')
    print('NOT FOUND. L1472:', repr(lines[1471][:80]))
