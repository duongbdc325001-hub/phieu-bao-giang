"use client";
// ② Chấm (bản web gọn): 1 nút rất to CHỤP PHIẾU (camera chấm xong mới chuyển phiếu), dòng nhỏ chọn ảnh / PDF,
// danh sách phiếu ngay bên dưới – chấm vàng / đỏ là cần xem, bấm vào là soát luôn phiếu đó.
import { ArrowRight, Camera, FolderOpen, ImagePlus, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { type Ctl } from "@/lib/omr/controller";
import { type QItem, type SheetRec, idQueue, qItems, qQueue, sbdShown, studentName } from "@/lib/omr/session";
import { ACCEPT, filesFromDrop, isSheetFile, sortFiles, sourcesFromFile } from "@/lib/omr/sources";
import { CameraScan } from "./CameraScan";
import { WholeSheet } from "./BubbleView";
import { IdReviewer, QReviewer } from "./ReviewTabs";
import { lotTemplate } from "./StartTab";
import { Badge, Btn, Modal, toast } from "./ui";

export function ScanTab({ ctl, onGo }: { ctl: Ctl; onGo: (step: number) => void }) {
  const s = ctl.s!;
  const fileIn = useRef<HTMLInputElement>(null);
  const dirIn = useRef<HTMLInputElement>(null);
  const [cam, setCam] = useState(false);
  const [show, setShow] = useState<SheetRec | null>(null);
  const [idSh, setIdSh] = useState<SheetRec | null>(null);
  const [qIt, setQIt] = useState<QItem | null>(null);
  const [opening, setOpening] = useState(false);
  const [drag, setDrag] = useState(false);
  const noKeys = Object.keys(s.keys).length === 0;

  const onFiles = async (fs: FileList | File[] | null) => {
    const all = [...(fs ?? [])];
    const list = sortFiles(all.filter(isSheetFile));
    if (all.length && !list.length) { toast("Không có ảnh / PDF nào để chấm", true); return; }
    if (all.length > list.length) toast(`Bỏ qua ${all.length - list.length} file không phải ảnh / PDF`);
    setOpening(true);
    try {
      for (const f of list) {
        try {
          const srcs = await sourcesFromFile(f);
          if (!srcs.length) toast(`${f.name}: không có trang nào`, true);
          for (const src of srcs) ctl.addSource(src.name, src.load);
          if (srcs.length > 1) toast(`${f.name}: ${srcs.length} trang`);
        } catch (e) {
          toast(`Không mở được ${f.name}: ${(e as Error).message}`, true);
        }
      }
    } finally { setOpening(false); }
  };

  /** Bấm 1 phiếu: cần soát SBD / mã đề -> soát; có câu cần xem -> soát câu đầu; không thì xem ảnh phiếu. */
  const open = (sh: SheetRec) => {
    if (idQueue(s).some(([x]) => x === sh)) { setIdSh(sh); return; }
    const it = qItems(s).find((x) => x.sh === sh && !x.sh.q_done[x.key]);
    if (it) { setQIt(it); return; }
    if (sh.has_warped) setShow(sh);
  };

  const live = s.sheets.filter((x) => !x.dropped);
  const nOk = live.filter((x) => x.ok).length;
  const nRev = idQueue(s).length + qQueue(s).length;
  const lot = lotTemplate(s);
  const list = [...s.sheets].reverse();
  // tình trạng từng phiếu theo đúng danh sách Cần xem (phiếu / SBD / mã đề, câu chưa soát)
  const idq = new Map(idQueue(s).map(([x, pr]) => [x.id, pr]));
  const nq = new Map<number, number>();
  for (const it of qItems(s)) if (!it.sh.q_done[it.key]) nq.set(it.sh.id, (nq.get(it.sh.id) ?? 0) + 1);
  return (
    <div className={`space-y-3 ${drag ? "rounded-3xl outline-dashed outline-4 outline-emerald-400" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={async (e) => { e.preventDefault(); setDrag(false); onFiles(await filesFromDrop(e.dataTransfer)); }}>
      {noKeys && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Chưa có đáp án – vẫn chụp được, nạp đáp án sau ở bước ①.</p>}
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setCam(true)}
          className="flex flex-col items-center justify-center gap-1 rounded-3xl bg-emerald-600 px-2 py-7 text-center text-white shadow-lg transition hover:bg-emerald-700 active:scale-[0.99]">
          <Camera size={40} />
          <span className="text-xl font-extrabold tracking-wide sm:text-2xl">CHỤP PHIẾU</span>
          <span className="text-xs text-white/80">đưa phiếu vào khung, máy tự chụp và chấm</span>
        </button>
        <button disabled={opening} onClick={() => fileIn.current?.click()}
          className="flex flex-col items-center justify-center gap-1 rounded-3xl bg-emerald-600 px-2 py-7 text-center text-white shadow-lg transition hover:bg-emerald-700 active:scale-[0.99] disabled:bg-slate-400">
          {opening ? <Loader2 size={40} className="animate-spin" /> : <ImagePlus size={40} />}
          <span className="text-xl font-extrabold tracking-wide sm:text-2xl">ẢNH / PDF SCAN</span>
          <span className="text-xs text-white/80">chọn nhiều ảnh hoặc file PDF đã scan</span>
        </button>
      </div>
      <input ref={fileIn} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      {/* chọn cả thư mục ảnh (máy tính; điện thoại / iPhone không hỗ trợ chọn thư mục) */}
      <input ref={dirIn} type="file" multiple hidden {...{ webkitdirectory: "", directory: "" }}
        onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      <div className="hidden items-center justify-center gap-3 text-sm text-slate-600 sm:flex">
        <Btn disabled={opening} onClick={() => dirIn.current?.click()}><FolderOpen size={16} />Chọn cả thư mục ảnh</Btn>
        <span className="text-xs text-slate-500">hoặc kéo thả ảnh / PDF / thư mục vào trang này</span>
      </div>

      {live.length > 0 && (
        <Btn tone="primary" className="w-full py-4 text-base" disabled={ctl.reading > 0} onClick={() => onGo(2)}>
          {ctl.reading > 0 ? <><Loader2 size={18} className="animate-spin" />Đang đọc {ctl.reading} phiếu…</> : <>Xem kết quả{nRev ? ` · soát ${nRev} chỗ` : ""}<ArrowRight size={18} /></>}
        </Btn>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-100 px-4 py-2.5 text-sm">
          <span><b>{live.length}</b> phiếu · <span className="text-emerald-700">{nOk} đọc được</span></span>
          {ctl.reading > 0 && <span className="flex items-center gap-1 text-xs text-slate-500"><Loader2 size={14} className="animate-spin" />đang đọc {ctl.reading}</span>}
          {nRev > 0 && <span className="text-xs font-medium text-amber-700">· {nRev} chỗ cần xem</span>}
          <span className="w-full text-xs text-slate-500">Mẫu phiếu của lô: {lot.text}{lot.other > 0 && <b className="text-red-600"> · {lot.other} phiếu khác mẫu</b>}</span>
        </div>
        {list.length === 0 ? (
          <p className="px-4 py-3 text-sm text-slate-500">Chưa có phiếu. Chụp thẳng, đủ sáng, thấy đủ 4 ô vuông đen ở góc phiếu.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((sh) => {
              const pending = !sh.ok && sh.error == null;
              const pr = idq.get(sh.id), q = nq.get(sh.id) ?? 0;
              const c = !sh.ok || pr?.some((p) => p.blocking) ? "bad" : pr?.length || q ? "warn" : "good";
              const name = sh.ok && sbdShown(s, sh) ? studentName(s, sh.sbd) : null;
              return (
                <li key={sh.id} className={`flex items-center gap-3 px-4 py-2 ${sh.dropped ? "opacity-50" : ""}`}>
                  <span className={`h-3 w-3 shrink-0 rounded-full ${pending ? "bg-slate-300" : c === "good" ? "bg-emerald-500" : c === "warn" ? "bg-amber-500" : "bg-red-500"}`} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => !sh.dropped && !pending && open(sh)}>
                    <div className="truncate text-sm font-medium">
                      {pending ? "Đang đọc…" : sh.ok ? (sbdShown(s, sh) ? `SBD ${sh.sbd} · Mã ${sh.made}` : `Mã ${sh.made} · ${sh.name}`) : "Không đọc được"}
                      {name && <span className="font-normal text-slate-500"> · {name}</span>}
                    </div>
                    <div className={`truncate text-xs ${c === "good" || pending ? "text-slate-500" : c === "warn" ? "text-amber-700" : "text-red-600"}`}>
                      {pending ? sh.name : !sh.ok ? sh.error ?? sh.name
                        : c === "good" ? "Ổn"
                          : `Cần xem: ${[pr?.length ? pr.map((p) => p.msg).join(", ") : "", q ? `${q} câu` : ""].filter(Boolean).join(" · ")} – bấm để soát`}
                    </div>
                  </button>
                  {sh.dropped ? (
                    <Btn tone="ghost" title="Khôi phục" onClick={() => ctl.restore(sh)}><RotateCcw size={16} /></Btn>
                  ) : sh.grade ? (
                    <Badge tone="green">{sh.grade.tong.toFixed(2)}</Badge>
                  ) : null}
                  <Btn tone="ghost" title="Xoá ảnh" disabled={pending} onClick={() => { if (confirm(`Xoá phiếu ${sh.ok ? `SBD ${sh.sbd}` : sh.name}?`)) ctl.remove(sh); }}>
                    <Trash2 size={16} />
                  </Btn>
                </li>
              );
            })}
          </ul>
        )}
      </div>


      {cam && <CameraScan ctl={ctl} onClose={() => setCam(false)} />}
      {idSh && <IdReviewer ctl={ctl} first={idSh} onClose={() => setIdSh(null)} />}
      {qIt && <QReviewer ctl={ctl} onlyPending start={qIt} onClose={() => setQIt(null)} />}
      <Modal open={!!show} onClose={() => setShow(null)} title={show?.ok && sbdShown(s, show) ? `SBD ${show.sbd} · Mã ${show.made}` : show?.ok ? `Mã ${show.made} · ${show.name}` : show?.name} full>
        {show && <WholeSheet sid={s.id} sh={show} />}
      </Modal>
    </div>
  );
}
