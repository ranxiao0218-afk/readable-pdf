const assert = require('node:assert/strict');
const { openTemplate, render } = require('./export.cjs');

async function test() {
  const { browser, page } = await openTemplate();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const sample = await page.locator('#source').inputValue();
    assert.equal(sample.trim(), require('fs').readFileSync(
      require('path').join(__dirname, '../examples/reading.txt'), 'utf8').trim());
    const unit = 'Q 请说明理由\n普通段落也能有问号吗？\n追问 再举一例\n一个例子。\n';
    const info = await render(page, '# 长文测试\n' + unit.repeat(110));
    assert.deepEqual(info.errors, []);
    assert.ok(info.count > 10);
    assert.equal(await page.locator('h3.num').count(), 110);
    assert.equal(await page.locator('h4.num').count(), 110);
    assert.equal((await page.locator('h3.num span:first-child').nth(99).textContent()).trim(), 'Q100');
    assert.equal(await page.locator('.index a').count(), 110);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.index a')].every(link =>
      Number(document.querySelector(link.hash).closest('article').querySelector('footer').textContent)
        === Number(link.lastElementChild.textContent))));
    assert.equal(await page.locator('section > :is(h3,h4):last-child').count(), 0);
    await render(page, unit, false);
    assert.equal(await page.locator('.num').count(), 0);
    const passage = '一段很长的测试正文和 English 单词。'.repeat(220);
    const long = await render(page, '# 长段落\n' + passage + '\n|名称|说明|\n' + '| 样本 | 内容 |\n'.repeat(90));
    assert.deepEqual(long.errors, []);
    assert.equal((await page.locator('section p').allTextContents()).join(''), passage);
    assert.equal(await page.locator('tbody tr').count(), 90);
    assert.ok(await page.locator('thead').count() > 1);
    await render(page, '# 文本测试\n**重点**\n<img src=x>\n---\n## 另一页\n正文');
    assert.equal(await page.locator('article').count(), 2);
    assert.equal(await page.locator('main img').count(), 0);
    assert.equal(await page.locator('strong').textContent(), '重点');
    assert.deepEqual(errors, []);
    console.log('通过    样张、题号、目录跳转、分页、跨页表格、纯文本和强调');
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
