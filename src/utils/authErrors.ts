export interface AuthErrorDetail {
  code: string;
  title: string;
  message: string;
  domainToAuthorize?: string;
  consoleUrl?: string;
}

function extractErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const match = raw.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (match) {
    return match[1].toLowerCase();
  }
  return 'auth/unknown';
}

export function formatAuthError(
  error: unknown,
  hostname: string,
  projectId: string,
): AuthErrorDetail {
  const code = extractErrorCode(error);
  const cleanHost = hostname.trim();
  const cleanProjectId = projectId.trim();

  if (code === 'auth/firebase-not-configured') {
    return {
      code,
      title: 'Chưa cấu hình Firebase trên môi trường triển khai',
      message:
        'Vui lòng bổ sung tệp firebase-applet-config.json vào kho mã nguồn hoặc khai báo các biến môi trường VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_DATABASE_ID trên Vercel rồi triển khai lại.',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    const consoleUrl = cleanProjectId
      ? `https://console.firebase.google.com/project/${encodeURIComponent(cleanProjectId)}/authentication/settings`
      : 'https://console.firebase.google.com/';

    return {
      code,
      title: 'Tên miền chưa được cấp quyền đăng nhập',
      message:
        'Firebase Authentication chặn đăng nhập Google trên tên miền mới triển khai cho đến khi bạn thêm tên miền này vào mục Authorized domains.',
      domainToAuthorize: cleanHost || undefined,
      consoleUrl,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      title: 'Trình duyệt đang chặn cửa sổ đăng nhập',
      message: 'Vui lòng cho phép mở cửa sổ bật lên (pop-up) cho trang web này rồi nhấn Đăng nhập lại.',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      title: 'Đã hủy phiên đăng nhập',
      message: 'Cửa sổ đăng nhập Google đã đóng trước khi hoàn tất. Bạn có thể nhấn Đăng nhập lại.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      title: 'Không thể kết nối máy chủ xác thực',
      message: 'Vui lòng kiểm tra kết nối mạng và thử đăng nhập lại.',
    };
  }

  const rawMessage = error instanceof Error ? error.message : '';
  return {
    code,
    title: 'Không thể đăng nhập bằng Google',
    message: rawMessage || 'Đã xảy ra lỗi không xác định trong quá trình xác thực. Vui lòng thử lại.',
  };
}
