# Kiến trúc Hệ thống (ARCHITECTURE) — AI Project Hub

## Tổng quan phân lớp
1. **Frontend (React 19 + TypeScript + Tailwind CSS v4)**:
   - Giao diện 10 phân hệ nghiệp vụ chuẩn SaaS, hỗ trợ máy tính, máy tính bảng và điện thoại.
   - Chế độ Sáng mặc định kèm chuyển đổi Sáng/Tối qua `@custom-variant dark`.
   - Giao tiếp trực tiếp với Firebase Auth & Cloud Firestore (thời gian thực `onSnapshot`), tuân thủ `firestore.rules`.
2. **Backend Express (`server.ts`, cổng 3000)**:
   - Bảo vệ tuyệt đối `GEMINI_API_KEY` phía máy chủ (`process.env.GEMINI_API_KEY`) qua SDK `@google/genai` (`gemini-4-hydrogen`).
   - Cung cấp cụm API AI Chỉ-Đọc (`/api/ai/*`) trả về dữ liệu phân tích JSON có cấu trúc, tài liệu chuyển đổi từ ghi chú, câu trả lời có trích dẫn nguồn và bản nháp AI Planning.
   - Cung cấp dịch vụ xuất tệp nhị phân chuẩn UTF-8 tiếng Việt (`/api/export/pdf`, `/api/export/docx`, `/api/export/xlsx`) và tải lên tệp đính kèm an toàn (`/api/files/upload`).
3. **Cloud Firestore & Bảo mật**:
   - Mọi thao tác đọc/ghi kiểm tra danh tính đã xác thực email và quyền thành viên dự án (`owner`, `admin`, `member`, `viewer`).
   - AI không có quyền ghi trực tiếp vào Firestore; mọi đề xuất phải qua nút xác nhận của người dùng.
