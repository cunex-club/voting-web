import { redirect } from 'next/navigation'
import { isApiError } from '@/api'
import { getMe, getServerApi } from '@/api/server'
import type { Me } from '@/api/types'
import { SwitchAccountPage } from '@/containers/page/auth/switchAccount'
import { safeReturnTo } from '@/lib/safeReturnTo'

// บัญชีที่รอยืนยัน null = ไม่มี (หมดเวลา 10 นาที หรือตอบไปแล้ว)
async function getPending(): Promise<Me | null> {
    try {
        return await (await getServerApi()).auth.pendingSwitch()
    } catch (err) {
        if (isApiError(err, 'NO_PENDING_SWITCH')) return null
        throw err
    }
}

// callback ของ backend พามาที่นี่เมื่อลิงก์ ?token= เป็นคนละบัญชีกับที่ login อยู่ (ใครก็ส่งลิงก์แบบนี้มาได้ จึงต้องถามก่อน)
export default async function Page({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
    const target = safeReturnTo((await searchParams).returnTo)
    const [me, pending] = await Promise.all([getMe(), getPending()])
    if (!me || !pending) redirect(target)
    return <SwitchAccountPage current={me} pending={pending} returnTo={target} />
}
