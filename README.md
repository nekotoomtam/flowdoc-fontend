# FlowDoc Frontend

หน้าจัดการ Workspace คลังโครงเอกสาร Editor และ Preview

## Authority Boundary

Owner: flowdoc-fontend. ขอบเขตของคู่มือนี้คือการสร้าง ทดสอบ และส่งมอบไฟล์หน้าบ้าน ส่วนสถานะรุ่นและการรับรองข้าม repo อยู่ใน FlowDoc Project Control

## รุ่นที่ใช้ร่วมกัน

Frontend 0.1.3 ใช้กับ Core 0.6.2 และ Service 0.6.3. รุ่นและคอมมิตของ Core สำหรับ Browser Worker อยู่ใน `public/worker-engine/manifest.json`. ใช้ Service ที่ตรึง Core รุ่นเดียวกันเพื่อให้ Editor เปิดการจัดหน้าบนเบราว์เซอร์ได้เมื่อผลตรวจตรงกัน

Service ต้องส่ง `assignedTagsCustomer` ผ่าน `/api/workspaces` สำหรับผู้รับมอบหมายจัดการแท็กทีม
ติดตั้ง Service พร้อม Frontend ชุดนี้ หรืออัปเดต Service ก่อน หากขาดฟิลด์นี้เมนูทีมจะไม่ปรากฏ
ตรวจด้วยบัญชีทั่วไปและบัญชีที่ได้รับมอบหมาย เปิดคลังแล้วต้องไม่มีคำขอ `/management/assigned-tags`
เมื่อเปิดเมนูแท็กทีมในบริษัทที่ตรงกัน ให้ตรวจว่ามีเฉพาะรายการที่จัดการได้

สำหรับ Editor ใน iframe ให้ตั้งค่าเว็บไซต์ที่อนุญาตและบัญชีผู้แก้ไขใน Service
ให้ backend ของเว็บไซต์ขอเซสชันและส่ง `launchUrl` ให้ iframe ตรวจว่าร่างที่บันทึกยังอยู่หลังเปิดใหม่
และผู้ตรวจใน Workspace เห็นข้อความของ revision ที่ส่ง เมื่อย้อนรุ่นให้ใช้ชุดเว็บและ Service เดิมที่เข้ากัน

## สร้างและทดสอบ

ชุดนี้ตรวจด้วย Node.js 24.15.0. รันจากโฟลเดอร์ Frontend

```sh
npm ci
npm test
npm run build
```

ผล build อยู่ใน `dist/`. คำสั่ง build ตรวจ checksum ของ Worker และฟอนต์ ตรวจ TypeScript แล้วสร้างหน้าเว็บและไฟล์ลายน้ำสำหรับ Preview export

## ไฟล์ส่งมอบและ Workspace

ให้ build จาก tag ของรุ่นที่ต้องการ เมื่อติดตั้งผ่าน Workspace ให้ใช้ทั้ง `dist/` และ `experiments/permission-web/` จาก checkout เดียวกัน

สำหรับเปิด Workspace ให้สร้างอิมเมจจาก checkout ของ Service 0.6.3 ด้วย Frontend ที่ build แล้ว ตัวสร้างอิมเมจจะรวมหน้าเว็บ ไฟล์สำหรับหน้าบัญชี และตัวจัดการ Preview ให้ทำงานกับระบบเข้าสู่ระบบและ API ของ Service

```sh
node trials/permission/preview-build.mjs <frontend-checkout> <service-image> flowdoc-workspace:frontend-0.1.3 workspace
```

เมื่อตรวจชุดที่รัน ให้เข้าผ่าน Workspace เปิดโครงหนึ่งรายการ พิมพ์ข้อมูลใน Preview แล้วดาวน์โหลด PDF และ Word จากข้อมูลเดียวกัน โปรแกรม Word จัดตำแหน่งข้อความและขึ้นหน้าเองตามกติกาของ Word
