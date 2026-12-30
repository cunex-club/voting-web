import { clearAllDrafts } from '@/lib/voteDraft'
import { clearStash } from '@/containers/page/create/formOwner'
import { useCreateDraftStore } from '@/store/createDraftStore'
import { useCreatePollStore } from '@/store/createPollStore'
import { useElementStore } from '@/store/elementStore'
import { usePresetStore, type CodePreset } from '@/store/presetStore'
import { useVoteFlowStore } from '@/store/voteFlowStore'

// ข้อมูลที่เว็บเก็บในเบราว์เซอร์ (ร่างคำตอบ ฟอร์มสร้างโพล preset) เป็นของบัญชีเดียวเสมอ
// กันคนที่ใช้เครื่องต่อเห็นของคนก่อน · เพิ่มข้อมูลของผู้ใช้ใน localStorage ใหม่ ต้องมาล้างที่นี่ด้วย

const OWNER_KEY = 'local-data-owner'
// preset ไม่มีสำเนาบน server จึงพักไว้ตามบัญชีแทนการลบ เจ้าของกลับมาล็อกอินแล้วได้คืน
const presetsKey = (userId: string) => `code-presets:${userId}`

function storage<T>(fn: () => T): T | null {
    try {
        return fn()
    } catch {
        return null // localStorage ใช้ไม่ได้ (ถูกบล็อก/เต็ม) หรือข้อมูลที่เก็บไว้เสีย
    }
}

// ล้างข้อมูลของบัญชีเดิม: ตอนออกจากระบบ หรือพบว่าเปลี่ยนบัญชี
export function releaseLocalData() {
    const owner = storage(() => localStorage.getItem(OWNER_KEY))
    const { presets } = usePresetStore.getState()
    if (owner) {
        storage(() => presets.length > 0
            ? localStorage.setItem(presetsKey(owner), JSON.stringify(presets))
            : localStorage.removeItem(presetsKey(owner)))
    }
    usePresetStore.setState({ presets: [] })

    clearAllDrafts()
    useVoteFlowStore.getState().reset()

    clearStash()
    useCreatePollStore.getState().reset()
    useElementStore.getState().removeAll()
    useCreateDraftStore.getState().setHydratedId(null)

    storage(() => localStorage.removeItem(OWNER_KEY))
}

// ผูกข้อมูลในเครื่องกับบัญชีที่ล็อกอินอยู่ ถ้าของเดิมเป็นของบัญชีอื่นให้ล้างก่อน
// จำเป็นนอกจากหน้า logout เพราะ session หมดอายุหรือเข้าจากเมนู CUNEX (?token=) เปลี่ยนบัญชีได้โดยไม่ผ่านหน้านั้น
export function claimLocalData(userId: string) {
    const owner = storage(() => localStorage.getItem(OWNER_KEY))
    if (owner === userId) return
    if (owner) releaseLocalData()
    const parked = storage(() => JSON.parse(localStorage.getItem(presetsKey(userId)) ?? 'null') as CodePreset[] | null)
    if (Array.isArray(parked)) usePresetStore.setState({ presets: parked })
    storage(() => localStorage.setItem(OWNER_KEY, userId))
}
