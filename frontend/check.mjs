import { chromium } from '@playwright/test';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

await page.goto('http://localhost:3000/');
await page.waitForTimeout(1000);
await page.selectOption('select', { index: 0 });
await page.fill('#password', 'pass');
await page.click('button[type=submit]');
await page.waitForTimeout(1500);
await page.locator('[aria-label="ダッシュボードを見る"]').click();
await page.waitForTimeout(1500);
await page.locator('.card--clickable').first().click();
await page.waitForTimeout(2500); // ResizeObserver 反映待ち

// レイアウト計測
const metrics = await page.evaluate(() => {
  const main = document.querySelector('.main');
  const children = main ? [...main.children] : [];
  const infoBarH = children[0]?.getBoundingClientRect().height ?? 0;
  const canvasDivH = children[1]?.getBoundingClientRect().height ?? 0;

  // 内部スクロール確認
  const innerScroll = [...document.querySelectorAll('*')].filter(el => {
    const s = getComputedStyle(el);
    return (s.overflow === 'auto' || s.overflowY === 'auto') && el.scrollHeight > el.clientHeight + 2;
  }).map(el => ({ tag: el.tagName, class: el.className.slice(0,40), diff: el.scrollHeight - el.clientHeight }));

  return {
    viewport: window.innerHeight,
    bodyScrollNeeded: document.body.scrollHeight > window.innerHeight,
    infoBarH,
    canvasDivH,
    rglH: document.querySelector('.react-grid-layout')?.getBoundingClientRect().height,
    innerScrollElements: innerScroll.slice(0, 3),
  };
});

console.log('=== 修正後のレイアウト計測 ===');
console.log(JSON.stringify(metrics, null, 2));
console.log('\n✅ bodyスクロール不要:', !metrics.bodyScrollNeeded);
console.log('✅ 内部スクロール要素数:', metrics.innerScrollElements.length, metrics.innerScrollElements.length === 0 ? '(なし=OK)' : '(あり=要調整)');

await page.screenshot({ path: 'ss_after_fix.png' });

// 全画面ボタン確認
const fsBtn = await page.locator('button:has-text("全画面")').count();
console.log('\n🖥️ 全画面ボタン表示:', fsBtn > 0 ? '✅ あり' : '❌ なし');

// 全画面モーダルを開いて確認
if (fsBtn > 0) {
  await page.locator('button:has-text("全画面")').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'ss_fullscreen_modal.png' });
  const modalVisible = await page.locator('[aria-label="全画面表示設定"]').count();
  console.log('🖥️ 全画面モーダル表示:', modalVisible > 0 ? '✅ OK' : '❌ NG');
  const checkboxVisible = await page.locator('input[type=checkbox]').count();
  console.log('⚙️ 全画面チェックボックス:', checkboxVisible > 0 ? '✅ あり' : '❌ なし');

  // 全画面ONにする
  await page.locator('input[type=checkbox]').check();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'ss_fullscreen_checked.png' });
  const intervalInput = await page.locator('input[type=number]').count();
  console.log('⏱️ 間隔設定input:', intervalInput > 0 ? `✅ あり (ページ複数時のみ)` : '⏭️ なし（1ページのみのため正常）');

  await page.locator('button:has-text("設定完了"), button:has-text("全画面を開始")').first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'ss_fullscreen_active.png' });
  console.log('\n📸 スクリーンショット保存完了');
}

await browser.close();
