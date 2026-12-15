/**
 * 资料真实下载：优先会话内上传的 blobUrl，否则动态生成结构清晰的复习提纲文档。
 * 触发浏览器 <a download> 后才允许业务层扣减积分。
 */
export interface ResourceDownloadInput {
  title: string;
  ext: string;
  course: string;
  uploader: string;
  content?: string;
  blobUrl?: string;
}

/** 会话内真实上传文件：recordId → blobUrl，刷新后自然失效 */
const sessionBlobs = new Map<string, string>();

export function registerResourceBlob(recordId: string, blobUrl: string) {
  sessionBlobs.set(recordId, blobUrl);
}

function buildOutline(input: ResourceDownloadInput): string {
  const ext = input.ext.toUpperCase();
  return [
    `《${input.title}》`,
    `课程：${input.course}`,
    `格式：${ext}`,
    `上传者：${input.uploader}`,
    '',
    '一、资料说明',
    '本文件由「水之子 Howave」资料共享频道生成，用于课程复习与交流。',
    '',
    '二、复习提纲',
    '1. 核心概念与公式梳理',
    '2. 典型例题与解题步骤',
    '3. 易错点与课堂补充',
    '',
    '三、使用建议',
    '建议结合课堂笔记与课件对照复习，发现内容偏差可在资料页留言反馈。',
  ].join('\n');
}

export function triggerResourceDownload(input: ResourceDownloadInput & { recordId?: string }): boolean {
  try {
    const blobUrl = input.blobUrl ?? (input.recordId ? sessionBlobs.get(input.recordId) : undefined);
    const url = blobUrl ?? URL.createObjectURL(new Blob([input.content ?? buildOutline(input)], { type: 'text/plain;charset=utf-8' }));
    const safeExt = (input.ext || 'txt').toLowerCase().replace(/[^a-z0-9]/g, '') || 'txt';
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${input.title}.${safeExt === 'pdf' || safeExt === 'docx' ? 'txt' : safeExt}`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    if (!blobUrl) {
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    return true;
  } catch {
    return false;
  }
}
