import { useRef, useState } from 'react';
import { FileText, Paperclip, Plus, X } from 'lucide-react';
import type { AttachmentItem } from '../shared/types';
import { compressImage } from '../shared/utils';

/** 会话内真实文件预览地址（不写入 localStorage） */
const previewUrls = new Map<string, string>();

export function getAttachmentPreviewUrl(id: string): string | undefined {
  return previewUrls.get(id);
}

function extOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toLowerCase() : 'file';
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function AttachmentUploader({
  value,
  onChange,
  max = 12,
  sample = false,
}: {
  value: AttachmentItem[];
  onChange: (next: AttachmentItem[]) => void;
  max?: number;
  sample?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const room = Math.max(0, max - value.length);
    const picked = Array.from(files).slice(0, room);
    const items: AttachmentItem[] = [];
    for (const file of picked) {
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isImage = file.type.startsWith('image/');
      let thumbUrl: string | undefined;
      if (isImage) {
        try {
          thumbUrl = await compressImage(file, 200, 0.6);
        } catch {
          thumbUrl = undefined;
        }
      }
      previewUrls.set(id, URL.createObjectURL(file));
      items.push({
        id,
        name: file.name,
        ext: extOf(file.name),
        sizeLabel: sizeLabel(file.size),
        kind: isImage ? 'image' : 'doc',
        thumbUrl,
      });
    }
    onChange([...value, ...items].slice(0, max));
    setBusy(false);
  };

  const fillSample = () => {
    const samples: AttachmentItem[] = [
      { id: `att_s1_${Date.now()}`, name: '家庭情况说明.pdf', ext: 'pdf', sizeLabel: '128 KB', kind: 'doc' },
      { id: `att_s2_${Date.now()}`, name: '成绩单截图.png', ext: 'png', sizeLabel: '96 KB', kind: 'doc' },
      { id: `att_s3_${Date.now()}`, name: '相关证明材料.docx', ext: 'docx', sizeLabel: '64 KB', kind: 'doc' },
    ];
    onChange([...value, ...samples].slice(0, max));
  };

  return (
    <div className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-[9.5px] font-semibold text-ink-700">
          <Paperclip size={11} className="text-hohai-600" />
          附件材料 · 已添加 {value.length} / {max} 份
        </span>
        <div className="flex items-center gap-1">
          {sample && (
            <button
              onClick={fillSample}
              className="rounded-md bg-white px-1.5 py-1 text-[8px] font-semibold text-hohai-700 active:scale-95"
            >
              填入示例材料
            </button>
          )}
          <button
            onClick={() => inputRef.current?.click()}
            disabled={busy || value.length >= max}
            className="flex items-center gap-0.5 rounded-md bg-hohai-700 px-1.5 py-1 text-[8px] font-semibold text-white active:scale-95 disabled:opacity-40"
          >
            <Plus size={9} />
            添加附件
          </button>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          void addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {value.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {value.map((item) => (
            <span key={item.id} className="flex max-w-full items-center gap-1 rounded-full bg-white px-1.5 py-[3px] text-[8px] text-ink-600">
              {item.thumbUrl ? (
                <img src={item.thumbUrl} alt={item.name} className="h-4 w-4 rounded-sm object-cover" />
              ) : (
                <FileText size={9} className="shrink-0 text-hohai-600" />
              )}
              <span className="max-w-[92px] truncate">{item.name}</span>
              <span className="shrink-0 text-ink-300">{item.sizeLabel}</span>
              <button
                onClick={() => onChange(value.filter((v) => v.id !== item.id))}
                className="shrink-0 text-ink-300 active:scale-90"
                aria-label={`删除 ${item.name}`}
              >
                <X size={9} />
              </button>
            </span>
          ))}
        </div>
      )}
      {busy && <p className="mt-1 text-[8px] text-ink-400">正在压缩图片并添加附件…</p>}
    </div>
  );
}
