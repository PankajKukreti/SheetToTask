import { useState } from 'react';
import { ExternalLink, Globe, X } from 'lucide-react';
import type { LinkPreviewData } from '../lib/linkPreview';
import { getHostLabel, normalizeHttpUrl } from '../lib/linkPreview';

interface TaskAttachmentViewProps {
  photo?: string;
  link?: string;
  linkPreview?: LinkPreviewData;
  done?: boolean;
  compact?: boolean;
  onZoomPhoto?: (src: string) => void;
}

export function TaskAttachmentView({
  photo,
  link,
  linkPreview,
  done = false,
  compact = false,
  onZoomPhoto,
}: TaskAttachmentViewProps) {
  const [imgBroken, setImgBroken] = useState(false);
  const [photoBroken, setPhotoBroken] = useState(false);

  const safeLink = link ? normalizeHttpUrl(link) : null;
  const host = safeLink ? getHostLabel(safeLink) : '';
  const ogImage = linkPreview?.image && !imgBroken ? normalizeHttpUrl(linkPreview.image) : null;

  if (!photo && !safeLink) return null;

  return (
    <div className={`mt-2 flex flex-col gap-2 min-w-0 ${done ? 'opacity-65' : ''}`}>
      {photo && !photoBroken && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onZoomPhoto?.(photo);
          }}
          aria-label="View attached photo"
          className="group/photo relative block w-full overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg)] text-left cursor-pointer"
        >
          <img
            src={photo}
            alt="Task attachment"
            loading="lazy"
            onError={() => setPhotoBroken(true)}
            className={`w-full object-cover transition-transform duration-500 ease-in-out group-hover/photo:scale-[1.02] ${
              compact ? 'max-h-24' : 'max-h-40'
            }`}
          />
        </button>
      )}

      {safeLink && (
        <a
          href={safeLink}
          target="_blank"
          rel="noopener noreferrer"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="group/link flex items-stretch overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--c1)]/60 transition-colors duration-500 ease-in-out min-w-0"
        >
          {ogImage && (
            <div className={`${compact ? 'w-16' : 'w-24'} shrink-0 bg-[var(--bg)] border-r border-[var(--line)] overflow-hidden`}>
              <img
                src={ogImage}
                alt={linkPreview?.title || host}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setImgBroken(true)}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0 flex-1 px-2.5 py-2 flex flex-col justify-center gap-0.5">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)] min-w-0">
              <Globe className="w-3 h-3 shrink-0" />
              <span className="truncate">{linkPreview?.site || host}</span>
              <ExternalLink className="w-3 h-3 shrink-0 ml-auto opacity-70 group-hover/link:text-[var(--c1)]" />
            </div>
            <div className="text-xs font-medium text-[var(--fg)] line-clamp-2 break-words">
              {linkPreview?.title || safeLink.replace(/^https?:\/\//i, '')}
            </div>
          </div>
        </a>
      )}
    </div>
  );
}

export function PhotoLightboxModal({ src, onClose }: { src: string | null; onClose: () => void }) {
  if (!src) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo preview"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo"
        className="fixed top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={src}
        alt="Full size task attachment"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
      />
    </div>
  );
}
