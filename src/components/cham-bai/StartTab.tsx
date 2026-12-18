"use client";
// ① Bắt đầu (như "Chấm nhanh" của app máy tính TN19): thang điểm ở trên, 3 thẻ ① Đáp án ② Phiếu bài thi
// ③ Danh sách lớp, nút CHẤM to; các tuỳ chọn ít dùng (mẫu phiếu, mức soát, bỏ soát SBD…) gom vào "Nâng cao".
import {
  Camera, CheckCircle2, ChevronDown, ClipboardPaste, Eye, FileSpreadsheet, ImageIcon, ImagePlus, Loader2, PencilLine,
  QrCode, Settings2, Trash2, Users,
} from "lucide-react";
import { useRef, useState } from "react";
import { type Ctl } from "@/lib/omr/controller";
import { omr, TEMPLATE_INFO, tplFamily, tplTitle } from "@/lib/omr/engine";
import { decodeKeysText, encodeKeysText, keyCount, loadKeys, loadStudents, mergeKeys } from "@/lib/omr/keys";
import { configWarnings, idQueue, maxScore, qQueue, SOAT_MO_TA, SOAT_TEN, setTplMode, type Scale, type Session } from "@/lib/omr/session";
import { ACCEPT, sourcesFromFile } from "@/lib/omr/sources";
import { CameraScan, QrScan } from "./CameraScan";
import { ManualKeyModal } from "./ManualKey";
import { Badge, Btn, Modal, toast } from "./ui";

const readBytes = async (f: File) => new Uint8Array(await f.arrayBuffer());

/** Mẫu phiếu đang khoá cho lô và số phiếu khác mẫu đó. */
export function lotTemplate(s: Session): { text: string; other: number } {
  const lock = s.tpl_mode === "*" ? null : s.tpl_mode || s.tpl_auto || null;
  if (s.tpl_mode === "*") return { text: "Thử mọi mẫu (lô trộn nhiều loại phiếu)", other: 0 };
  if (!lock) return { text: "Tự nhận ở phiếu đầu rồi khoá", other: 0 };
  const fam = tplFamily(lock);
  const other = s.sheets.filter((x) => !x.dropped && (x.ok ? !fam.includes(x.tpl ?? "") : /khớp mẫu phiếu của lô/.test(x.error ?? ""))).length;
  return { text: `${tplTitle(lock)}${s.tpl_mode ? " (thầy cô chọn)" : ""}`, other };
}

/** Ô thẻ lớn có số thứ tự (như 3 thẻ của TN19). */
function StepCard({ num, title, optional, done, children }: { num: number; title: string; optional?: boolean; done?: boolean; children: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${done ? "border-emerald-300" : "border-slate-200"}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className={`grid h-7 w-7 place-items-center rounded-lg text-sm font-bold text-white ${optional ? "bg-slate-400" : done ? "bg-emerald-600" : "bg-sky-600"}`}>
          {done ? <CheckCircle2 size={18} /> : num}
        </span>
        <h2 className="text-base font-bold tracking-wide text-slate-800">{title}</h2>
        {optional && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">tuỳ chọn</span>}
      </div>
      {children}
    </section>
  );
}

export function StartTab({ ctl, onGo, onToggleSkip }: { ctl: Ctl; onGo: (step: number) => void; onToggleSkip: () => void }) {
  const s = ctl.s!;
  const fileIn = useRef<HTMLInputElement>(null);
  const qrIn = useRef<HTMLInputElement>(null);
  const classIn = useRef<HTMLInputElement>(null);
  const imgIn = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [qr, setQr] = useState(false);
  const [view, setView] = useState(false);
  const [manual, setManual] = useState<false | true | string>(false);   // true = nhập mới, string = sửa mã đề
  const [cam, setCam] = useState(false);
  const [opening, setOpening] = useState(false);
  const [adv, setAdv] = useState(false);

  // ---------------------------------------------------------------- đáp án
  const addKeys = (keys: Record<string, import("@/lib/omr/keys").KeyMap>, source: string) => {
    ctl.mutate((s) => {
      const errors: string[] = [];
      mergeKeys(s.keys, s.key_source, errors, keys, source);
      s.key_errors = errors;
      s.graded = false;
    });
    toast(`Đã nạp ${Object.keys(keys).length} mã đề`);
  };
  const fromText = (t: string, source: string) => {
    try { addKeys(decodeKeysText(t), source); return true; }
    catch (e) { toast((e as Error).message, true); return false; }
  };
  const onKeyFiles = async (fs: FileList | null) => {
    if (!fs?.length) return;
    const files = await Promise.all([...fs].map(async (f) => ({ name: f.name, bytes: await readBytes(f) })));
    const r = await loadKeys(files);
    if (!Object.keys(r.keys).length) { toast(r.errors[0] ?? "Không tìm thấy đáp án trong file", true); return; }
    ctl.mutate((s) => {
      const errors = [...r.errors];
      for (const [m, k] of Object.entries(r.keys)) mergeKeys(s.keys, s.key_source, errors, { [m]: k }, r.source[m]);
      s.key_errors = errors;
      s.graded = false;
    });
    toast(`Đã nạp ${Object.keys(r.keys).length} mã đề`);
  };
  const onQrImage = async (f: File | undefined) => {
    if (!f) return;
    const t = await omr().qrFromFile(await f.arrayBuffer());
    if (!t) { toast("Không đọc được QR trong ảnh", true); return; }
    fromText(t, `QR (${f.name})`);
  };

  // ---------------------------------------------------------------- phiếu bài thi
  const onImages = async (fs: FileList | null) => {
    setOpening(true);
    try {
      for (const f of [...(fs ?? [])]) {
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

  // ---------------------------------------------------------------- danh sách lớp
  const onClass = async (f: File | undefined) => {
    if (!f) return;
    const st = await loadStudents(f.name, await readBytes(f));
    if (!Object.keys(st).length) { toast("Không thấy cột SBD trong file", true); return; }
    ctl.mutate((s) => { s.students = st; s.class_file = f.name; });
    toast(`Đã nạp ${Object.keys(st).length} học sinh`);
  };

  const setScale = (fn: (sc: Scale) => void) => ctl.mutate((s) => { fn(s.scale); s.graded = false; });
  const mades = Object.keys(s.keys).sort();
  const mx = [...new Set(mades.map((m) => maxScore(s, m)))];
  const warns = configWarnings(s);
  const numIn = (v: number | null, on: (x: number | null) => void, ph: string, w = "w-16") => (
    <input
      type="number" inputMode="decimal" step="any" min={0} value={v ?? ""} placeholder={ph}
      onChange={(e) => on(e.target.value === "" ? null : Number(e.target.value))}
      className={`${w} rounded-lg border border-slate-300 px-2 py-1.5 text-sm`}
    />
  );

  const live = s.sheets.filter((x) => !x.dropped);
  const nOk = live.filter((x) => x.ok).length, nBad = live.filter((x) => !x.ok && x.error != null).length;
  const lot = lotTemplate(s);
  const nReview = idQueue(s).length + qQueue(s).length;
  const ready = mades.length > 0 && nOk > 0 && ctl.reading === 0;
  const goLabel = !mades.length ? "Cần đáp án (thẻ 1)"
    : !live.length ? "Cần phiếu bài thi (thẻ 2)"
      : ctl.reading > 0 ? `Đang đọc ${ctl.reading} phiếu…`
        : !nOk ? "Chưa có phiếu đọc được"
          : nReview ? `CHẤM · ${nReview} chỗ cần xem` : "CHẤM · XEM KẾT QUẢ";

  return (
    <div className="space-y-3">
      {/* THANG ĐIỂM – trên cùng, đổi là chấm lại ngay */}
      <section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
        <span className="font-bold tracking-wide text-slate-800">THANG ĐIỂM</span>
        <label className="flex items-center gap-1.5 text-slate-600">Phần I mỗi câu {numIn(s.scale.p1, (x) => setScale((sc) => { sc.p1 = x ?? 0.25; }), "0.25")}</label>
        <label className="flex items-center gap-1.5 text-slate-600">Phần II
          <select value={s.scale.p2} onChange={(e) => setScale((sc) => { sc.p2 = e.target.value as "bgd" | "deu"; })}
            className="rounded-lg border border-slate-300 px-2 py-1.5">
            <option value="bgd">Theo Bộ (0,1/0,25/0,5/1)</option>
            <option value="deu">0,25 mỗi ý</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-slate-600">Phần III mỗi câu {numIn(s.scale.p3, (x) => setScale((sc) => { sc.p3 = x ?? 0.5; }), "0.5")}</label>
        {mx.length > 0 && <Badge tone="blue">Tổng tối đa {mx.join(" / ")}</Badge>}
        {warns.length > 0 && <ul className="w-full list-disc pl-5 text-xs text-amber-700">{warns.map((w) => <li key={w}>{w}</li>)}</ul>}
      </section>

      <div className="grid gap-3 md:grid-cols-3">
        {/* ① ĐÁP ÁN */}
        <StepCard num={1} title="ĐÁP ÁN" done={mades.length > 0}>
          {mades.length ? (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {mades.slice(0, 8).map((m) => <Badge key={m} tone="green">{m}</Badge>)}
              {mades.length > 8 && <span className="text-xs text-slate-500">+{mades.length - 8}</span>}
              <span className="text-xs text-slate-500">{mades.length} mã đề</span>
            </div>
          ) : <p className="mb-3 text-sm text-slate-500">Chưa có đáp án</p>}
          {s.key_errors.length > 0 && (
            <ul className="mb-3 list-disc space-y-0.5 rounded-lg bg-red-50 py-2 pl-6 pr-3 text-xs text-red-700">
              {s.key_errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="soft" onClick={() => fileIn.current?.click()}><FileSpreadsheet size={16} />File Excel</Btn>
            <Btn tone="soft" onClick={() => setManual(true)}><PencilLine size={16} />Nhập tay</Btn>
            <Btn onClick={() => setQr(true)}><QrCode size={16} />Quét QR</Btn>
            <Btn onClick={() => setPaste(true)}><ClipboardPaste size={16} />Dán</Btn>
            {mades.length > 0 && <Btn tone="ghost" onClick={() => setView(true)}><Eye size={16} />Xem / sửa</Btn>}
            {mades.length > 0 && (
              <Btn tone="ghost" onClick={() => { if (confirm("Xoá toàn bộ đáp án đã nạp?")) ctl.mutate((s) => { s.keys = {}; s.key_source = {}; s.key_errors = []; s.graded = false; }); }}>
                <Trash2 size={16} />Xoá
              </Btn>
            )}
          </div>
          <input ref={fileIn} type="file" accept=".xlsx,.xlsm,.csv" multiple hidden onChange={(e) => { onKeyFiles(e.target.files); e.target.value = ""; }} />
          <input ref={qrIn} type="file" accept="image/*" hidden onChange={(e) => { onQrImage(e.target.files?.[0]); e.target.value = ""; }} />
        </StepCard>

        {/* ② PHIẾU BÀI THI */}
        <StepCard num={2} title="PHIẾU BÀI THI" done={nOk > 0}>
          <p className="mb-1 text-sm">
            {live.length ? (
              <>
                <b>{live.length}</b> phiếu · <span className="text-emerald-700">{nOk} đọc được</span>
                {nBad > 0 && <span className="text-red-600"> · {nBad} lỗi</span>}
                {ctl.reading > 0 && <span className="text-slate-500"> · <Loader2 size={13} className="inline animate-spin" /> đang đọc {ctl.reading}</span>}
              </>
            ) : <span className="text-slate-500">Chưa có phiếu</span>}
          </p>
          <p className="mb-3 text-xs text-slate-500">
            Mẫu phiếu của lô: <span className="font-medium text-slate-700">{lot.text}</span>
            {lot.other > 0 && <span className="font-semibold text-red-600"> · {lot.other} phiếu khác mẫu (xem ở Cần xem)</span>}
          </p>
          <div className="grid grid-cols-1 gap-2">
            <Btn tone="primary" className="py-3 text-base" onClick={() => setCam(true)}><Camera size={20} />Chụp bằng camera</Btn>
            <Btn disabled={opening} onClick={() => imgIn.current?.click()}>
              {opening ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}Chọn ảnh / PDF scan
            </Btn>
            {live.length > 0 && <Btn tone="ghost" onClick={() => onGo(1)}>Xem các phiếu đã thêm →</Btn>}
          </div>
          <input ref={imgIn} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { onImages(e.target.files); e.target.value = ""; }} />
        </StepCard>

        {/* ③ DANH SÁCH LỚP */}
        <StepCard num={3} title="DANH SÁCH LỚP" optional done={!!s.class_file}>
          <p className="mb-3 text-sm text-slate-500">
            {s.class_file ? <>{s.class_file} · <b className="text-slate-700">{Object.keys(s.students).length}</b> học sinh</> : "File Excel có cột SBD và Họ tên"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={() => classIn.current?.click()}><Users size={16} />Chọn file</Btn>
            {s.class_file
              ? <Btn tone="ghost" onClick={() => ctl.mutate((s) => { s.students = {}; s.class_file = null; })}><Trash2 size={16} />Bỏ</Btn>
              : <a className="self-center text-xs text-emerald-700 underline" href="/omr/Mau_danh_sach_lop.xlsx" download>File mẫu</a>}
          </div>
          <input ref={classIn} type="file" accept=".xlsx,.xlsm,.csv" hidden onChange={(e) => { onClass(e.target.files?.[0]); e.target.value = ""; }} />
        </StepCard>
      </div>

      {/* CHẤM */}
      <button
        disabled={!ready}
        onClick={() => onGo(nReview ? 2 : 3)}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-lg font-extrabold tracking-wide text-white shadow transition ${
          ready ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-300"}`}
      >
        {ctl.reading > 0 ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}{goLabel}
      </button>

      {/* NÂNG CAO */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-slate-700" onClick={() => setAdv(!adv)}>
          <Settings2 size={18} className="shrink-0" /><span className="shrink-0 whitespace-nowrap">Nâng cao</span>
          <span className="min-w-0 truncate text-xs font-normal text-slate-500">mẫu phiếu, mức soát, bỏ soát SBD, số câu từng phần</span>
          <ChevronDown size={18} className={`ml-auto shrink-0 transition ${adv ? "rotate-180" : ""}`} />
        </button>
        {adv && (
          <div className="space-y-4 border-t border-slate-100 px-4 py-3 text-sm">
            <label className="block">
              <span className="text-slate-600">Mẫu phiếu của lô</span>
              <select value={TEMPLATE_INFO.some((t) => t.id === s.tpl_mode) || s.tpl_mode === "*" ? s.tpl_mode : ""}
                onChange={(e) => ctl.mutate((s) => setTplMode(s, e.target.value))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-2 py-2">
                <option value="">{!s.tpl_mode && s.tpl_auto ? `Tự nhận ở phiếu đầu (đã khoá: ${tplTitle(s.tpl_auto)})` : "Tự nhận ở phiếu đầu rồi khoá (nên dùng)"}</option>
                {TEMPLATE_INFO.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                <option value="*">Thử mọi mẫu (lô trộn nhiều loại phiếu)</option>
              </select>
              <span className="mt-1 block text-xs text-slate-500">Mỗi lô chỉ 1 mẫu phiếu: phiếu khác mẫu không tự đổi mẫu mà báo ở Cần xem. Đổi mẫu chỉ áp dụng cho phiếu chụp sau.</span>
            </label>
            <div>
              <span className="text-slate-600">Mức soát (độ nhạy)</span>
              <div className="mt-1 inline-flex overflow-hidden rounded-full border border-slate-300">
                {SOAT_TEN.map((t, i) => (
                  <button key={t} onClick={() => { ctl.mutate((s) => { s.soat = i; }); try { localStorage.setItem("cham-bai:soat", String(i)); } catch { /* bỏ qua */ } }}
                    className={`px-4 py-1.5 ${(s.soat ?? 2) === i ? "bg-emerald-600 text-white" : "bg-white text-slate-600"}`}>{t}</button>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">{SOAT_MO_TA[s.soat ?? 2]}</p>
            </div>
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={!!s.skip_sbd} onChange={onToggleSkip} className="mt-0.5 h-4 w-4 accent-emerald-600" />
              <span><span className="text-slate-700">Bỏ qua soát SBD</span>
                <span className="block text-xs text-slate-500">Chấm bằng điện thoại cá nhân, học sinh không cần tô SBD: chỉ soát mã đề.</span></span>
            </label>
            <details className="rounded-lg bg-slate-50 p-3">
              <summary className="cursor-pointer text-slate-700">Số câu / điểm cả phần (đề không theo cấu trúc Bộ)</summary>
              <table className="mt-2 text-sm">
                <thead><tr className="text-left text-xs text-slate-500"><th className="pr-3">Phần</th><th className="pr-3">Số câu chấm</th><th>Điểm cả phần</th></tr></thead>
                <tbody>
                  {(["I", "II", "III"] as const).map((p, i) => (
                    <tr key={p}>
                      <td className="py-1 pr-3 font-medium">{p}</td>
                      <td className="py-1 pr-3">{numIn(s.scale.n[i], (x) => setScale((sc) => { sc.n[i] = x == null ? null : Math.round(x); }), "theo ĐA", "w-20")}</td>
                      <td className="py-1">{numIn(s.scale.t[i], (x) => setScale((sc) => { sc.t[i] = x; }), "tự tính", "w-20")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-500">Ví dụ đề Bộ 12-4-6 in trên phiếu 40-8-6: số câu 12 / 4 / 6. Để trống = theo đáp án.</p>
            </details>
            <div className="flex flex-wrap gap-2">
              <Btn tone="ghost" onClick={() => qrIn.current?.click()}><ImageIcon size={16} />Đáp án từ ảnh có QR</Btn>
              <a className="self-center text-xs text-emerald-700 underline" href="/omr/Mau_dap_an.xlsx" download>File đáp án mẫu</a>
            </div>
          </div>
        )}
      </section>

      <Modal open={paste} onClose={() => setPaste(false)} title="Dán đáp án">
        <div className="space-y-3 p-4">
          <p className="text-sm text-slate-600">Dán nguyên văn phần “ĐÁP ÁN” từ web đảo đề (Mã 101: / Phần I: 1D 2C… ) hoặc chuỗi QR.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10}
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            placeholder={"ĐÁP ÁN - 4 MÃ ĐỀ\n\nMã 101:\nPhần I: 1D 2C 3D …\nPhần II: 1SĐSĐ …\nPhần III: 1=2 2=96 …"} />
          <div className="flex justify-end gap-2">
            <Btn onClick={() => setPaste(false)}>Huỷ</Btn>
            <Btn tone="primary" disabled={!text.trim()} onClick={() => { if (fromText(text, "Dán từ đảo đề")) { setPaste(false); setText(""); } }}>Nạp đáp án</Btn>
          </div>
        </div>
      </Modal>

      <Modal open={view} onClose={() => setView(false)} title={`Đáp án · ${mades.length} mã đề`}>
        <ul className="divide-y divide-slate-100 px-4 pt-2">
          {mades.map((m) => (
            <li key={m} className="flex items-center gap-2 py-2 text-sm">
              <span className="font-semibold">Mã {m}</span>
              <span className="text-xs text-slate-500">{keyCount(s.keys[m])} câu · {s.key_source[m] ?? ""}</span>
              <span className="ml-auto" />
              <Btn tone="ghost" onClick={() => { setView(false); setManual(m); }} aria-label={`Sửa mã ${m}`}><PencilLine size={16} /></Btn>
              <Btn tone="ghost" aria-label={`Xoá mã ${m}`} onClick={() => {
                if (!confirm(`Xoá đáp án mã đề ${m}?`)) return;
                ctl.mutate((s) => { delete s.keys[m]; delete s.key_source[m]; s.graded = false; });
              }}><Trash2 size={16} /></Btn>
            </li>
          ))}
        </ul>
        <details className="px-4 pb-2"><summary className="cursor-pointer text-xs text-slate-500">Xem dạng chữ</summary>
          <pre className="whitespace-pre-wrap py-2 font-mono text-xs leading-relaxed">{encodeKeysText(s.keys)}</pre>
        </details>
        <p className="px-4 pb-4 text-xs text-slate-500">Tổng: {mades.reduce((a, m) => a + keyCount(s.keys[m]), 0)} câu. Nguồn: {[...new Set(Object.values(s.key_source))].join(", ")}</p>
      </Modal>

      {manual !== false && <ManualKeyModal
        open onClose={() => setManual(false)} keys={s.keys} editMade={typeof manual === "string" ? manual : undefined}
        onSave={(made, key) => ctl.mutate((s) => {
          s.keys[made] = key;
          s.key_source[made] = "Nhập tay";
          s.key_errors = s.key_errors.filter((e) => !e.startsWith(`Mã đề ${made} `));
          s.graded = false;
        })}
      />}

      {qr && <QrScan onClose={() => setQr(false)} onText={(t) => { setQr(false); fromText(t, "QR"); }} />}
      {cam && <CameraScan ctl={ctl} onClose={() => setCam(false)} />}
    </div>
  );
}
