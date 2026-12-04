'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { 
  CalendarDays, 
  BookOpen, 
  FileSpreadsheet, 
  TrendingUp, 
  LogOut,
  BookMarked,
  Menu,
  X,
  Download,
  MessageSquare,
  ShieldAlert,
  AlertTriangle,
  Shuffle,
  ChevronDown,
  ClipboardList,
  ScanLine,
  MonitorPlay
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { SchoolYearProvider, SchoolYearPicker } from '@/components/school-year'

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> }

// Nhóm "Sổ báo giảng" gồm 4 chức năng con
const SO_BAO_GIANG: NavItem[] = [
  { href: '/dashboard/schedule', label: 'Thời khóa biểu', icon: CalendarDays },
  { href: '/dashboard/curriculum', label: 'Phân phối chương trình', icon: BookOpen },
  { href: '/dashboard/reports', label: 'Lịch Báo Giảng Tuần', icon: FileSpreadsheet },
  { href: '/dashboard/progress', label: 'Tiến độ thực hiện CT', icon: TrendingUp },
]

// Kiểu chung cho hai ô lớn "Sổ báo giảng" và "Đảo đề" (nền xanh cố định như nút Tải File Mẫu)
// 3 ô lớn: nền xám đậm, chỉ ô đang mở mới tô xanh (trước đây cả 3 ô đều xanh đặc, nặng mắt)
const BIG_BTN =
  'w-full flex items-center gap-3 px-3.5 py-3 rounded-xl font-bold text-sm transition duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400'
const bigState = (active: boolean) =>
  active ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/40' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'

// "Đảo đề" là chức năng ngang hàng với cả nhóm Sổ báo giảng
const DAO_DE: NavItem = { href: '/dashboard/dao-de', label: 'Đảo đề', icon: Shuffle }
// "Chấm bài": chấm phiếu trắc nghiệm bằng camera (lõi C++ của app điện thoại chạy trên trình duyệt)
const CHAM_BAI: NavItem = { href: '/dashboard/cham-bai', label: 'Chấm bài', icon: ScanLine }
// "Thi online": đề thi HTML trong public/thi/, học sinh mở link là làm (chỉ hiện cho admin)
const THI_ONLINE: NavItem = { href: '/dashboard/thi-online', label: 'Thi online', icon: MonitorPlay }
const LIEN_HE: NavItem = { href: '/dashboard/contact', label: 'Liên hệ', icon: MessageSquare }

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  // null = chưa bấm: tự mở khi đang ở một trang con của Sổ báo giảng; bấm thì theo lựa chọn của người dùng
  const [soOpen, setSoOpen] = useState<boolean | null>(null)

  // Trạng thái kiểm soát bảo mật (chỉ giữ lại kiểm tra đăng nhập và hết hạn bản quyền)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [isExpired, setIsExpired] = useState(false)
  const [isLocked, setIsLocked] = useState(false)
  const [userRole, setUserRole] = useState<string>('teacher')
  const [userEmail, setUserEmail] = useState<string>('')

  // State lưu thông tin động của người dùng đang đăng nhập
  const [userInfo, setUserInfo] = useState({
    fullName: 'Đang tải...',
    roleOrSubject: 'Giáo viên',
    initial: 'G'
  })

  // Lấy thông tin user và kiểm tra hạn bản quyền (đã loại bỏ hoàn toàn việc chặn pending)
  useEffect(() => {
    const checkUserAccess = async () => {
      // getSession() đọc phiên đã lưu trên máy nên chạy được cả khi mất mạng
      // (getUser() phải hỏi máy chủ, mất mạng sẽ bị đẩy ra trang đăng nhập).
      // Quyền đọc/ghi dữ liệu vẫn do RLS trên Supabase kiểm soát.
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user
      if (!user) {
        // Mất mạng mà phiên chưa làm mới được: vẫn cho vào phần Chấm bài (dữ liệu nằm trên máy)
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false
        if (offline && window.location.pathname.startsWith('/dashboard/cham-bai')) {
          setUserInfo({ fullName: 'Đang ngoại tuyến', roleOrSubject: 'Chấm bài offline', initial: 'G' })
          setCheckingAuth(false)
          return
        }
        router.push('/login')
        return
      }

      setUserEmail(user.email || '')
      const fallbackName = user.email?.split('@')[0] || 'Giáo viên'
      setUserInfo({ fullName: fallbackName, roleOrSubject: 'Giáo viên', initial: fallbackName.charAt(0).toUpperCase() })

      // Lấy thông tin từ bảng profiles
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, department, role, expiry_date, status')
        .eq('id', user.id)
        .maybeSingle()

      if (profile) {
        setUserRole(profile.role || 'teacher')
        
        // Kiểm tra xem đã hết hạn bản quyền chưa (chỉ chặn nếu hết hạn và không phải admin)
        const expired = profile.expiry_date && new Date(profile.expiry_date) < new Date()
        if (expired && profile.role !== 'admin') {
          setIsExpired(true)
        }
        // Tài khoản bị admin khoá
        if (profile.status === 'locked' && profile.role !== 'admin') {
          setIsLocked(true)
        }

        const name = profile.full_name || user.email?.split('@')[0] || 'Giáo viên'
        const sub = profile.department || (profile.role === 'admin' ? 'Quản trị viên' : 'Giáo viên bộ môn')
        const firstChar = name.charAt(0).toUpperCase()

        setUserInfo({
          fullName: name,
          roleOrSubject: sub,
          initial: firstChar
        })
      }

      setCheckingAuth(false)
    }

    checkUserAccess()
  }, [router, supabase])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  // Hàm tải file nén mẫu (.rar)
  const handleDownloadRar = () => {
    const link = document.createElement('a')
    link.href = '/file-mau.rar'
    link.download = 'file-mau.rar'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Màn hình chờ khi đang kiểm tra quyền
  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-xs font-bold">
        Đang kiểm tra quyền truy cập hệ thống...
      </div>
    )
  }

  // CHẶN NẾU TÀI KHOẢN ĐÃ HẾT HẠN (EXPIRED) VÀ KHÔNG PHẢI ADMIN
  if ((isExpired || isLocked) && userRole !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black text-slate-900">{isLocked ? 'Tài khoản đã bị khóa' : 'Bản quyền phần mềm đã hết hạn'}</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isLocked
                ? <>Tài khoản <span className="font-bold text-slate-900">{userEmail}</span> đã bị quản trị viên khóa. Vui lòng liên hệ quản trị viên.</>
                : <>Thời hạn sử dụng phần mềm của tài khoản <span className="font-bold text-slate-900">{userEmail}</span> đã kết thúc.</>}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất tài khoản</span>
          </button>
        </div>
      </div>
    )
  }

  // Trang quản trị chỉ dành cho admin (trước đây ai gõ thẳng URL cũng vào được)
  const isAdminRoute = pathname === '/dashboard/admin' || pathname.startsWith('/dashboard/admin/')
  const pageContent =
    isAdminRoute && userRole !== 'admin' ? (
      <div className="max-w-md mx-auto mt-16 bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
        <h1 className="text-lg font-black text-slate-900">Không có quyền truy cập</h1>
        <p className="text-xs text-slate-500">Trang này chỉ dành cho quản trị viên.</p>
        <Link href="/dashboard/reports" className="inline-block mt-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl">
          Về Lịch báo giảng
        </Link>
      </div>
    ) : (
      children
    )

  const renderLink = (item: NavItem, nested = false, big = false) => {
    const Icon = item.icon
    // Chấm bài có trang con /dashboard/cham-bai/[id]
    const isActive = pathname === item.href || (item.href === CHAM_BAI.href && pathname.startsWith(item.href + '/'))
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileMenuOpen(false)}
        className={
          big
            ? `${BIG_BTN} ${bigState(isActive)}`
            : `flex items-center gap-3 rounded-xl transition duration-150 ${
                nested ? 'px-3 py-2 font-bold text-xs' : 'px-3.5 py-2.5 font-bold text-xs'
              } ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`
        }
      >
        <Icon className={`${big ? `w-5 h-5 ${isActive ? 'text-white' : 'text-emerald-400'}` : 'w-4 h-4'} ${!big && (isActive ? 'text-white' : 'text-slate-400')}`} />
        <span>{item.label}</span>
      </Link>
    )
  }

  const soActive = SO_BAO_GIANG.some((i) => pathname === i.href)
  const soShown = soOpen ?? soActive

  const NavContent = () => (
    <div className="flex flex-col justify-between h-full bg-slate-900 text-slate-100">
      <div>
        {/* LOGO */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-600 rounded-xl">
              <BookMarked className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-black text-sm tracking-wide text-white">Sổ Báo Giảng</h1>
            </div>
          </div>
          {/* Nút đóng trên mobile */}
          <button 
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CHỌN NĂM HỌC (dữ liệu TKB, báo giảng, tiến độ lưu riêng theo từng năm) */}
        <SchoolYearPicker />

        {/* DANH SÁCH MENU */}
        <nav className="p-3 space-y-1">
          <p className="px-3.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Ứng dụng
          </p>

          {/* 3 ô lớn cách nhau rõ ràng (trước đây sát nhau, dễ bấm nhầm) */}
          <div className="space-y-3">
            {/* NHÓM SỔ BÁO GIẢNG (4 chức năng con) */}
            <div>
              <button
                onClick={() => setSoOpen(!soShown)}
                className={`${BIG_BTN} ${bigState(soActive)}`}
              >
                <ClipboardList className={`w-5 h-5 ${soActive ? 'text-white' : 'text-emerald-400'}`} />
                <span className="flex-1 text-left">Sổ báo giảng</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${soShown ? 'rotate-180' : ''}`} />
              </button>
              {soShown && (
                <div className="mt-2 ml-5 pl-3 border-l border-slate-700 space-y-1">
                  {SO_BAO_GIANG.map((item) => renderLink(item, true))}
                </div>
              )}
            </div>

            {/* ĐẢO ĐỀ: chức năng riêng, ngang hàng với Sổ báo giảng */}
            {renderLink(DAO_DE, false, true)}

            {/* CHẤM BÀI: chấm phiếu trắc nghiệm bằng camera điện thoại */}
            {renderLink(CHAM_BAI, false, true)}
          </div>

          {/* THI ONLINE: link và mã QR các đề thi online (chỉ admin) */}
          {userRole === 'admin' && renderLink(THI_ONLINE, false, true)}

          <p className="px-3.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Hỗ trợ
          </p>
          {renderLink(LIEN_HE)}

          {/* HIỂN THỊ NÚT QUẢN TRỊ ADMIN NẾU LÀ ADMIN */}
          {userRole === 'admin' && (
            <Link
              href="/dashboard/admin"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold text-xs transition duration-150 mt-4 border border-emerald-600/50 ${
                pathname === '/dashboard/admin'
                  ? 'bg-emerald-700 text-white shadow-md'
                  : 'text-emerald-400 hover:bg-emerald-950/40'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-emerald-400" />
              <span>Quản Trị Admin</span>
            </Link>
          )}
        </nav>

        {/* NÚT TẢI FILE MẪU NGAY TRONG SIDEBAR */}
        <div className="px-3 pt-2">
          <button
            onClick={handleDownloadRar}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white rounded-xl font-semibold text-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Tải File Mẫu</span>
          </button>
        </div>
      </div>

      {/* FOOTER NGƯỜI DÙNG HIỂN THỊ ĐỘNG */}
      <div className="p-4 border-t border-slate-800 space-y-2.5">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-400 font-black flex items-center justify-center text-xs shrink-0">
            {userInfo.initial}
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-bold text-slate-200 truncate leading-tight">{userInfo.fullName}</p>
            <p className="text-[10px] text-slate-400 truncate">{userInfo.roleOrSubject}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-950/30 rounded-lg transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  )

  return (
    <SchoolYearProvider>
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* SIDEBAR CỐ ĐỊNH TRÊN LAPTOP */}
      <aside className="hidden md:flex w-64 shrink-0 h-screen sticky top-0 border-r border-slate-800 z-30">
        <NavContent />
      </aside>

      {/* MENU TRƯỢT DI ĐỘNG (DRAWER) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-xs" 
            onClick={() => setMobileMenuOpen(false)} 
          />
          <div className="relative w-64 max-w-[80vw] h-full shadow-2xl z-10">
            <NavContent />
          </div>
        </div>
      )}

      {/* KHUNG NỘI DUNG CHÍNH BÊN PHẢI */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* HEADER DI ĐỘNG (CHỈ HIỆN TRÊN ĐIỆN THOẠI) */}
        <header className="md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-emerald-600 rounded-lg">
              <BookMarked className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm">Sổ Báo Giảng</span>
          </div>
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:text-white cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </header>

        {/* VÙNG NỘI DUNG TRANG */}
        <main className="flex-1 p-3 sm:p-6 overflow-y-auto">
          {pageContent}
        </main>
      </div>
    </div>
    </SchoolYearProvider>
  )
}
