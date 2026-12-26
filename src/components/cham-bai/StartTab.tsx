"use client";
// ① Đáp án (bản web gọn): thang điểm ở trên, 2 nút to Quét QR / File Excel, "Cách khác…" (nhập tay, dán, ảnh QR);
// Nâng cao: danh sách lớp, soát số báo danh (mặc định không soát), chọn mẫu phiếu (mặc định tự nhận rồi khoá), nhập toạ độ phiếu. Mức soát cố định "Vừa".
import { ArrowRight, ChevronDown, ClipboardPaste, Eye, FileJson, FileSpreadsheet, ImageIcon, PencilLine, QrCode, Settings2, Trash2, Users } from "lucide-react";
import { useRef, useState } from "react";
import { type Ctl } from "@/lib/omr/controller";
import {
  type CustomTpl, addCustomTemplates, allTemplateInfo, customTemplates, omr, parseCustomTemplates, removeCustomTemplate, tplFamily, tplTitle,
} from "@/lib/omr/engine";
import { decodeKeysText, encodeKeysText, keyCount, loadKeys, loadStudents, mergeKeys } from "@/lib/omr/keys";
import { configWarnings, maxScore, setTplMode, type Scale, type Session } from "@/lib/omr/session";
import { QrScan } from "./CameraScan";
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

/** Dải THANG ĐIỂM (giữ ở màn hình chính). */
export function ScaleBar({ ctl }: { ctl: Ctl }) {
  const s = ctl.s!;
  const setScale = (fn: (sc: Scale) => void) => ctl.mutate((s) => { fn(s.scale); s.graded = false; });
  const mx = [...new Set(Object.keys(s.keys).map((m) => maxScore(s, m)))];
  const warns = configWarnings(s);
  const numIn = (v: number | null, on: (x: number | null) => void, ph: string) => (
    <input type="number" inputMode="decimal" step="any" min={0} value={v ?? ""} placeholder={ph}
      onChange={(e) => on(e.target.value === "" ? null : Number(e.target.value))}
      className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
  );
  return (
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
  );
}

export function StartTab({ ctl, onGo, onToggleSkip }: { ctl: Ctl; onGo: (step: number) => void; onToggleSkip: () => void }) {
  const s = ctl.s!;
  const fileIn = useRef<HTMLInputElement>(null);
  const qrIn = useRef<HTMLInputElement>(null);
  const classIn = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [qr, setQr] = useState(false);
  const [view, setView] = useState(false);
  const [manual, setManual] = useState<false | true | string>(false);   // true = nhập mới, string = sửa mã đề
  const [more, setMore] = useState(false);
  const [adv, setAdv] = useState(false);
  const tplIn = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState<CustomTpl[]>(() => (typeof window === "undefined" ? [] : customTemplates()));
  const [tplBusy, setTplBusy] = useState(false);
  const onTplFiles = async (fl: FileList | null) => {
    if (!fl?.length) return;
    setTplBusy(true);
    try {
      const files = await Promise.all([...fl].map(async (f) => ({ name: f.name, bytes: await readBytes(f) })));
      const { added, bad } = await addCustomTemplates(parseCustomTemplates(files));
      if (added.length) toast(`Đã thêm mẫu: ${added.join("; ")}`);
      if (bad.length) toast(`Lõi chấm không nạp được: ${bad.join("; ")} (file toạ độ lỗi)`, true);
    } catch (e) { toast((e as Error).message, true); }
    setCustom(customTemplates());
    setTplBusy(false);
  };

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
  const onClass = async (f: File | undefined) => {
    if (!f) return;
    const st = await loadStudents(f.name, await readBytes(f));
    if (!Object.keys(st).length) { toast("Không thấy cột SBD trong file", true); return; }
    ctl.mutate((s) => { s.students = st; s.class_file = f.name; });
    toast(`Đã nạp ${Object.keys(st).length} học sinh`);
  };

  const mades = Object.keys(s.keys).sort();
  return (
    <div className="space-y-3">
      <ScaleBar ctl={ctl} />

      <section className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${mades.length ? "border-emerald-300" : "border-slate-200"}`}>
        <h2 className="mb-2 text-base font-bold tracking-wide text-slate-800">ĐÁP ÁN</h2>
        {mades.length ? (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {mades.slice(0, 10).map((m) => <Badge key={m} tone="green">{m}</Badge>)}
            {mades.length > 10 && <span className="text-xs text-slate-500">+{mades.length - 10}</span>}
            <span className="text-xs text-slate-500">{mades.length} mã đề</span>
            <span className="ml-auto flex gap-1">
              <Btn tone="ghost" onClick={() => setView(true)}><Eye size={16} />Xem / sửa</Btn>
              <Btn tone="ghost" aria-label="Xoá đáp án" onClick={() => { if (confirm("Xoá toàn bộ đáp án đã nạp?")) ctl.mutate((s) => { s.keys = {}; s.key_source = {}; s.key_errors = []; s.graded = false; }); }}>
                <Trash2 size={16} />
              </Btn>
            </span>
          </div>
        ) : <p className="mb-3 text-sm text-slate-500">Chưa có đáp án</p>}
        {s.key_errors.length > 0 && (
          <ul className="mb-3 list-disc space-y-0.5 rounded-lg bg-red-50 py-2 pl-6 pr-3 text-xs text-red-700">
            {s.key_errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="primary" className="py-4 text-base" onClick={() => fileIn.current?.click()}><FileSpreadsheet size={20} />File Excel</Btn>
          <Btn tone="soft" className="py-4 text-base" onClick={() => setQr(true)}><QrCode size={20} />Quét QR đáp án</Btn>
        </div>
        <button className="mt-2 flex items-center gap-1 text-sm text-slate-600" onClick={() => setMore(!more)}>
          Cách khác… <ChevronDown size={16} className={`transition ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Btn onClick={() => setManual(true)}><PencilLine size={16} />Nhập tay</Btn>
            <Btn onClick={() => setPaste(true)}><ClipboardPaste size={16} />Dán</Btn>
            <Btn onClick={() => qrIn.current?.click()}><ImageIcon size={16} />Ảnh có QR</Btn>
          </div>
        )}
        <input ref={fileIn} type="file" accept=".xlsx,.xlsm,.csv" multiple hidden onChange={(e) => { onKeyFiles(e.target.files); e.target.value = ""; }} />
        <input ref={qrIn} type="file" accept="image/*" hidden onChange={(e) => { onQrImage(e.target.files?.[0]); e.target.value = ""; }} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-slate-700" onClick={() => setAdv(!adv)}>
          <Settings2 size={18} className="shrink-0" /><span className="shrink-0 whitespace-nowrap">Nâng cao</span>
          <span className="min-w-0 truncate text-xs font-normal text-slate-500">danh sách lớp, soát số báo danh, chọn mẫu phiếu, nhập toạ độ</span>
          <ChevronDown size={18} className={`ml-auto shrink-0 transition ${adv ? "rotate-180" : ""}`} />
        </button>
        {adv && (
          <div className="space-y-4 border-t border-slate-100 px-4 py-3 text-sm">
            <div>
              <span className="text-slate-600">Danh sách lớp (ghép họ tên theo SBD)</span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Btn onClick={() => classIn.current?.click()}><Users size={16} />Chọn file</Btn>
                {s.class_file ? (
                  <>
                    <span className="text-slate-600">{s.class_file} · {Object.keys(s.students).length} HS</span>
                    <Btn tone="ghost" onClick={() => ctl.mutate((s) => { s.students = {}; s.class_file = null; })}><Trash2 size={16} /></Btn>
                  </>
                ) : <a className="text-xs text-emerald-700 underline" href="/omr/Mau_danh_sach_lop.xlsx" download>File mẫu</a>}
              </div>
              <input ref={classIn} type="file" accept=".xlsx,.xlsm,.csv" hidden onChange={(e) => { onClass(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={!s.skip_sbd} onChange={onToggleSkip} className="mt-0.5 h-4 w-4 accent-emerald-600" />
              <span><span className="text-slate-700">Soát số báo danh</span>
                <span className="block text-xs text-slate-500">Mặc định không soát: chỉ soát mã đề. Tích vào để máy hỏi khi SBD tô thiếu / tô 2 ô / trùng / ngoài danh sách lớp.</span></span>
            </label>
            <label className="block">
              <span className="text-slate-600">Mẫu phiếu</span>
              <select value={s.tpl_mode ?? ""} onChange={(e) => { const v = e.target.value; ctl.mutate((s) => setTplMode(s, v)); }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
                <option value="">Tự nhận ở phiếu đầu rồi khoá (mặc định)</option>
                <option value="*">Thử mọi mẫu (lô trộn nhiều loại phiếu)</option>
                {allTemplateInfo().map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <span className="mt-1 block text-xs text-slate-500">Chọn đúng mẫu thì máy chỉ dò theo mẫu đó: nhận phiếu nhanh hơn, không nhầm sang mẫu gần giống.</span>
            </label>
            <div>
              <span className="text-slate-600">Mẫu phiếu tự thêm (file toạ độ <code>*_toado.json</code> tạo bằng “Định phiếu” của TN19)</span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Btn onClick={() => tplIn.current?.click()} disabled={tplBusy}><FileJson size={16} />{tplBusy ? "Đang nạp…" : "Nhập toạ độ phiếu"}</Btn>
                <span className="text-xs text-slate-500">chọn file .json (kèm ảnh *_ref.png nếu có)</span>
              </div>
              <input ref={tplIn} type="file" accept=".json,.png,application/json,image/png" multiple hidden
                onChange={(e) => { onTplFiles(e.target.files); e.target.value = ""; }} />
              {custom.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {custom.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 text-slate-700">
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <Btn tone="ghost" aria-label={`Xoá mẫu ${t.name}`} onClick={() => {
                        if (confirm(`Xoá mẫu “${t.name}” khỏi máy này?`)) { removeCustomTemplate(t.id); setCustom(customTemplates()); }
                      }}><Trash2 size={16} /></Btn>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-xs text-slate-500">Mẫu lưu trong trình duyệt của máy này; máy khác cần nhập lại.</p>
            </div>
            <a className="block text-xs text-emerald-700 underline" href="/omr/Mau_dap_an.xlsx" download>File đáp án mẫu (Excel)</a>
          </div>
        )}
      </section>

      <button onClick={() => onGo(1)}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-lg font-extrabold tracking-wide text-white shadow transition ${
          mades.length ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-400 hover:bg-slate-500"}`}>
        Tiếp: CHẤM PHIẾU <ArrowRight />
      </button>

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
    </div>
  );
}
