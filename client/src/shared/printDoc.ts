export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 轻量打印助手：把标准 HTML 文档写入独立窗口并直接调起打印 / 另存为 PDF。
 * 仅用于校内证明类文档，不携带任何密钥与外部脚本。
 */
export function printHtmlDocument(title: string, bodyHtml: string): boolean {
  const win = window.open('', '_blank', 'width=860,height=1000');
  if (!win) return false;
  win.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 36px 44px; font-family: "SimSun", "Songti SC", "Microsoft YaHei", serif; color: #1a2530; }
  h1 { margin: 0; font-size: 22px; letter-spacing: 4px; text-align: center; }
  .sub { margin-top: 6px; text-align: center; font-size: 11px; color: #5b6b7c; letter-spacing: 1px; }
  .meta { margin-top: 22px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 11.5px; }
  th, td { border: 1px solid #b9c6d3; padding: 6px 8px; text-align: center; }
  th { background: #eef4fa; font-weight: 600; }
  td.left { text-align: left; }
  .summary { margin-top: 14px; font-size: 12px; line-height: 1.9; }
  .seal { margin-top: 30px; display: flex; justify-content: flex-end; }
  .seal-circle { width: 108px; height: 108px; border: 2.5px solid #c0392b; border-radius: 50%; color: #c0392b; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 10px; line-height: 1.6; transform: rotate(-12deg); }
  .seal-circle b { font-size: 13px; letter-spacing: 1px; }
  .note { margin-top: 26px; font-size: 10px; color: #6b7a8a; line-height: 1.8; }
  .demo { margin-top: 12px; padding: 6px 8px; border: 1px dashed #c0392b; color: #c0392b; font-size: 10px; line-height: 1.6; }
  @page { size: A4; margin: 14mm; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>${bodyHtml}
<script>window.onload = function () { setTimeout(function () { window.print(); }, 350); };</script>
</body>
</html>`);
  win.document.close();
  win.focus();
  return true;
}
