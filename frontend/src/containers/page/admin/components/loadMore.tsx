'use client'
import React, { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

// ยังมีโพลเหลือ: บอกให้รู้ว่ารายการ (และช่องค้นหา) ยังไม่ครบ แล้วให้โหลดเพิ่ม
export function LoadMore({ shown, nextPages }: { shown: number; nextPages: number }) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()

    return (
        <div className='flex flex-col items-center gap-2'>
            <p className='text-center text-sm text-ink-500'>แสดง {shown.toLocaleString('th-TH')} รายการ ยังมีอีก · ช่องค้นหาหาเฉพาะโพลที่โหลดแล้ว</p>
            <Button
                variant='outline'
                className='rounded-full font-heading text-base font-bold'
                disabled={pending}
                aria-busy={pending}
                onClick={() => startTransition(() => router.replace(`/admin?pages=${nextPages}`, { scroll: false }))}
            >
                {pending && <Loader2 className='animate-spin' />}
                โหลดเพิ่ม
            </Button>
        </div>
    )
}
