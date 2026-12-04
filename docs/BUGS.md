# Nhật ký Theo dõi Lỗi Kỹ thuật (BUGS)

Mọi lỗi phát hiện trong quá trình xây dựng, kiểm thử đơn vị, kiểm toán bảo mật hoặc kiểm thử trình duyệt đều được ghi nhận và theo dõi xử lý tại đây.

| Mã lỗi | Mức độ | Phân hệ | Mô tả lỗi | Trạng thái | Cách khắc phục |
| :--- | :--- | :--- | :--- | :--- | :--- |
| B-01 | Cao | Firestore Rules | `documents/{docId}/versions` chỉ kiểm tra `ownerId` khi `list`, làm cộng tác viên dự án không thể xem lịch sử phiên bản tài liệu được chia sẻ. | `DONE` | Bổ sung mảng `allowedUids` (giới hạn <= 50) trên từng `DocumentVersion` và cập nhật rule `allow list` không dùng `get()`. |
| B-02 | Cao | Firestore Rules | Cập nhật `smartNotes`/`documents` chưa kiểm tra quyền ghi trên `incoming().projectId` khi gắn sang dự án khác. | `DONE` | Bổ sung điều kiện `(incoming().projectId == '' || canWriteProject(incoming().projectId))` trong `firestore.rules`. |
| B-03 | Thấp | TypeScript / Firestore Service | Kiểu suy luận `editorType` trong `subscribeDocumentVersions` bị mở rộng thành `string` thay vì union `'user' \| 'ai_assisted'`. | `DONE` | Ép kiểu hẹp tường minh về `DocumentVersion['editorType']` và vượt qua `tsc --noEmit`. |
