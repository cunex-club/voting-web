// origin สมมติสำหรับ parse เท่านั้น: path ภายในเว็บต้องยังอยู่ origin เดิมหลัง parse
const BASE = 'http://internal.invalid'

// หน้าที่จะกลับไปหลังล็อกอิน รับเฉพาะ path ภายในเว็บเรา นอกนั้นกลับหน้าแรก (กัน open redirect)
// browser มอง `/\evil.com` และ `/<tab>/evil.com` เป็นเว็บอื่น จึงห้าม \ และ control character ด้วย
// กติกาเดียวกับ backend/src/modules/auth/return-to.ts
export function safeReturnTo(value: unknown): string {
    if (typeof value !== 'string' || value.length > 512) return '/'
    if (!value.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(value)) return '/'
    if (!URL.canParse(value, BASE) || new URL(value, BASE).origin !== BASE) return '/'
    return value
}
