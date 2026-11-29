import { useRef, useState } from 'react';
import { uploadEventBanner } from '../api/events.api';

export const DEFAULT_EVENT_IMG =
  'https://images.unsplash.com/photo-1761727799924-ec68d218df5e?q=80&w=1374&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D';

interface EventBannerUploaderProps {
  value: string;
  onChange: (url: string) => void;
}

export function EventBannerUploader({ value, onChange }: EventBannerUploaderProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setError('Please select a PNG, JPG, or WEBP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Banner image must be 10 MB or smaller.');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const url = await uploadEventBanner(file);
      onChange(url);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } } | null)
          ?.response?.data?.error?.message;
      setError(msg || 'Failed to upload banner image.');
    } finally {
      setUploading(false);
    }
  }

  const previewSrc = value.trim() || DEFAULT_EVENT_IMG;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Event Banner Image (Optional)
        </span>
        {value.trim() ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs font-semibold text-error hover:underline"
          >
            Use Default Photo
          </button>
        ) : (
          <span className="text-[11px] text-on-surface-variant">
            Default event photo active
          </span>
        )}
      </div>

      <div className="relative rounded-xl overflow-hidden border border-outline-variant/30 bg-surface-container h-36">
        <img
          src={previewSrc}
          alt="Event banner preview"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent flex items-end justify-between p-3">
          <span className="text-xs font-medium text-white/90">
            {value.trim() ? 'Custom banner uploaded' : 'Default event cover'}
          </span>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 text-on-surface text-xs font-semibold shadow-sm hover:bg-white transition-colors disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[15px]">
              {uploading ? 'hourglass_top' : 'add_photo_alternate'}
            </span>
            {uploading ? 'Uploading…' : value.trim() ? 'Change Image' : 'Upload Image'}
          </button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileSelect}
        className="hidden"
      />

      {error && (
        <p className="text-xs text-error font-medium">{error}</p>
      )}
    </div>
  );
}
