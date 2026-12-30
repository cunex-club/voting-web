'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { api } from '@/api'
import { releaseLocalData } from '@/lib/localData'

// ออกจากระบบ (POST /auth/logout) แล้วล้างข้อมูลในเครื่องของบัญชีนี้ (ดู src/lib/localData.ts) ก่อนไปหน้า login
// เป็นหน้าแยกเพื่อให้ dialog "ออกจากหน้าสร้างโพล" ดักก่อนได้เหมือนลิงก์อื่น
export default function LogoutPage() {
    const router = useRouter()
    useEffect(() => {
        api.auth.logout().catch(() => {}).finally(() => {
            releaseLocalData()
            router.replace('/login')
            router.refresh()
        })
    }, [router])
    return (
        <div className='flex h-svh items-center justify-center gap-2 text-ink-500'>
            <Loader2 className='animate-spin' />
            กำลังออกจากระบบ...
        </div>
    )
}
