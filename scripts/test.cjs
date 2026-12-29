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
    const labels = Array.from({ length: 110 }, (_, i) => (i + 1) + '.');
    const numbers = await page.locator('h3.num > span:first-child').allTextContents();
    assert.deepEqual(numbers.map(text => text.trim()), labels);
    assert.equal((await page.locator('h4.num > span:first-child').nth(1).textContent()).trim(), '追问');
    assert.equal(await page.locator('.index a').count(), 110);
    assert.deepEqual(await page.locator('.index a > span').allTextContents(),
      labels.map(label => label + '　请说明理由'));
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
    const md = require('fs').readFileSync(require('path').join(__dirname, '../examples/attention.md'), 'utf8');
    const demo = await render(page, md, true, { headers: 'on', toc: 'on' });
    assert.deepEqual(demo.errors, []);
    assert.deepEqual(demo.notices, []);
    assert.equal(await page.locator('header').count(), demo.count - 1);
    assert.equal(await page.locator('.index a').count(), 2);
    assert.equal(await page.locator('footer').first().textContent(), '1');
    assert.equal(await page.locator('.formula .katex').count(), 9);
    assert.equal(await page.locator('pre').count(), 1);
    assert.deepEqual(await page.locator('.list-item > span:first-child').allTextContents(), ['1.', '2.', '3.']);
    const sizes = [];
    for (const density of ['compact', 'standard', 'comfortable']) {
      const info = await render(page, (unit + '正文'.repeat(94) + '\n').repeat(30), true, {density, headers:'off', toc:'off'});
      sizes.push(info.count);
      assert.equal(await page.locator('header, .index').count(), 0);
      assert.equal(await page.locator('section > :is(h3,h4):last-child').count(), 0);
    }
    assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], sizes.join(','));
    const mixed = [
      '## 标题有 **强调** 与行内代码', '- *斜体* [链接](https://example.org)',
      '- ~~删除~~ [非法链接](javascript:alert(1))', '列名 | 结果', '--- | ---',
      '公式 | $x^2$', '\\[', '\\sum_{i=1}^n x_i', '\\]', '~~~', '$raw$', '~~~'
    ].join('\n');
    await render(page, mixed, true, {toc:'on'});
    assert.equal(await page.locator('.index a span').textContent(), '标题有 强调 与行内代码');
    assert.equal(await page.locator('.list-item a').count(), 1);
    assert.equal(await page.locator('em, del').count(), 2);
    assert.equal(await page.locator('td .katex, .equation .katex').count(), 2);
    assert.equal(await page.locator('pre').textContent(), '$raw$');
    const invalid = await render(page, '$$\\notARealCommand{a}$$');
    assert.equal(invalid.notices.length, 1);
    assert.equal(await page.locator('.math-error').textContent(), '$$\\notARealCommand{a}$$');
    const paragraph = '测试 **粗体和 $a^2$** 与[链接](https://example.org) 结束。';
    const result = await render(page, paragraph.repeat(125));
    assert.deepEqual(result.errors, []);
    assert.equal(await page.locator('strong .formula .katex').count(), 125);
    assert.equal((await page.locator('section a').allTextContents()).join(''), '链接'.repeat(125));
    const code = 'print("测试")\n'.repeat(7).trim();
    await render(page, '正文\n'.repeat(23) + 'Q 代码示例\n~~~\n' + code + '\n~~~');
    assert.equal(await page.locator('pre').textContent(), code);
    assert.equal(await page.locator('h3 + pre').count(), 1);
    await render(page, '段落\n'.repeat(29));
    assert.ok(await page.locator('section').last().locator('p').count() >= 4);
    await render(page, '正文\n---\n短句');
    assert.equal(await page.locator('article').last().textContent(), '短句2');
    await testDraftAndCopy(page, sample);
    assert.deepEqual(errors, []);
    console.log('通过    样张、题号、目录跳转、分页、跨页表格、Markdown、公式、密度、草稿和独立 HTML');
  } finally {
    await browser.close();
  }
}

async function testDraftAndCopy(page, sample) {
  await page.reload();
  await page.evaluate(() => window.ready);
  await page.click('#edit');
  const text = '# 我的草稿\nQ 检查 $a^2$\n</textarea><img src=x>';
  await page.fill('#source', text);
  await page.selectOption('#density','compact');
  await page.selectOption('#headers','on');
  await page.selectOption('#toc','off');
  await page.uncheck('#number');
  await page.reload();
  await page.evaluate(() => window.ready);
  assert.equal(await page.inputValue('#source'), text);
  assert.equal(await page.inputValue('#density'), 'compact');
  assert.equal(await page.inputValue('#headers'), 'on');
  assert.equal(await page.inputValue('#toc'), 'off');
  assert.equal(await page.isChecked('#number'), false);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  const fs = require('node:fs'), path = require('node:path');
  const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'readable-test-'));
  const file = path.join(folder, 'copy.html');
  const copy = await page.context().browser().newPage({offline:true});
  try {
    await download.saveAs(file);
    await copy.goto(require('node:url').pathToFileURL(file).href);
    await copy.evaluate(() => window.ready);
    assert.equal(await copy.inputValue('#source'), text);
    assert.equal(await copy.inputValue('#density'), 'compact');
    assert.equal(await copy.locator('header').count(), 1);
    assert.equal(await copy.locator('.katex').count(), 1);
    assert.equal(await copy.locator('img, .num').count(), 0);
  } finally {
    await copy.close();
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(folder);
  }
  page.once('dialog', dialog => dialog.accept());
  await page.click('#reset');
  assert.equal(await page.inputValue('#source'), sample);
  assert.equal(await page.inputValue('#density'), 'standard');
  assert.equal(await page.isChecked('#number'), true);
  await page.reload();
  await page.evaluate(() => window.ready);
  assert.equal(await page.inputValue('#source'), sample);
}
test().catch(error => { console.error(error); process.exitCode = 1; });
