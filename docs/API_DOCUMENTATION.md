# Tài liệu API Máy chủ (API_DOCUMENTATION)

Tất cả API máy chủ chạy trên cùng cổng `3000` với ứng dụng React (prefix `/api`).

## 1. Kiểm tra hệ thống
- `GET /api/health` — Kiểm tra tình trạng máy chủ và khả năng sẵn sàng dịch vụ AI.

## 2. Dịch vụ AI Gemini (Chỉ-đọc, bảo vệ `GEMINI_API_KEY` phía máy chủ)
- `POST /api/ai/analyze-note` — Phân tích nội dung Smart Note thành 8 nhóm chuẩn + `unclearItems` + `missingInfo` (đánh dấu `"Chưa rõ"` nếu thiếu dữ liệu).
- `POST /api/ai/generate-document` — Biến 1 hoặc nhiều Smart Notes thành 12 loại tài liệu chuyên nghiệp theo 6 tham số tùy chỉnh (trả về Markdown + bảng cấu trúc `structuredTables`).
- `POST /api/ai/edit-document` — Chỉnh sửa tài liệu hiện có theo 10 lệnh AI chuyên biệt hoặc yêu cầu tự do (chống bịa thêm số liệu ngoài nguồn).
- `POST /api/ai/chat` — Trợ lý AI Trung tâm hỏi đáp đa lượt dựa trên ngữ cảnh thật (dự án, công việc, ghi chú, tài liệu) kèm trích dẫn nguồn.
- `POST /api/ai/plan` — AI Planning chia mục tiêu lớn thành các giai đoạn & danh sách công việc đề xuất (trả về bản nháp chờ người dùng duyệt).
- `POST /api/ai/summarize-document` — Tóm tắt và trích xuất thông tin chính từ tài liệu trong Kho tài liệu.
- `POST /api/ai/generate-report` — Tổng hợp báo cáo định kỳ đa nguồn tách rõ 4 lớp: Thực tế, AI phân tích, Đề xuất AI, Thông tin chưa xác minh.

## 3. Xuất Tài liệu (UTF-8 Tiếng Việt)
- `POST /api/export/pdf` — Xuất tệp `.pdf` sử dụng font Unicode `DejaVuSans.ttf`.
- `POST /api/export/docx` — Xuất tệp Word `.docx` có tiêu đề, đoạn văn và bảng biểu.
- `POST /api/export/xlsx` — Xuất bảng tính Excel `.xlsx` từ dữ liệu bảng cấu trúc.

## 4. Tệp Đính kèm & Tải lên
- `POST /api/files/upload` — Tải lên ảnh/tài liệu an toàn (giới hạn 10MB, kiểm tra MIME/đuôi tệp, tự động trích xuất nội dung văn bản cho tệp chữ/markdown/CSV/JSON).
- `GET /api/files/:fileName` — Phục vụ tệp đính kèm với kiểm soát đường dẫn an toàn (chống path traversal).
