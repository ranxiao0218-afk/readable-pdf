const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function openTemplate() {
  const candidates = [
    process.env.CHROME_PATH,
    ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
      .filter(Boolean)
      .flatMap(dir => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
        .map(exe => path.join(dir, exe))),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge', chromium.executablePath()
  ];
  const executablePath = candidates.find(file => file && fs.existsSync(file));
  if (!executablePath) throw Error('未找到 Chrome、Edge 或 Chromium，请设置 CHROME_PATH。');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ offline: true });
    const root = path.join(__dirname, '..');
    await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await page.evaluate(() => window.ready);
    return { browser, page };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

const options = {
  density: ['standard', 'comfortable', 'compact'],
  headers: ['auto', 'on', 'off'],
  toc: ['auto', 'on', 'off']
};

async function render(page, text, numbered = true, settings = {}) {
  const selected = {};
  for (const [key, values] of Object.entries(options)) {
    selected[key] = settings[key] ?? values[0];
    if (!values.includes(selected[key])) throw Error('无效的参数 --' + key);
  }
  return page.evaluate(({ text, numbered, selected }) => {
    applySettings(selected);
    // User text never runs as HTML or JavaScript.
    document.querySelector('#source').value = text;
    document.querySelector('#number').checked = numbered;
    update();
    return {
      notices, font: document.querySelector('#fonts').textContent,
      errors: warnings, count: pages.length, title: document.title
    };
  }, { text, numbered, selected });
}

async function run() {
  const args = process.argv.slice(2);
  const files = args.filter(arg => !arg.startsWith('--'));
  const settings = {};
  for (const arg of args.filter(a => /^--(density|headers|toc)=/.test(a))) {
    const [key, value] = arg.slice(2).split('=');
    if (!options[key].includes(value) || arg !== '--' + key + '=' + value) throw Error('无效的参数 ' + arg);
    settings[key] = value;
  }
  if (files.length !== 2 || !/\.pdf$/i.test(files[1]) ||
      args.some(arg => arg.startsWith('--') && !/^--(density|headers|toc)=/.test(arg) && !['--no-numbers', '--require-misans'].includes(arg))) {
    throw Error('用法    node scripts/export.cjs input.txt output.pdf [--density=standard|comfortable|compact] [--headers=auto|on|off] [--toc=auto|on|off] [--no-numbers] [--require-misans]');
  }
  const [input, output] = files;
  const text = fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) throw Error('输入文件为空。');
  if (fs.existsSync(output)) throw Error('输出文件已存在，请更换文件名。');
  const { browser, page } = await openTemplate();
  try {
    const result = await render(page, text, !args.includes('--no-numbers'), settings);
    for (const notice of new Set(result.notices)) console.warn(notice);
    if (result.errors.length) throw Error(result.errors[0]);
    if (result.font !== 'MiSans') {
      if (args.includes('--require-misans')) throw Error('MiSans 缺失，请参考 fonts/README.md。');
      console.warn('正在使用系统字体，请确认已安装中文字体。');
    }
    const data = await page.pdf({ preferCSSPageSize: true, tagged: true, outline: true, printBackground: true });
    fs.writeFileSync(output, data, { flag: 'wx' });
    console.log([result.title, result.font, result.count + ' 页', output].join('  /  '));
  } finally {
    await browser.close();
  }
}

module.exports = { openTemplate, render };
if (require.main === module) run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
