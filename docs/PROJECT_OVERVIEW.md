# Tổng quan Dự án — AI Project Hub

## Mục tiêu sản phẩm
**AI Project Hub** là nền tảng quản lý dự án phần mềm tích hợp trí tuệ nhân tạo Gemini bằng 100% tiếng Việt, có cơ sở dữ liệu Cloud Firestore, xác thực người dùng Firebase Authentication, phân quyền thành viên theo dự án và đặt **Trung tâm Ghi chú Thông minh (Smart Notes) & Chuyển ghi chú thành Tài liệu/Báo cáo** làm giá trị cốt lõi.

## Nguyên tắc vận hành
- Không dùng dữ liệu giả làm dữ liệu thật; khởi tạo trạng thái trống rõ ràng cho người dùng mới.
- Không có nút trang trí; mọi nút bấm, bộ lọc, tìm kiếm, lưu, xóa và xuất tệp đều có hành vi thật.
- Bảo vệ `GEMINI_API_KEY` tuyệt đối ở máy chủ Express; AI chỉ đọc dữ liệu có quyền truy cập và bắt buộc người dùng xác nhận trước mọi thao tác tạo/sửa dữ liệu.
- Tách bạch 4 lớp thông tin trong báo cáo: Dữ liệu thực tế, Nội dung AI phân tích, Đề xuất của AI và Thông tin chưa xác minh.

## 10 Phân hệ chính
1. **Tổng quan (Dashboard)**: Chỉ số thực tế, biểu đồ tiến độ ngày/tuần/tháng, tùy chỉnh hiển thị widget.
2. **Dự án**: Không gian riêng từng dự án, mục tiêu/phạm vi, thành viên & phân quyền (`owner`, `admin`, `member`, `viewer`), nhật ký hoạt động.
3. **Công việc**: 10 trường dữ liệu, 4 trạng thái (`TODO`, `IN PROGRESS`, `REVIEW`, `DONE`), 4 chế độ xem (Danh sách, Kanban, Lịch, Timeline).
4. **Ghi chú thông minh (Smart Notes)**: Ghi chú nhanh tự do, tự động lưu nháp, 6 thư mục, đính kèm ảnh/tài liệu, AI phân tích 8 nhóm, biến 1 hoặc nhiều ghi chú thành 12 loại tài liệu, 10 lệnh chỉnh sửa AI, so sánh phiên bản, xuất PDF/Word/Excel.
5. **Trợ lý AI**: Hội thoại đa lượt trích dẫn nguồn dữ liệu thực + **AI Planning** có bước duyệt.
6. **Lộ trình**: Chia dự án thành giai đoạn (Milestones) & theo dõi tiến độ tự động.
7. **Báo cáo**: Báo cáo Ngày/Tuần/Tháng/Tổng kết đa nguồn với 4 lớp thông tin rõ ràng.
8. **Kho tài liệu**: Tải lên, phân loại, xem trước, lịch sử phiên bản, phân quyền, AI tóm tắt & trích xuất.
9. **Lịch & Thông báo**: Xem lịch ngày/tuần/tháng, nhắc hạn, cảnh báo quá hạn, mốc quan trọng.
10. **Cài đặt**: Hồ sơ, chế độ Sáng/Tối, tùy chỉnh Dashboard, sao lưu dữ liệu JSON.
