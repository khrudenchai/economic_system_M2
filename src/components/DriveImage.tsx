import { useState, useMemo } from 'react';
import { ImageOff, RefreshCw } from 'lucide-react';

/**
 * Extracts a Google Drive file ID from a bare ID, standard share link
 * (/file/d/<ID>/view), or query parameter link (?id=<ID>).
 */
export function extractGoogleDriveId(urlOrId: string): string {
  const trimmed = urlOrId.trim();
  const pathMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch?.[1]) return pathMatch[1];

  const lh3Match = trimmed.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match?.[1]) return lh3Match[1];

  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryMatch?.[1]) return queryMatch[1];

  return trimmed;
}

interface DriveImageProps {
  fileIdOrUrl: string;
  alt: string;
  className?: string;
}

/**
 * Renders a publicly shared Google Drive image reliably across browsers.
 * Why: drive.usercontent.google.com returns `Cross-Origin-Resource-Policy: same-site`,
 * which blocks cross-origin <img> loading. `lh3.googleusercontent.com/d/<ID>=w1600`
 * serves the same public image with CORS-friendly headers and no CORP block.
 */
export function DriveImage({ fileIdOrUrl, alt, className = '' }: DriveImageProps) {
  const fileId = useMemo(() => extractGoogleDriveId(fileIdOrUrl), [fileIdOrUrl]);

  const candidateUrls = useMemo(
    () => [
      `https://lh3.googleusercontent.com/d/${fileId}=w1600`,
      `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
      `https://lh3.googleusercontent.com/d/${fileId}`,
      `https://drive.usercontent.google.com/download?id=${fileId}&export=view`,
    ],
    [fileId]
  );

  const [urlIndex, setUrlIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleError = () => {
    if (urlIndex + 1 < candidateUrls.length) {
      setUrlIndex((prev) => prev + 1);
    } else {
      setFailed(true);
    }
  };

  const handleRetry = () => {
    setFailed(false);
    setLoaded(false);
    setUrlIndex(0);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-black/[0.06] bg-[#f5f5f7]">
      {!loaded && !failed && (
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200/70 animate-pulse">
          <div className="h-8 w-8 rounded-full border-2 border-slate-300 border-t-[#0071e3] animate-spin" />
          <span className="text-xs font-medium text-slate-500">กำลังโหลดภาพสื่อการเรียนรู้...</span>
        </div>
      )}

      {failed ? (
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 px-6 text-center bg-slate-100">
          <ImageOff className="h-8 w-8 text-slate-400" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-700">ไม่สามารถโหลดภาพสื่อได้ในขณะนี้</p>
            <p className="text-xs text-slate-500">
              กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต หรือสิทธิ์การแชร์ไฟล์ Google Drive (ทุกคนที่มีลิงก์ดูได้)
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs border border-slate-200 hover:bg-slate-50 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>ลองโหลดภาพอีกครั้ง</span>
          </button>
        </div>
      ) : (
        <img
          key={candidateUrls[urlIndex]}
          src={candidateUrls[urlIndex]}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`w-full h-auto max-h-[520px] object-contain mx-auto transition-opacity duration-500 ${
            loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
          } ${className}`}
        />
      )}
    </div>
  );
}
