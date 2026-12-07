'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useSchoolYear } from '@/components/school-year'
import { PageHeader, BTN_PRIMARY, BTN_ICON } from '@/components/ui/page'
import * as XLSX from 'xlsx'
import { BookOpen, RefreshCw, Upload, Trash2, Save, Eye, X, FilePlus, Download } from 'lucide-react'

interface CurriculumTemplate {
  id: string
  title: string
  subject: string
  grade: number
  total_lessons: number
}

interface CurriculumItem {
  id: string
  lesson_order: number
  lesson_name: string
}

interface ClassItem {
  id: string
  code: string
  subject: string
  grade: number
}

// Đoán môn và khối từ tên file PPCT.
// - Môn: ưu tiên GDĐP/HĐTN, sau đó khớp với các môn đã có trong danh sách lớp (kể cả môn tự đặt), mặc định Toán.
// - Khối: tìm số 10-12 đứng riêng, hoặc "lớp/khối/k" + số 1-9. Không tìm thấy thì mặc định 12.
const parseMetadataFromTitle = (title: string, knownSubjects: string[]) => {
  const titleLower = title.toLowerCase()

  let subject = 'Toán'
  if (titleLower.includes('gddp')) {
    subject = 'GDĐP'
  } else if (titleLower.includes('hdtn')) {
    subject = 'HĐTN'
  } else {
    // So khớp theo CỤM từ để nhận được cả môn nhiều chữ ("Vật lí", "Ngữ văn", "Tiếng Anh"...).
    // Trước đây tách từng chữ đơn nên môn 2 chữ không bao giờ khớp và bị gán thành "Toán".
    const toWords = (x: string) =>
      x.normalize('NFC').toLowerCase().split(/[^a-z0-9à-ỹđ]+/).filter(Boolean).join(' ')
    const titleWords = ` ${toWords(title)} `
    const hit = [...knownSubjects]
      .filter((s) => s.trim().length >= 2)
      .sort((a, b) => b.length - a.length) // ưu tiên tên dài hơn ("Tin học" trước "Tin")
      .find((s) => titleWords.includes(` ${toWords(s)} `))
    if (hit) subject = hit
  }

  let grade = 12
  const m1012 = titleLower.match(/(?:^|[^0-9])(1[0-2])(?![0-9])/)
  const mLow = titleLower.match(/(?:lớp|lop|khối|khoi|k)\s*([1-9])(?![0-9])/)
  if (m1012) grade = parseInt(m1012[1], 10)
  else if (mLow) grade = parseInt(mLow[1], 10)

  return { subject, grade }
}

// Đọc ô "Tiết theo PPCT": "5" -> [5]; "1-3" -> [1,2,3]; "1, 5" -> [1,5]; "1-2, 4" -> [1,2,4].
// Bỏ qua giá trị vô lý (số năm, dải quá dài) để không sinh ra hàng nghìn tiết.
const MAX_LESSON = 400
const MAX_SPAN = 60
const parseLessonRange = (raw: string): number[] => {
  const out = new Set<number>()
  for (const part of raw.split(',')) {
    const nums = part.match(/\d+/g)
    if (!nums) continue
    const a = parseInt(nums[0], 10)
    const b = parseInt(nums[nums.length - 1], 10)
    if (a < 1 || b > MAX_LESSON || b < a || b - a > MAX_SPAN) continue
    for (let n = a; n <= b; n++) out.add(n)
  }
  return [...out].sort((x, y) => x - y)
}

// Đọc 1 file Excel PPCT -> danh sách tiết.
// startOrder: dòng không ghi số tiết sẽ được đánh số tiếp sau startOrder (dùng khi bổ sung vào khung đã có).
const parseCurriculumFile = async (file: File, startOrder = 0) => {
  const data = await file.arrayBuffer()
  const workbook = XLSX.read(data, { type: 'array' })
  const worksheet = workbook.Sheets[workbook.SheetNames[0]]
  const jsonData = XLSX.utils.sheet_to_json<any>(worksheet, { header: 1 })

  const title = file.name.replace(/\.[^/.]+$/, '')
  const itemsMap = new Map<number, string>()
  let maxLessonOrder = 0
  let autoOrder = startOrder

  for (let r = 0; r < jsonData.length; r++) {
    const row = jsonData[r]
    if (!row || row.length === 0) continue

    let rangeRaw = ''
    let lessonName = ''

    // Quét từng cột để tìm dải tiết và tên bài học
    for (let c = 0; c < row.length; c++) {
      const cellVal = row[c] !== undefined && row[c] !== null ? String(row[c]).trim() : ''
      if (!cellVal) continue

      if (/^[\d,\-\s–]+$/.test(cellVal)) {
        // Chỉ nhận là "dải tiết" nếu đọc ra được số tiết hợp lý (loại số năm "2026", ô trống...)
        if (parseLessonRange(cellVal).length > 0) rangeRaw = cellVal
      } else {
        const upper = cellVal.toUpperCase()
        if (
          !upper.includes('TIẾT THEO') &&
          !upper.includes('TÊN BÀI') &&
          !upper.includes('NỘI DUNG') &&
          !upper.includes('LĨNH VỰC') &&
          !upper.includes('---') &&
          cellVal.length > 2
        ) {
          if (!lessonName) lessonName = cellVal
        }
      }
    }

    if (!lessonName) continue

    if (!rangeRaw) {
      autoOrder = Math.max(autoOrder, maxLessonOrder) + 1
      if (autoOrder > maxLessonOrder) maxLessonOrder = autoOrder
      itemsMap.set(autoOrder, lessonName)
      continue
    }

    for (const pNum of parseLessonRange(rangeRaw)) {
      if (pNum > maxLessonOrder) maxLessonOrder = pNum
      itemsMap.set(pNum, lessonName)
    }
  }

  const finalItems: { lesson_order: number; lesson_name: string }[] = []
  itemsMap.forEach((name, order) => finalItems.push({ lesson_order: order, lesson_name: name }))
  finalItems.sort((a, b) => a.lesson_order - b.lesson_order)
  return { title, finalItems, maxLessonOrder }
}

export default function CurriculumPage() {
  const supabase = createClient()
  // Khung PPCT dùng chung cho mọi năm học; việc GÁN khung cho lớp thì lưu riêng theo từng năm học
  const { year } = useSchoolYear()
  const yearId = year.id
  const [templates, setTemplates] = useState<CurriculumTemplate[]>([])
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [classMappings, setClassMappings] = useState<{ template_id: string; class_id: string }[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')

  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  // State cho Popup Xem chi tiết bảng phân phối chương trình
  const [viewingTemplate, setViewingTemplate] = useState<CurriculumTemplate | null>(null)
  const [curriculumItems, setCurriculumItems] = useState<CurriculumItem[]>([])
  const [loadingItems, setLoadingItems] = useState(false)

  const loadData = async () => {
    setLoading(true)

    const { data: tData } = await supabase.from('curriculum_templates').select('*')
    if (tData) {
      // Xếp theo khối (10 -> 11 -> 12), rồi theo môn, rồi theo tên khung
      const sortedTpl = [...(tData as CurriculumTemplate[])].sort(
        (a, b) =>
          (Number(a.grade) || 0) - (Number(b.grade) || 0) ||
          String(a.subject || '').localeCompare(String(b.subject || ''), 'vi') ||
          String(a.title || '').localeCompare(String(b.title || ''), 'vi', { numeric: true })
      )
      setTemplates(sortedTpl)
      if (sortedTpl.length > 0 && !selectedTemplateId) {
        setSelectedTemplateId(sortedTpl[0].id)
      } else if (tData.length === 0) {
        setSelectedTemplateId('')
      }
    }

    // Lấy thẳng toàn bộ lớp của người dùng (RLS đã lọc theo tài khoản).
    // Cách cũ lấy id từ TKB rồi dùng .in(...) nhưng cuối cùng vẫn gộp tất cả lớp, nên rút gọn lại.
    const { data: cData } = await supabase.from('classes').select('id, code, subject, grade')

    const classMap = new Map<string, ClassItem>()
    if (cData && cData.length > 0) {
      cData.forEach((c: any) => {
        const code = (c.code || '').trim().toUpperCase()
        const subject = (c.subject || 'Toán').trim()

        if (code) {
          classMap.set(c.id, {
            id: c.id,
            code: code,
            subject: subject,
            grade: c.grade || 10,
          })
        }
      })
    }

    const classList = Array.from(classMap.values()).sort((a, b) => a.code.localeCompare(b.code))
    setClasses(classList)

    const { data: mapData } = await supabase
      .from('class_curriculums')
      .select('template_id, class_id')
      .eq('school_year', yearId)
    if (mapData) {
      setClassMappings(mapData)
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearId])

  useEffect(() => {
    if (selectedTemplateId) {
      const assignedIds = classMappings
        .filter((m) => m.template_id === selectedTemplateId)
        .map((m) => m.class_id)
      setSelectedClassIds(assignedIds)
    }
  }, [selectedTemplateId, classMappings])

  const handleOpenViewModal = async (tpl: CurriculumTemplate, e: React.MouseEvent) => {
    e.stopPropagation()
    setViewingTemplate(tpl)
    setLoadingItems(true)

    const { data } = await supabase
      .from('curriculum_items')
      .select('*')
      .eq('template_id', tpl.id)
      .order('lesson_order', { ascending: true })

    if (data) {
      setCurriculumItems(data)
    } else {
      setCurriculumItems([])
    }
    setLoadingItems(false)
  }

  // BỘ ĐỌC EXCEL HOÀN THIỆN: Dùng upsert chống trùng khóa và quét đa tầng chuẩn xác 100%
  const handleUploadCurriculumExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setLoading(true)
    try {
      let successCount = 0
      const failed: string[] = []

      // Các môn đã có (kể cả môn người dùng tự đặt) để đoán môn từ tên file
      const knownSubjects = Array.from(new Set(classes.map((c) => c.subject)))

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        const { title, finalItems, maxLessonOrder } = await parseCurriculumFile(file)

        if (finalItems.length === 0) continue

        const totalLessons = maxLessonOrder > 0 ? maxLessonOrder : finalItems.length

        const { subject, grade } = parseMetadataFromTitle(title, knownSubjects)

        // Khung trùng tên đã có thì CẬP NHẬT TẠI CHỖ (giữ nguyên id -> các lớp đang gán vẫn giữ),
        // thay vì xóa trước rồi tạo lại như cũ: nếu lỗi giữa chừng thì khung cũ không bị mất.
        const { data: existingRows } = await supabase
          .from('curriculum_templates')
          .select('id')
          .eq('title', title)
          .limit(1)
        const existingTpl = existingRows && existingRows.length > 0 ? existingRows[0] : null

        let templateId: string
        if (existingTpl) {
          const { error: updErr } = await supabase
            .from('curriculum_templates')
            .update({ subject, grade, total_lessons: totalLessons })
            .eq('id', existingTpl.id)
          if (updErr) {
            failed.push(`${file.name}: ${updErr.message}`)
            continue
          }
          templateId = existingTpl.id
        } else {
          const { data: newTpl, error: tplErr } = await supabase
            .from('curriculum_templates')
            .insert({
              title,
              subject,
              grade,
              total_lessons: totalLessons,
            })
            .select('id')
            .single()

          if (tplErr || !newTpl) {
            failed.push(`${file.name}: ${tplErr?.message || 'không tạo được khung'}`)
            continue
          }
          templateId = newTpl.id
        }

        const itemsWithId = finalItems.map((item) => ({
          template_id: templateId,
          lesson_order: item.lesson_order,
          lesson_name: item.lesson_name,
        }))

        const { error: insertErr } = await supabase
          .from('curriculum_items')
          .upsert(itemsWithId, { onConflict: 'template_id, lesson_order' })

        if (insertErr) {
          failed.push(`${file.name}: ${insertErr.message}`)
          continue
        }

        // Bỏ các tiết cũ không còn trong file mới (chỉ làm sau khi đã ghi xong bản mới)
        if (existingTpl) {
          const keepOrders = itemsWithId.map((i) => i.lesson_order)
          await supabase
            .from('curriculum_items')
            .delete()
            .eq('template_id', templateId)
            .not('lesson_order', 'in', `(${keepOrders.join(',')})`)
        }

        successCount++
      }

      let msg = `Đã tải lên thành công ${successCount} / ${files.length} khung PPCT.`
      if (failed.length > 0) msg += `\n\nKhông lưu được:\n${failed.join('\n')}`
      alert(msg)
      loadData()
    } catch (err: any) {
      alert('Lỗi tải file PPCT: ' + err.message)
    } finally {
      setLoading(false)
      const fileInput = document.getElementById('ppct-upload') as HTMLInputElement
      if (fileInput) fileInput.value = ''
    }
  }

  // BỔ SUNG PPCT vào khung đã có (VD: mỗi tháng tải thêm file của tháng đó).
  // Chỉ ghi thêm / ghi đè các tiết có trong file, KHÔNG xóa tiết cũ, giữ nguyên các lớp đang gán.
  const [appendTarget, setAppendTarget] = useState<CurriculumTemplate | null>(null)

  const handleClickAppend = (tpl: CurriculumTemplate, e: React.MouseEvent) => {
    e.stopPropagation()
    setAppendTarget(tpl)
    const input = document.getElementById('ppct-append') as HTMLInputElement | null
    input?.click()
  }

  const handleAppendExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const tpl = appendTarget
    const files = e.target.files
    if (!tpl || !files || files.length === 0) return

    setLoading(true)
    try {
      // Các tiết đang có trong khung
      const { data: existing, error: exErr } = await supabase
        .from('curriculum_items')
        .select('lesson_order, lesson_name')
        .eq('template_id', tpl.id)
      if (exErr) throw exErr
      const existingByOrder = new Map<number, string>()
      ;(existing || []).forEach((i: any) => existingByOrder.set(Number(i.lesson_order), String(i.lesson_name || '')))
      let currentMax = Math.max(0, ...existingByOrder.keys())

      // Gộp tất cả file chọn (có thể chọn nhiều tháng một lúc, theo thứ tự tên file).
      // Tiết trong file luôn được ĐÁNH SỐ NỐI TIẾP sau tiết cuối của khung, dù file ghi số gì
      // (kể cả đánh lại từ 1). Giữ nguyên khoảng cách số tiết trong file (VD: dải "1-2" vẫn là 2 tiết).
      // Tiết cũ KHÔNG bao giờ bị ghi đè.
      const startMax = currentMax
      const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
      const merged = new Map<number, string>()
      for (const file of sorted) {
        const { finalItems } = await parseCurriculumFile(file)
        if (finalItems.length === 0) continue
        const shift = currentMax - (finalItems[0].lesson_order - 1)
        finalItems.forEach((it) => {
          const order = it.lesson_order + shift
          merged.set(order, it.lesson_name)
          if (order > currentMax) currentMax = order
        })
      }

      if (merged.size === 0) {
        alert('Không đọc được tiết nào trong file. Kiểm tra lại cột "Tiết theo PPCT" và "Tên bài".')
        return
      }

      const orders = [...merged.keys()].sort((a, b) => a - b).filter((o) => !existingByOrder.has(o))
      const ask =
        `Bổ sung vào khung "${tpl.title}":\n` +
        `• Khung đang có: ${startMax} tiết\n` +
        `• Thêm ${orders.length} tiết mới, đánh số nối tiếp: tiết ${orders[0]} → ${orders[orders.length - 1]}\n\n` +
        `Các tiết cũ và các lớp đang gán được giữ nguyên. Tiếp tục?`
      if (!confirm(ask)) return

      const rows = orders.map((o) => ({ template_id: tpl.id, lesson_order: o, lesson_name: merged.get(o)! }))
      const { error: upErr } = await supabase
        .from('curriculum_items')
        .insert(rows)
      if (upErr) throw upErr

      const newTotal = Math.max(Number(tpl.total_lessons) || 0, currentMax)
      if (newTotal !== tpl.total_lessons) {
        const { error: tErr } = await supabase
          .from('curriculum_templates')
          .update({ total_lessons: newTotal })
          .eq('id', tpl.id)
        if (tErr) throw tErr
      }

      alert(`Đã bổ sung ${orders.length} tiết mới (tiết ${orders[0]} → ${orders[orders.length - 1]}). Khung hiện có ${newTotal} tiết.`)
      loadData()
    } catch (err: any) {
      alert('Lỗi bổ sung PPCT: ' + err.message)
    } finally {
      setLoading(false)
      setAppendTarget(null)
      const input = document.getElementById('ppct-append') as HTMLInputElement | null
      if (input) input.value = ''
    }
  }

  // TẢI VỀ khung PPCT ra Excel để đối chiếu (gộp các tiết liên tiếp cùng tên bài thành dải "1-3").
  // File tải về có thể tải lên lại bằng nút "Tải PPCT (Excel)".
  const handleDownloadTemplate = async (tpl: CurriculumTemplate, e: React.MouseEvent) => {
    e.stopPropagation()
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('curriculum_items')
        .select('lesson_order, lesson_name')
        .eq('template_id', tpl.id)
        .order('lesson_order', { ascending: true })
      if (error) throw error
      const items = (data || []) as { lesson_order: number; lesson_name: string }[]
      if (items.length === 0) {
        alert('Khung này chưa có tiết nào.')
        return
      }

      const rows: string[][] = [['Tiết theo PPCT', 'Tên bài / Nội dung']]
      let i = 0
      while (i < items.length) {
        let j = i
        while (
          j + 1 < items.length &&
          items[j + 1].lesson_name === items[i].lesson_name &&
          Number(items[j + 1].lesson_order) === Number(items[j].lesson_order) + 1
        ) j++
        const a = Number(items[i].lesson_order)
        const b = Number(items[j].lesson_order)
        rows.push([a === b ? String(a) : `${a}-${b}`, items[i].lesson_name])
        i = j + 1
      }

      const ws = XLSX.utils.aoa_to_sheet(rows)
      ws['!cols'] = [{ wch: 16 }, { wch: 80 }]
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'PPCT')
      const safeName = tpl.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'PPCT'
      XLSX.writeFile(wb, `${safeName}.xlsx`)
    } catch (err: any) {
      alert('Lỗi tải về PPCT: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // Đổi khối của khung PPCT (sửa khung bị đoán sai khối khi tải lên)
  const handleChangeGrade = async (tpl: CurriculumTemplate, grade: number) => {
    if (!grade || grade === Number(tpl.grade)) return
    setLoading(true)
    try {
      const { error } = await supabase.from('curriculum_templates').update({ grade }).eq('id', tpl.id)
      if (error) throw error
      await loadData()
    } catch (err: any) {
      alert('Lỗi đổi khối: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteTemplate = async (templateId: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm(`Bạn có chắc chắn muốn xóa khung PPCT "${title}" không?`)) return

    setLoading(true)
    try {
      await supabase.from('curriculum_items').delete().eq('template_id', templateId)
      await supabase.from('class_curriculums').delete().eq('template_id', templateId)
      const { error } = await supabase.from('curriculum_templates').delete().eq('id', templateId)

      if (error) throw error

      alert('Đã xóa khung PPCT thành công!')
      loadData()
    } catch (err: any) {
      alert('Lỗi khi xóa khung PPCT: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleToggleClassSelection = (classId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    )
  }

  const handleApplyMappings = async () => {
    if (!selectedTemplateId) {
      alert('Vui lòng chọn khung PPCT trước!')
      return
    }

    setLoading(true)
    try {
      const { error: delErr } = await supabase
        .from('class_curriculums')
        .delete()
        .eq('template_id', selectedTemplateId)
        .eq('school_year', yearId)
      if (delErr) throw delErr

      if (selectedClassIds.length > 0) {
        const newInserts = selectedClassIds.map((classId) => ({
          class_id: classId,
          template_id: selectedTemplateId,
          school_year: yearId,
        }))

        const { error } = await supabase.from('class_curriculums').insert(newInserts)
        if (error) throw error
      }

      alert(`Đã áp dụng khung PPCT cho các lớp trong năm học ${yearId}!`)
      loadData()
    } catch (err: any) {
      alert('Lỗi khi áp dụng PPCT: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId)

  // Các khối thực sự có trong dữ liệu (không còn cố định 10, 11, 12)
  const gradeLevels = Array.from(new Set(classes.map((c) => c.grade))).sort((a, b) => a - b)

  // Tên hiển thị của lớp: nếu trùng mã lớp (VD 2 lớp 12SỬ khác môn) thì kèm môn cho dễ phân biệt
  const codeCount = new Map<string, number>()
  classes.forEach((c) => codeCount.set(c.code, (codeCount.get(c.code) || 0) + 1))
  const classLabel = (c: ClassItem) => ((codeCount.get(c.code) || 0) > 1 ? `${c.code} (${c.subject})` : c.code)

  // Các lớp đang áp dụng một khung (theo dữ liệu ĐÃ LƯU của năm học đang chọn)
  const classesOfTemplate = (tplId: string) =>
    classMappings
      .filter((m) => m.template_id === tplId)
      .map((m) => classes.find((c) => c.id === m.class_id))
      .filter(Boolean)
      .sort((a, b) => a!.code.localeCompare(b!.code, 'vi', { numeric: true })) as ClassItem[]
  const activeClasses = selectedTemplateId ? classesOfTemplate(selectedTemplateId) : []

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      <PageHeader
        title="Phân phối chương trình"
        subtitle={`Tải khung PPCT từ Excel (dùng chung cho mọi năm), rồi gán khung cho từng lớp của năm học ${yearId}. PPCT theo tháng: bấm "Bổ sung" trên khung để ghép thêm tiết, không cần xóa.`}
        actions={
          <>
            <label className={BTN_PRIMARY}>
              <Upload className="w-4 h-4" />
              <span>Tải PPCT (Excel)</span>
              <input id="ppct-upload" type="file" accept=".xlsx, .xls" multiple onChange={handleUploadCurriculumExcel} className="hidden" />
            </label>
            <input id="ppct-append" type="file" accept=".xlsx, .xls" multiple onChange={handleAppendExcel} className="hidden" />
            <button onClick={loadData} disabled={loading} title="Tải lại" className={BTN_ICON}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Các khung PPCT đã có ({templates.length})</span>
          </h2>

          <div className="space-y-2">
            {templates.length === 0 ? (
              <div className="p-6 text-center text-slate-400 text-xs">Chưa có khung PPCT nào.</div>
            ) : (
              templates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId
                const tplClasses = classesOfTemplate(tpl.id)
                const assignedCount = tplClasses.length

                return (
                  <div key={tpl.id}>
                  <div
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`p-3 rounded-lg border transition cursor-pointer relative group ${
                      isSelected ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-slate-900 text-sm leading-snug break-words min-w-0">{tpl.grade}-{tpl.title}</span>
                      <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {tpl.total_lessons} tiết
                      </span>
                    </div>

                    <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span>Khối</span>
                        <select
                          value={tpl.grade}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => handleChangeGrade(tpl, Number(e.target.value))}
                          disabled={loading}
                          title="Đổi khối của khung PPCT này"
                          aria-label={`Khối của khung ${tpl.title}`}
                          className="h-5 rounded border border-slate-200 bg-white px-0.5 text-xs text-slate-700 cursor-pointer hover:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        >
                          {Array.from(new Set([...[6, 7, 8, 9, 10, 11, 12], Number(tpl.grade)])).sort((a, b) => a - b).map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                        <span>· {tpl.subject}</span>
                      </span>
                      <span className={assignedCount ? 'font-semibold text-emerald-700' : 'text-slate-400'}>{assignedCount ? `${assignedCount} lớp đang dùng` : 'Chưa gán lớp nào'}</span>
                    </div>

                    {tplClasses.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {tplClasses.map((c) => (
                          <span
                            key={c.id}
                            title={`Lớp ${c.code} · Môn ${c.subject}`}
                            className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                              isSelected ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                            }`}
                          >
                            {classLabel(c)}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-0.5 mt-2.5 pt-2.5 border-t border-slate-200/70">
                      <button
                        onClick={(e) => handleOpenViewModal(tpl, e)}
                        title="Xem chi tiết bảng phân phối chương trình"
                        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 h-7 px-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem</span>
                      </button>
                      <button
                        onClick={(e) => handleClickAppend(tpl, e)}
                        disabled={loading}
                        title="Bổ sung PPCT tháng mới: tiết được đánh số nối tiếp, tiết cũ giữ nguyên"
                        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 h-7 px-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer disabled:opacity-50"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        <span>Bổ sung</span>
                      </button>
                      <button
                        onClick={(e) => handleDownloadTemplate(tpl, e)}
                        disabled={loading}
                        title="Tải khung PPCT này về máy (Excel) để đối chiếu"
                        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 h-7 px-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải về</span>
                      </button>
                      <button
                        onClick={(e) => handleDeleteTemplate(tpl.id, tpl.title, e)}
                        title="Xóa khung PPCT này"
                        aria-label="Xóa khung PPCT này"
                        className="ml-auto p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Gán khung {activeTemplate ? `${activeTemplate.grade}-${activeTemplate.title}` : '(chọn một khung bên trái)'}
              </h2>
              {selectedTemplateId && (
                <p className="text-xs mt-0.5">
                  <span className="text-slate-500">Đang áp dụng cho: </span>
                  {activeClasses.length > 0 ? (
                    <span className="font-semibold text-emerald-700">
                      {activeClasses.map(classLabel).join(', ')} ({activeClasses.length} lớp)
                    </span>
                  ) : (
                    <span className="italic text-slate-400">chưa có lớp nào</span>
                  )}
                </p>
              )}
              <p className="text-xs text-slate-500">Chọn các lớp dùng khung này rồi bấm Lưu.</p>
            </div>

            <button
              onClick={handleApplyMappings}
              disabled={loading || !selectedTemplateId}
              className={`${BTN_PRIMARY} w-full sm:w-auto`}
            >
              <Save className="w-4 h-4" />
              <span>Lưu gán lớp ({selectedClassIds.length})</span>
            </button>
          </div>

          {/* HIỂN THỊ CHIA THEO TỪNG KHỐI CÓ TRONG DỮ LIỆU */}
          <div className="space-y-3">
            {classes.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-xs">
                Chưa có lớp nào. Vui lòng xếp lịch TKB trước.
              </div>
            ) : (
              gradeLevels.map((gradeLevel) => {
                const classesInGrade = classes.filter((cls) => cls.grade === gradeLevel)
                if (classesInGrade.length === 0) return null

                return (
                  <div key={gradeLevel} className="space-y-1.5">
                    {/* TIÊU ĐỀ KHỐI ĐƯỢC TÔ MÀU NỔI BẬT */}
                    <div className="px-0.5 pb-1 text-xs font-semibold text-slate-500 border-b border-slate-100">
                      Khối {gradeLevel} · {classesInGrade.length} lớp
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-1.5">
                      {classesInGrade.map((cls) => {
                        const isSelectedCheckbox = selectedClassIds.includes(cls.id)

                        const assignedTemplatesForClass = classMappings
                          .filter((m) => m.class_id === cls.id)
                          .map((m) => templates.find((t) => t.id === m.template_id))
                          .filter(Boolean) as CurriculumTemplate[]

                        return (
                          <div
                            key={cls.id}
                            onClick={() => handleToggleClassSelection(cls.id)}
                            title={
                              `Lớp ${cls.code} · Môn ${cls.subject}` +
                              (assignedTemplatesForClass.length
                                ? `\nĐang gán: ${assignedTemplatesForClass.map((t) => t.title).join(', ')}`
                                : '\nChưa gán khung nào')
                            }
                            className={`px-2.5 py-1.5 rounded-lg border transition cursor-pointer min-w-0 ${
                              isSelectedCheckbox
                                ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                                : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-sm font-bold text-slate-900 truncate">{cls.code}</span>
                              <input
                                type="checkbox"
                                checked={isSelectedCheckbox}
                                onChange={() => {}}
                                aria-label={`Chọn lớp ${cls.code}`}
                                className="w-3.5 h-3.5 shrink-0 accent-emerald-700 cursor-pointer"
                              />
                            </div>
                            <div className="mt-0.5 min-w-0 text-[11px] leading-4 break-words">
                              <span className="text-slate-500">{cls.subject}</span>
                              {assignedTemplatesForClass.length > 0 ? (
                                <>
                                  <span className="text-slate-300"> · </span>
                                  <span
                                    className={`font-semibold ${
                                      assignedTemplatesForClass.some((t) => t.id === selectedTemplateId)
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    {assignedTemplatesForClass.map((t) => t.title).join(', ')}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="text-slate-300"> · </span>
                                  <span className="text-slate-400 italic">chưa gán</span>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* POPUP XEM CHI TIẾT BẢNG PHÂN PHỐI CHƯƠNG TRÌNH */}
      {viewingTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b pb-3 shrink-0">
              <div>
                <h3 className="font-black text-slate-900 text-base">{viewingTemplate.title}</h3>
                <p className="text-xs text-slate-500">Khối {viewingTemplate.grade} — Môn: {viewingTemplate.subject} (Tổng số: {viewingTemplate.total_lessons} tiết)</p>
              </div>
              <button
                onClick={() => setViewingTemplate(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {loadingItems ? (
                <div className="py-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                  <span>Đang tải danh sách tiết học...</span>
                </div>
              ) : curriculumItems.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">Chưa có chi tiết nội dung tiết học nào trong khung này.</div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300 uppercase tracking-tight text-[11px] sticky top-0">
                      <th className="w-[15%] p-2.5 border-r border-slate-300 text-center">Tiết số</th>
                      <th className="w-[85%] p-2.5">Tên bài dạy / Nội dung chương trình</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {curriculumItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="p-2.5 border-r border-slate-300 text-center font-black text-emerald-900 bg-slate-50">
                          Tiết {item.lesson_order}
                        </td>
                        <td className="p-2.5 font-medium text-slate-900">
                          {item.lesson_name}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="pt-2 border-t flex justify-end shrink-0">
              <button
                onClick={() => setViewingTemplate(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
