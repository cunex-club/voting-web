import { safeReturnTo } from '@/lib/safeReturnTo'
import { redirect } from 'next/navigation'
import { getMe } from '@/api/server'
import { LoginPage } from '@/containers/page/auth/login'

const ERRORS: Record<string, string> = {
    token_expired: 'เซสชันจาก CUNEX หมดอายุ กรุณาเข้าสู่ระบบใหม่',
    cunex_unavailable: 'เชื่อมต่อ CUNEX ไม่ได้ในขณะนี้ ลองใหม่อีกครั้ง',
    too_many_logins: 'เข้าสู่ระบบถี่เกินไป รอประมาณ 5 นาทีแล้วลองใหม่',
    cunex_login_unavailable: 'ตอนนี้เข้าสู่ระบบได้จากเมนู CU Poll ในแอป CUNEX เท่านั้น',
}

// ?returnTo= หน้าที่จะกลับไปหลังล็อกอิน · ?error= มาจาก callback ของ backend
export default async function Page({ searchParams }: { searchParams: Promise<{ returnTo?: string; error?: string }> }) {
    const { returnTo, error } = await searchParams
    const target = safeReturnTo(returnTo)
    if (await getMe()) redirect(target)
    return <LoginPage returnTo={target} error={error ? ERRORS[error] ?? 'เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง' : null} />
}
