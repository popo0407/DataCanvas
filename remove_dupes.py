"""Remove duplicate lines from the </div> corruption"""
path = r'c:\Users\user\Downloads\hint\frontend\src\pages\CreatePage.tsx'
with open(path, 'r', encoding='utf-8') as f:
    lines = f.read().split('\n')

# Print lines 558-570 to verify before edit
for i in range(558, 570):
    print(f'L{i+1}: {repr(lines[i][:80])}')

# Lines to remove: indices 561, 562, 563 (0-based)
# L562 = index 561: '                  </div>\ufffd\ufffdE : ...'
# L563 = index 562: '                      </button>'
# L564 = index 563: '                    ))}'
lines_to_check = [
    lines[561],  # should contain </div> + corruption
    lines[562],  # should be </button>
    lines[563],  # should be })}
]
print('\nLines to remove:')
for l in lines_to_check:
    print(repr(l))

if ('\u30b7\u30d5\u30c8' in lines[561] and
    '</button>' in lines[562] and
    '))}' in lines[563]):
    del lines[561]
    del lines[561]  # was 562, now 561 after first del
    del lines[561]  # was 563, now 561 after two dels
    print('Removed 3 lines')
else:
    print('Pattern mismatch - not modifying')
    exit()

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write('\n'.join(lines))
print('Done')
