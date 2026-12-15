import { useMemo } from 'react';
import { Check, Paperclip, X } from 'lucide-react';
import { Card, Tag } from './ui';
import { getAttachmentPreviewUrl } from './AttachmentUploader';
import { useApp } from '../store/AppProvider';
import { listPendingAolanRequests, reviewAolanRequest } from '../services/dataService';
import type { CampusId } from '../shared/types';

/** 教师 / 后勤共用：待我审批的奥蓝事务（含全部附件胶囊与一键审批） */
export function AolanApprovalList({ campusId }: { campusId: CampusId }) {
  const { role, rev, bump, toast } = useApp();
  const items = useMemo(
    () => (role === 'teacher' || role === 'staff' ? listPendingAolanRequests(role, campusId) : []),
    [role, campusId, rev],
  );

  if (role !== 'teacher' && role !== 'staff') return null;

  const review = (recordId: string, approved: boolean) => {
    const res = reviewAolanRequest(recordId, approved, approved ? undefined : '材料待补充');
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <Card className="p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-800">
        <Paperclip size={12} className="text-hohai-600" />
        待我审批的奥蓝事务
        <span className="ml-auto text-[9px] font-normal text-ink-400">{items.length} 条</span>
      </div>
      {items.length === 0 ? (
        <p className="mt-1.5 text-[9px] text-ink-300">暂无待审批事务，学生提交后会实时推送。</p>
      ) : (
        <div className="mt-2 space-y-1.5">
          {items.map((item) => (
            <div key={item.recordId} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
              <div className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-800">{item.title}</span>
                <Tag color="#0A6CA8" bg="#EAF3FB">{item.type}</Tag>
              </div>
              <div className="mt-0.5 text-[8.5px] text-ink-400">
                {item.applicantName} · {item.note}
              </div>
              {item.attachments.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.attachments.map((att) => {
                    const url = getAttachmentPreviewUrl(att.id);
                    return (
                      <button
                        key={att.id}
                        onClick={() => {
                          if (url) window.open(url, '_blank', 'noopener');
                        }}
                        className="flex max-w-full items-center gap-0.5 rounded-full bg-white px-1.5 py-[2px] text-[8px] text-ink-600 active:scale-95"
                      >
                        <Paperclip size={8} className="shrink-0 text-hohai-600" />
                        <span className="max-w-[110px] truncate">{att.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-1.5 flex gap-1.5">
                <button
                  onClick={() => review(item.recordId, true)}
                  className="flex flex-1 items-center justify-center gap-0.5 rounded-md bg-[#0E9F6E] py-1 text-[9px] font-bold text-white active:scale-95"
                >
                  <Check size={9} />
                  批准
                </button>
                <button
                  onClick={() => review(item.recordId, false)}
                  className="flex items-center justify-center gap-0.5 rounded-md bg-[#FFF1F2] px-2 py-1 text-[9px] font-semibold text-danger active:scale-95"
                >
                  <X size={9} />
                  驳回
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
