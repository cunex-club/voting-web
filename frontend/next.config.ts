import type { NextConfig } from "next"

// /api/v1/* ของเว็บส่งต่อไป backend (voting-backend) ให้อยู่ origin เดียวกัน
// cookie session `sid` จึงไปถึง backend ทั้งจาก browser และจาก server component โดยไม่ต้องเปิด CORS
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000"

// headers ที่เหมือนกันทุก response · CSP อยู่ใน proxy.ts เพราะ nonce ต้องสุ่มใหม่ทุกคำขอ
// Referrer-Policy ห้ามเป็น no-referrer: browser จะส่ง Origin: null แล้ว backend ปฏิเสธคำขอที่ไม่ใช่ GET
const SECURITY_HEADERS = [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
]

const nextConfig: NextConfig = {
    poweredByHeader: false,
    async headers() {
        // /api/ มี headers ของ backend เองแล้ว
        return [{ source: "/((?!api/).*)", headers: SECURITY_HEADERS }]
    },
    async rewrites() {
        return [{ source: "/api/v1/:path*", destination: `${BACKEND_URL}/api/v1/:path*` }]
    },
}

export default nextConfig
