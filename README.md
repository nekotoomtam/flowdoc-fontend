# FlowDoc Frontend

หน้าจัดการ Workspace คลังโครงเอกสาร Editor และ Preview

## Authority Boundary

Owner: flowdoc-fontend. ขอบเขตของคู่มือนี้คือการสร้าง ทดสอบ และส่งมอบไฟล์หน้าบ้าน ส่วนสถานะรุ่นและการรับรองข้าม repo อยู่ใน FlowDoc Project Control

## รุ่นที่ใช้ร่วมกัน

Frontend 0.1.1 ใช้กับ Core 0.6.1 และ Service 0.6.1. รุ่นและคอมมิตของ Core สำหรับ Browser Worker อยู่ใน `public/worker-engine/manifest.json`. ใช้ Service ที่ตรึง Core รุ่นเดียวกันเพื่อให้ Editor เปิดการจัดหน้าบนเบราว์เซอร์ได้เมื่อผลตรวจตรงกัน

## สร้างและทดสอบ

ชุดนี้ตรวจด้วย Node.js 24.15.0. รันจากโฟลเดอร์ Frontend

```sh
npm ci
npm test
npm run build
```

ผล build อยู่ใน `dist/`. คำสั่ง build ตรวจ checksum ของ Worker และฟอนต์ ตรวจ TypeScript แล้วสร้างหน้าเว็บและไฟล์ลายน้ำสำหรับ Preview export

## ไฟล์ส่งมอบและ Workspace

ไฟล์ Release ZIP มี `dist/` ครบทั้ง Editor, คลัง, Worker, ฟอนต์ และไฟล์ประกอบ ตรวจ SHA-256 กับไฟล์ checksum ที่แนบใน Release ก่อนใช้

สำหรับเปิด Workspace ให้สร้างอิมเมจจาก checkout ของ Service 0.6.1 ด้วย Frontend ที่ build แล้ว ตัวสร้างอิมเมจจะรวมหน้าเว็บ ไฟล์สำหรับหน้าบัญชี และตัวจัดการ Preview ให้ทำงานกับระบบเข้าสู่ระบบและ API ของ Service

```sh
node trials/permission/preview-build.mjs <frontend-checkout> <service-image> flowdoc-workspace:frontend-0.1.1 workspace
```

เมื่อตรวจชุดที่รัน ให้เข้าผ่าน Workspace เปิดโครงหนึ่งรายการ พิมพ์ข้อมูลใน Preview แล้วดาวน์โหลด PDF และ Word จากข้อมูลเดียวกัน โปรแกรม Word จัดตำแหน่งข้อความและขึ้นหน้าเองตามกติกาของ Word
