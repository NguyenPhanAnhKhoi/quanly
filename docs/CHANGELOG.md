# Nhật ký Thay đổi (CHANGELOG)

## [1.0.0] — Phát hành Đầy đủ AI Project Hub
- Hoàn thiện toàn bộ 10 phân hệ nghiệp vụ bằng tiếng Việt: Tổng quan tùy biến, Quản lý Dự án đa không gian & phân quyền, Quản lý Công việc 4 chế độ xem (Danh sách, Kanban, Lịch, Timeline), Trung tâm Smart Notes & Chuyển đổi thành 12 loại Tài liệu, Trợ lý AI Trung tâm & AI Planning có bước duyệt, Lộ trình, Báo cáo 4 lớp nguồn, Kho Tài liệu đa phiên bản, Lịch & Trung tâm Thông báo, và Cài đặt kèm sao lưu JSON.
- Hoàn tất máy chủ Express tích hợp Google Gemini API phía máy chủ (`GEMINI_API_KEY` bảo mật), tải tệp an toàn có trích xuất văn bản, và xuất tệp nhị phân chuẩn tiếng Việt PDF, Word (`.docx`), Excel (`.xlsx`).
- Triển khai và kiểm định quy tắc bảo mật `firestore.rules` (0 lỗi ESLint, 3/3 test quy tắc).
- Vượt qua 12/12 unit tests (`firestore.rules.test.ts`, `projectMetrics.test.ts`, `services.test.ts`), kiểm thử biên dịch `vite build`, kiểm tra kiểu `tsc --noEmit`, kiểm thử trực tiếp API Gemini/Xuất tệp và kiểm thử giao diện Sáng/Tối trên Desktop & Mobile bằng Playwright.

## [0.1.0] — Khởi tạo Nền tảng & Kiến trúc
- Hoàn tất phân tích 13 phần yêu cầu và chốt kiến trúc tổng thể AI Project Hub.
- Cấp phát Cloud Firestore & Firebase Authentication (`firebase-applet-config.json`).
- Khởi tạo `firebase-blueprint.json`, `security_spec.md`, `firestore.rules` và bộ 8 tài liệu quản trị trong `docs/`.
