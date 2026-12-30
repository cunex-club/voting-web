import { AdminHeading } from "@/containers/page/admin/components/index"
import { LoadMore } from "@/containers/page/admin/components/loadMore"
import { ReviewActions } from "@/containers/page/admin/components/reviewActions"
import { AdminTabs } from '@/containers/widgets/tabs'
import { PollSearch } from '@/components/common/search'
import { PollGrid, type PollGridEmpty } from '@/containers/page/main/components/pollGrid'
import { getServerApi, loadOrNotFound } from '@/api/server'
import type { PollStatus, PollSummary } from '@/api/types'
import { adminPollHref } from '@/lib/pollHref'

// แท็บของแอดมิน: รออนุมัติ / อนุมัติแล้ว (รวมที่เปิดโหวตและปิดแล้ว ถอดโพลได้จากหน้าโพล) / ปฏิเสธ
const ADMIN_TAB_STATUSES: Record<string, PollStatus[]> = {
    waiting: ['pending_review'],
    accept: ['approved', 'open', 'closed'],
    deny: ['rejected'],
}

const ADMIN_TAB_EMPTY: Record<string, PollGridEmpty> = {
    waiting: { title: 'ไม่มีโพลที่รออนุมัติ', description: 'เมื่อมีคนส่งโพลขออนุมัติ จะแสดงที่นี่ให้พิจารณา' },
    accept: { title: 'ยังไม่มีโพลที่อนุมัติแล้ว', description: 'โพลที่กดยืนยันแล้วจะย้ายมาอยู่ที่นี่' },
    deny: { title: 'ยังไม่มีโพลที่ถูกปฏิเสธ', description: 'โพลที่กดปฏิเสธแล้วจะย้ายมาอยู่ที่นี่' },
}

const PAGE_SIZE = 100

// โหลดทีละสถานะ เพราะ API รับสถานะเดียวต่อครั้ง (ไม่ส่ง = pending_review เท่านั้น)
async function loadByStatus(status: PollStatus, pages: number) {
    const api = await getServerApi()
    const items: PollSummary[] = []
    let cursor: string | null = null
    for (let i = 0; i < pages; i++) {
        const page = await api.admin.polls({ status, cursor, limit: PAGE_SIZE })
        items.push(...page.items)
        cursor = page.nextCursor
        if (!cursor) break
    }
    return { items, hasMore: cursor !== null }
}

// รออนุมัติเรียงส่งก่อนได้ก่อน (backend เรียงให้) แท็บอื่นใหม่สุดก่อน
async function loadTab(tab: string, pages: number) {
    const lists = await Promise.all(ADMIN_TAB_STATUSES[tab].map((status) => loadByStatus(status, pages)))
    const polls = lists.flatMap((l) => l.items)
    if (tab !== 'waiting') polls.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return { polls, hasMore: lists.some((l) => l.hasMore) }
}

// จำนวนหน้าที่โหลดอยู่ใน URL (?pages=) ปฏิเสธโพลแล้ว refresh หรือย้อนกลับมาจึงได้รายการเท่าเดิม
export async function AdminPage({ searchParams }: { searchParams: Promise<{ pages?: string | string[] }> }) {
    const pages = Math.max(1, Math.floor(Number((await searchParams).pages)) || 1)
    const [waiting, accept, deny] = await loadOrNotFound(
        () => Promise.all([loadTab('waiting', pages), loadTab('accept', pages), loadTab('deny', pages)]), '/admin')
    const tabs: Record<string, typeof waiting> = { waiting, accept, deny }

    return (
        <div className="flex flex-col gap-4">
            <AdminHeading />
            <PollSearch polls={Object.values(tabs).flatMap((t) => t.polls)} linkTarget='admin' />
            <AdminTabs
                renderPanel={(tab) => (
                    <div className='flex flex-col gap-4'>
                        <PollGrid
                            polls={tabs[tab].polls}
                            // ปุ่มพิจารณาโพลแสดงเฉพาะแท็บรออนุมัติ
                            renderAction={tab === 'waiting' ? (poll) => <ReviewActions pollId={poll.id} /> : undefined}
                            linkTo={adminPollHref}
                            empty={ADMIN_TAB_EMPTY[tab]}
                        />
                        {tabs[tab].hasMore && <LoadMore shown={tabs[tab].polls.length} nextPages={pages + 1} />}
                    </div>
                )}
            />
        </div>
    )
}
