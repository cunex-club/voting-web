'use client'
import { useState } from 'react'
import { Loader2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { api, errorMessage } from '@/api'
import type { Me } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

function Account({ label, me }: { label: string; me: Me }) {
    return (
        <div className='rounded-xl border px-4 py-3'>
            <p className='text-sm text-ink-500'>{label}</p>
            <p className='font-heading text-lg font-bold'>{me.studentId ?? 'บัญชีบุคลากร'}</p>
            {me.faculty && <p className='text-sm'>{me.faculty.nameTh}</p>}
        </div>
    )
}

export function SwitchAccountPage({ current, pending, returnTo }: { current: Me; pending: Me; returnTo: string }) {
    const [busy, setBusy] = useState<'keep' | 'switch' | null>(null)

    const answer = async (choice: 'keep' | 'switch') => {
        setBusy(choice)
        try {
            await (choice === 'keep' ? api.auth.cancelSwitch() : api.auth.confirmSwitch())
            // โหลดใหม่ทั้งหน้า ไม่ให้เหลือข้อมูลของบัญชีเดิมค้างในหน้าเว็บ
            window.location.replace(returnTo)
        } catch (err) {
            toast.error(errorMessage(err, 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง'))
            setBusy(null)
        }
    }

    return (
        <main className='flex min-h-svh w-full items-center justify-center p-6'>
            <Card className='w-full max-w-100 gap-4 px-6 shadow-lg'>
                <h1 className='text-center font-heading text-2xl font-bold'>สลับบัญชีหรือไม่</h1>
                <Account label='กำลังใช้อยู่' me={current} />
                <Account label='ลิงก์นี้จะเข้าเป็น' me={pending} />
                <p className='flex gap-2 text-sm'>
                    <TriangleAlert className='mt-0.5 size-4 shrink-0' />
                    ถ้ารหัสที่ลิงก์นี้จะเข้าไม่ใช่ของคุณ ให้ใช้บัญชีเดิมต่อ ไม่อย่างนั้นโพลและคำตอบของคุณจะไปอยู่ในบัญชีคนอื่น
                </p>
                <div className='flex flex-col gap-2'>
                    <Button size='lg' disabled={busy !== null} onClick={() => answer('keep')}>
                        {busy === 'keep' && <Loader2 className='animate-spin' />}
                        ใช้บัญชีเดิมต่อ
                    </Button>
                    <Button size='lg' variant='outline' disabled={busy !== null} onClick={() => answer('switch')}>
                        {busy === 'switch' && <Loader2 className='animate-spin' />}
                        สลับบัญชี
                    </Button>
                </div>
            </Card>
        </main>
    )
}
