# Đặc tả Bảo mật Cloud Firestore (Phase 0 — Payload-First Security TDD)

## 1. Bất biến Dữ liệu (Data Invariants)
1. **Cách ly PII người dùng**: Tài liệu `/users/{userId}` chỉ chủ sở hữu (`request.auth.uid == userId`) có quyền đọc và ghi; cấm đọc toàn bộ danh sách người dùng.
2. **Toàn vẹn danh tính & Xác thực Email**: Mọi thao tác ghi phải đến từ tài khoản đã xác thực (`request.auth != null && request.auth.token.email_verified == true`), không cho phép mạo danh `ownerId` hay `actorId`.
3. **Đồng bộ quan hệ Dự án (Master Gate)**: Công việc (`/tasks/{taskId}`), Giai đoạn (`/milestones/{milestoneId}`), và Nhật ký (`/activities/{activityId}`) chỉ được tạo khi tài liệu dự án cha `/projects/{projectId}` tồn tại và người thao tác là thành viên có quyền ghi (`owner`, `admin`, hoặc `member` — cấm `viewer`).
4. **Quyền truy cập Smart Notes & Tài liệu**: Ghi chú cá nhân (`projectId == ""`) chỉ chủ sở hữu thấy và sửa. Ghi chú gắn dự án tuân theo danh sách thành viên dự án. Tài liệu mật (`accessLevel == "private"`) chỉ `ownerId` truy cập được; tài liệu chia sẻ chỉ `allowedUids` truy cập được.
5. **Bất biến trường cốt lõi & Thời gian máy chủ**: `ownerId`, `projectId`, `createdAt` không thể bị thay đổi sau khi tạo; mọi `createdAt`/`updatedAt` bắt buộc khớp `request.time`.
6. **Chống phình tài nguyên (Denial of Wallet)**: Mọi chuỗi bắt buộc kiểm tra `.size()`, mọi mảng giới hạn kích thước tối đa (`<= 50` thành viên, `<= 15` thẻ, `<= 10` tệp đính kèm), mọi ID khớp `^[a-zA-Z0-9_\-]+$` và `<= 128` ký tự.
7. **Truy vấn danh sách an toàn**: Mọi `allow list` đánh giá trực tiếp `resource.data` (`request.auth.uid in resource.data.memberUids` hoặc `resource.data.ownerId == request.auth.uid`), tuyệt đối không dùng `get()` trong `allow list`.

## 2. "Dirty Dozen" — 12 Payload Tấn công Bắt buộc Từ chối (`PERMISSION_DENIED`)
1. **Unauthenticated Read**: Đọc `/projects/{id}` khi `request.auth == null`.
2. **Unverified Email Write**: Tạo dự án khi `request.auth.token.email_verified == false`.
3. **PII Cross-User Read**: Người dùng B đọc `/users/{uidA}` để lấy email của A.
4. **Identity Spoofing**: Người dùng A tạo `/smartNotes/{id}` với `ownerId: "uid_B"`.
5. **Shadow / Ghost Field Injection**: Cập nhật `/tasks/{id}` chèn thêm trường lạ `isApprovedBySystem: true`.
6. **Path ID Poisoning**: Tạo `/projects/../../../etc/passwd` hoặc ID dài 1500 ký tự.
7. **Orphan Task Creation**: Tạo `/tasks/{id}` với `projectId: "non_existent_project"`.
8. **Viewer Privilege Escalation**: Thành viên vai trò `viewer` cố cập nhật trạng thái công việc hoặc sửa thông tin dự án.
9. **Immutable Field Mutation**: Đổi `ownerId` hoặc `createdAt` của một tài liệu `/documents/{id}` đã tồn tại.
10. **Client Timestamp Forgery**: Tạo `/smartNotes/{id}` với `createdAt` giả mạo (khác `request.time`).
11. **Oversized Array / String Attack**: Gửi `tags` gồm 25 phần tử hoặc `title` dài 5000 ký tự vào `/smartNotes/{id}`.
12. **Private Document Leak**: Người dùng không nằm trong `allowedUids` cố đọc/liệt kê `/documents/{id}` có `accessLevel: "private"`.
