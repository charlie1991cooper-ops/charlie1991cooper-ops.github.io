import { Upload, Image as ImageIcon } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

type Props = {
  onFile: (src: string) => void;
  accent: string;
};

export function UploadZone({ onFile, accent }: Props) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => onFile(reader.result as string);
    reader.readAsDataURL(file);
  }, [onFile]);

  return (
    <div className="w-full max-w-3xl mx-auto px-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        style={{ borderColor: dragging ? accent : undefined }}
        className={`cursor-pointer rounded-3xl border-2 border-dashed transition-all duration-200
          ${dragging ? 'bg-neutral-50 dark:bg-neutral-800 scale-[1.01]' : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800'}
          p-10 sm:p-16 text-center shadow-sm`}
      >
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center"
            style={{ backgroundColor: accent + '20', color: accent }}
          >
            <Upload size={36} />
          </div>
          <h3 className="text-2xl sm:text-3xl font-semibold text-neutral-900 dark:text-neutral-100">
            Drop an image to create
          </h3>
          <p className="text-neutral-600 dark:text-neutral-400 max-w-md">
            Upload any photo and we'll transform it into a bold, simple stencil ready for rug tufting.
          </p>
          <button
            type="button"
            style={{ backgroundColor: accent }}
            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-full text-white font-medium hover:opacity-90 transition"
          >
            <ImageIcon size={18} /> Choose image
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>
    </div>
  );
}
