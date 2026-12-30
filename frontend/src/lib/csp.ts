// Content-Security-Policy ของทุกหน้า (proxy.ts ใส่ให้พร้อม nonce ที่สุ่มใหม่ทุกคำขอ)
// - script: รันได้เฉพาะตัวที่มี nonce ของคำขอนี้ กับตัวที่สคริปต์เหล่านั้นโหลดต่อ (strict-dynamic)
// - style: ต้องยอม inline เพราะ style={} ของ React และ toast (sonner) ใช้
// - รูป: โหลดและอัปโหลดตรงกับที่เก็บรูป (STORAGE_ORIGIN) · blob: ใช้ตอนย่อรูปก่อนอัปโหลด
export function contentSecurityPolicy(nonce: string, storageOrigin = process.env.STORAGE_ORIGIN, dev = process.env.NODE_ENV === 'development') {
    const storage = originOf(storageOrigin) ?? (dev ? 'http: https:' : 'https:')
    return [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' blob: data: ${storage}`,
        `connect-src 'self' ${storage}${dev ? ' ws:' : ''}`,
        "font-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ].join('; ')
}

// ไม่ตั้งหรือตั้งผิด = ใช้ค่าที่กว้างกว่า รูปจะได้ไม่พัง
function originOf(url: string | undefined) {
    try {
        const { origin } = new URL(url ?? '')
        return origin === 'null' ? null : origin
    } catch {
        return null
    }
}
