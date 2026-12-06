-- สายที่นักเรียนเห็นได้ (เลือกตอนสมัคร/เริ่มทดลอง แอดมินเพิ่ม/เปลี่ยนได้) ว่าง = ทุกสาย
ALTER TABLE "User" ADD COLUMN "examTracks" "ExamTrack"[] DEFAULT ARRAY[]::"ExamTrack"[];
