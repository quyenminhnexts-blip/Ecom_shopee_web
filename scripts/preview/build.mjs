/**
 * Đóng gói bản dùng thử (một file HTML) từ app đang chạy.
 *
 *   npm run build && npm start            # chạy app ở http://localhost:3000
 *   node scripts/preview/build.mjs        # tạo preview/index.html
 *
 * Cách làm: mở từng trang bằng Playwright, lấy HTML đã vẽ, gộp CSS, đổi link
 * thành #ten-man, rồi gắn lại các phần bấm được bằng chính component của app.
 * Cần Playwright có sẵn trên máy (không nằm trong dependencies của app).
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as esbuild from "esbuild";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.PREVIEW_URL ?? "http://localhost:3000";
const OUT = process.env.PREVIEW_OUT ?? path.join(root, "preview/index.html");

/** [mã màn, đường dẫn trong app, nhóm menu] */
const VIEWS = [
  ["hom-nay", "/", "/"],
  ["hom-qua", "/?k=hom-qua", "/"],
  ["7-ngay", "/?k=7-ngay", "/"],
  ["30-ngay", "/?k=30-ngay", "/"],
];
for (const k of ["30-ngay", "7-ngay"])
  for (const tab of ["tong-quan", "ban-hang", "san-pham", "don-huy", "quang-cao", "khach-hang", "lai-lo"])
    VIEWS.push([`phan-tich-${k}-${tab}`, `/phan-tich?k=${k}${tab === "tong-quan" ? "" : `&tab=${tab}`}`, "/phan-tich"]);
VIEWS.push(["hang-hoan", "/hang-hoan", "/hang-hoan"], ["muc-tieu", "/muc-tieu", "/muc-tieu"], ["quang-cao-tu-dong", "/quang-cao-tu-dong", "/quang-cao-tu-dong"], ["flash-sale", "/flash-sale", "/flash-sale"], ["ket-noi", "/ket-noi", "/ket-noi"]);

const urlToId = new Map(VIEWS.map(([id, url]) => [url.replaceAll("&", "&amp;"), id]));
urlToId.set("/phan-tich", "phan-tich-30-ngay-tong-quan");
const groupOf = Object.fromEntries(VIEWS.map(([id, , g]) => [id, g]));

const fixLinks = (html) =>
  html
    .replace(/href="([^"]*)"/g, (m, url) => (urlToId.has(url) ? `href="#${urlToId.get(url)}" data-g="${groupOf[urlToId.get(url)]}"` : m))
    .replace(/<form[\s\S]*?<\/form>/g, "")
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
const mains = {};
let nav = "";
let css = "";
for (const [id, url] of VIEWS) {
  await page.goto(BASE + url, { waitUntil: "networkidle" });
  mains[id] = await page.evaluate(() => document.querySelector("main").innerHTML);
  if (!nav) {
    nav = await page.evaluate(() => document.querySelector("nav.nav").outerHTML);
    css = await page.evaluate(() =>
      [...document.styleSheets]
        .flatMap((s) => {
          try {
            return [...s.cssRules].map((r) => r.cssText);
          } catch {
            return [];
          }
        })
        .filter((t) => !t.startsWith("@font-face"))
        .join("\n"),
    );
  }
}
await browser.close();

const bundle = await esbuild.build({
  entryPoints: [path.join(root, "scripts/preview/islands.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  write: false,
  jsx: "automatic",
  tsconfig: path.join(root, "tsconfig.json"),
  define: { "process.env.NODE_ENV": '"production"' },
  banner: { js: "var process={env:{NODE_ENV:\"production\"},emit:function(){}};" },
  alias: { "server-only": path.join(root, "scripts/preview/empty.js") },
});
const islandsJs = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script");

const sections = VIEWS.map(([id]) => `<section class="view" id="v-${id}">${fixLinks(mains[id])}</section>`).join("\n");
const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WellNex — bản dùng thử</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
/* VOICE: bàn làm việc của người chạy shop — gọn, số lớn
   IDEA: bản chụp của web app WellNex thật, để chủ shop bấm thử trước khi nối số thật
   PICTURE: biểu đồ doanh số ngay màn đầu
   COLOUR and TYPE: nền xanh navy sọc dọc kiểu AirLume, xanh tím #4f5cf0, thẻ trắng bo tròn; Be Vietnam Pro
   LAYOUT: menu trái nổi, nội dung tối đa 1240px; điện thoại: menu ngang */
:root{--font-be-vietnam:"Be Vietnam Pro"}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
${css}
.view{display:none}.view.on{display:block}
.demo{font-size:13px;background:var(--acc2);border-radius:10px;padding:8px 12px;margin-bottom:12px}
</style></head><body>
<div class="app">${fixLinks(nav)}<main>
<div class="demo"><b>Bản dùng thử để duyệt giao diện.</b> Số liệu là số mẫu, bấm thoải mái, không có gì gửi lên Shopee. Ô tự chọn ngày chỉ có ở bản web thật.</div>
${sections}
</main></div>
<script>
{
const show=()=>{const id=location.hash.slice(1);const v=document.getElementById('v-'+id)?id:'hom-nay';
const cur=document.getElementById('v-'+v);
document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s===cur));
const g=(document.querySelector('[href="#'+v+'"]')||{}).dataset?.g;
document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('on',a.dataset.g===g));
window.scrollTo(0,0)};
addEventListener('hashchange',show);show();
/* Link do component vẽ lúc chạy (chuông, nút) vẫn là đường dẫn app: đổi sang #màn tương ứng. */
const MAP=${JSON.stringify(Object.fromEntries([...urlToId].map(([u, id]) => [u.replaceAll("&amp;", "&"), id])))};
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="/"]');if(!a)return;const id=MAP[a.getAttribute('href')];e.preventDefault();if(id)location.hash=id},true);
}
</script>
<script>${islandsJs}</script>
</body></html>`;

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
console.log(`Đã tạo ${OUT} (${Math.round(html.length / 1024)} KB, ${VIEWS.length} màn)`);
