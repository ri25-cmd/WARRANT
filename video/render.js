// Renders explainer.html to MP4 (1920x1080, 30 fps), or still frames with --stills t1,t2,...
// Usage: node render.js <out.mp4>   |   node render.js --stills 5,20,30 <outdir>
// Needs puppeteer-core and ffmpeg-static (installed outside the repo) and Google Chrome.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const req = (m) => require(require.resolve(m, { paths: [process.env.RENDER_DEPS || process.cwd()] }));
const puppeteer = req('puppeteer-core');
const ffmpeg = req('ffmpeg-static');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
const page_url = 'file:///' + path.resolve(__dirname, 'explainer.html').replace(/\\/g, '/') + '?t=0';

(async () => {
  const args = process.argv.slice(2);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.goto(page_url, { waitUntil: 'load' });
  if (args[0] === '--stills') {
    const times = args[1].split(',').map(Number); const dir = args[2]; fs.mkdirSync(dir, { recursive: true });
    for (const t of times) { await page.evaluate((t) => window.render(t), t); await page.screenshot({ path: path.join(dir, `still-${t}.png`) }); }
    await browser.close(); return;
  }
  const out = args[0];
  const dur = await page.evaluate(() => window.DURATION);
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'inherit'] });
  const n = Math.round(dur * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.render(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 300 === 0) console.log(`frame ${i}/${n}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  await browser.close();
  console.log('wrote', out);
})();
