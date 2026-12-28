# FlowDoc Frontend

หน้าจัดการ Workspace คลังโครงเอกสาร Editor และ Preview

## Authority Boundary

Owner: flowdoc-fontend. ขอบเขตของคู่มือนี้คือการสร้าง ทดสอบ และส่งมอบไฟล์หน้าบ้าน ส่วนสถานะรุ่นและการรับรองข้าม repo อยู่ใน FlowDoc Project Control

## รุ่นที่ใช้ร่วมกัน

Frontend 0.1.6 ใช้กับ Core 0.6.3 และ Service 0.6.6. รุ่นและคอมมิตของ Core สำหรับ Browser Worker อยู่ใน `public/worker-engine/manifest.json`. ใช้ Service ที่ตรึง Core รุ่นเดียวกันเพื่อให้ Editor เปิดการจัดหน้าบนเบราว์เซอร์ได้เมื่อผลตรวจตรงกัน

Service ต้องส่ง `assignedTagsCustomer` ผ่าน `/api/workspaces` สำหรับผู้รับมอบหมายจัดการแท็กทีม
ติดตั้ง Service พร้อม Frontend ชุดนี้ หรืออัปเดต Service ก่อน หากขาดฟิลด์นี้เมนูทีมจะไม่ปรากฏ
ตรวจด้วยบัญชีทั่วไปและบัญชีที่ได้รับมอบหมาย เปิดคลังแล้วต้องไม่มีคำขอ `/management/assigned-tags`
เมื่อเปิดเมนูแท็กทีมในบริษัทที่ตรงกัน ให้ตรวจว่ามีเฉพาะรายการที่จัดการได้

เจ้าของ Workspace จัดการ API Key ในหน้าเชื่อมต่อได้ เลือกย้ายไปใช้แท็ก
ตรวจสิทธิ์ที่เพิ่มและเสียไปในแต่ละโครง แล้วจึงยืนยัน หากต้องการย้อนกลับ
ใช้ปุ่มกลับไปใช้สิทธิ์เดิมเพื่อดูผลก่อนยืนยันอีกครั้ง ตรวจทั้งห้าเส้นทางของ OpenAPI
รวมถึงเอกสารที่ต้องถูกปฏิเสธก่อนเปิดใช้งานจริง

เจ้าของ Workspace เลือก **ตั้งค่า iframe** ที่กุญแจรายตัวได้เมื่อผู้ดูแลกำหนด
`ownerManagedOrigins` เป็น `true` ในการเชื่อมต่อของ Service รุ่น 0.6.5 ที่ใช้ migration 065
แบบปิดระบุเว็บได้หลายรายการ แบบเปิดให้ backend ระบุเว็บเมื่อขอลิงก์
ทั้งสองแบบใช้ลิงก์ได้กับเว็บเดียว การแก้กฎทำให้ลิงก์และเซสชันเดิมของกุญแจนั้นใช้ต่อไม่ได้

สำหรับ iframe ให้ backend ขอ `launchUrl` จาก Service และเก็บ Key ไว้ฝั่งเซิร์ฟเวอร์
หากย้าย Key ของระบบเดิม ให้ผู้ดูแลตั้งค่า `mode=transition` พร้อมบัญชีที่จับคู่ไว้ก่อน
เปลี่ยนจาก `externalUserId` เป็น `externalJobId` เมื่อย้าย และเปลี่ยนกลับเมื่อย้อนโหมด
ขอลิงก์ใหม่ทุกครั้งหลังสลับโหมด ตรวจข้อความที่บันทึกและประวัติส่งตรวจใน Workspace
ร่างตามบัญชีและร่างตามรหัสงานเก็บแยกกัน เมื่อย้อนรุ่นซอฟต์แวร์ให้ใช้ชุดเว็บ
Service และฐานข้อมูลเดิมที่เข้ากัน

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

สำหรับเปิด Workspace ให้สร้างอิมเมจจาก checkout ของ Service 0.6.6 ด้วย Frontend ที่ build แล้ว ตัวสร้างอิมเมจจะรวมหน้าเว็บ ไฟล์สำหรับหน้าบัญชี และตัวจัดการ Preview ให้ทำงานกับระบบเข้าสู่ระบบและ API ของ Service

```sh
node trials/permission/preview-build.mjs <frontend-checkout> <service-image> flowdoc-workspace:frontend-0.1.6 workspace
```

เมื่อตรวจชุดที่รัน ให้เข้าผ่าน Workspace เปิดโครงหนึ่งรายการ พิมพ์ข้อมูลใน Preview แล้วดาวน์โหลด PDF และ Word จากข้อมูลเดียวกัน โปรแกรม Word จัดตำแหน่งข้อความและขึ้นหน้าเองตามกติกาของ Word

PDF import requires a configured Service. Select one native delivery order page for role analysis. Review the draft, repeat rows and page bands before publishing.
