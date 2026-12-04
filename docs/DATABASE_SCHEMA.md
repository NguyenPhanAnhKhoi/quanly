# Lược đồ Cơ sở Dữ liệu Cloud Firestore (DATABASE_SCHEMA)

Đồng bộ tuyệt đối với `firebase-blueprint.json` và `firestore.rules`:

- **`/users/{userId}`**: Hồ sơ cá nhân & tùy chỉnh dashboard (cách ly PII nghiêm ngặt).
- **`/projects/{projectId}`**: Thông tin dự án, `memberUids[]` (`<= 50`), `memberRoles` (`owner`/`admin`/`member`/`viewer`), `memberDirectory`.
- **`/milestones/{milestoneId}`**: Giai đoạn lộ trình gắn `projectId`; tiến độ `%` tính tự động từ công việc thực tế.
- **`/tasks/{taskId}`**: Nhiệm vụ 10 trường, 4 trạng thái (`TODO`, `IN PROGRESS`, `REVIEW`, `DONE`), liên kết ngược `sourceNoteId` nếu sinh từ Smart Notes.
- **`/smartNotes/{noteId}`** *(Trụ cột lõi)*: Ghi chú tự do `rawContent` (`<= 50.000` ký tự), 6 thư mục (`personal`, `meeting`, `project`, `idea`, `action_required`, `archived`), `tags[]`, `attachments[]`, `latestAnalysisId`.
- **`/noteAnalyses/{analysisId}`** *(Trụ cột lõi)*: Kết quả AI phân tích 8 nhóm (`actionItems`, `keyInfo`, `decisions`, `issues`, `ideas`, `deadlines`, `assignees`, `followUps`) + `unclearItems` & `missingInfo`, cache theo `noteContentHash`.
- **`/documents/{docId}` & `/documents/{docId}/versions/{versionId}`**: Kho tài liệu hợp nhất + đầu ra chuyển đổi từ Smart Notes (`sourceNoteIds[]`, `structuredTables[]` cho Excel, lịch sử phiên bản bất biến để so sánh Diff).
- **`/reports/{reportId}`**: Báo cáo ngày/tuần/tháng/tổng kết tách rõ 4 trường: `factualData`, `aiAnalysis`, `aiRecommendations`, `unverifiedItems`.
- **`/activities/{activityId}`**: Nhật ký hoạt động chỉ-thêm theo dự án.
- **`/notifications/{notifId}`**: Nhắc hạn, cảnh báo quá hạn, thông báo theo người dùng.
- **`/aiConversations/{convId}`**: Lịch sử hội thoại Trợ lý AI trung tâm kèm nguồn trích dẫn.
