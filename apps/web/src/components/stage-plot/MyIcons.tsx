import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader, Pencil, Search, Trash2, Upload, X } from "lucide-react";
import {
  IconDragPayload,
  USER_ICON_DRAG_TYPE,
  USER_ICON_MIME_TYPES,
  UserIcon,
  deleteUserIcon,
  fetchUserIcons,
  matchesIconSearch,
  parseTags,
  updateUserIcon,
  uploadUserIcon,
} from "../../lib/userIcons";

interface MyIconsProps {
  userId: string | null | undefined;
  onAddIcon: (icon: IconDragPayload) => void;
}

const MyIcons: React.FC<MyIconsProps> = ({ userId, onAddIcon }) => {
  const [icons, setIcons] = useState<UserIcon[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [batchTags, setBatchTags] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editTags, setEditTags] = useState("");
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setIcons(await fetchUserIcons(userId));
    } catch (e) {
      setErrors([`Couldn't load your icons: ${(e as Error).message}`]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => icons.filter((i) => matchesIconSearch(i, query)), [icons, query]);

  const uploadFiles = async (fileList: FileList | File[]) => {
    if (!userId) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const tags = parseTags(batchTags);
    const newErrors: string[] = [];
    const added: UserIcon[] = [];
    setErrors([]);
    setProgress({ done: 0, total: files.length });

    // Upload a few at a time so a big folder of icons doesn't take forever.
    const queue = [...files];
    const worker = async () => {
      while (queue.length) {
        const file = queue.shift()!;
        try {
          added.push(await uploadUserIcon(userId, file, undefined, tags));
        } catch (e) {
          newErrors.push((e as Error).message || `${file.name}: upload failed`);
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));

    setIcons((prev) => [...prev, ...added].sort((a, b) => a.name.localeCompare(b.name)));
    setErrors(newErrors);
    setProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const startEdit = (icon: UserIcon) => {
    setEditingId(icon.id);
    setEditName(icon.name);
    setEditTags(icon.tags.join(", "));
  };

  const saveEdit = async () => {
    if (!editingId) return;
    try {
      const updated = await updateUserIcon(editingId, {
        name: editName.trim() || "Icon",
        tags: parseTags(editTags),
      });
      setIcons((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingId(null);
    } catch (e) {
      setErrors([`Couldn't save: ${(e as Error).message}`]);
    }
  };

  const remove = async (icon: UserIcon) => {
    if (
      !window.confirm(
        `Remove "${icon.name}" from My Icons? Stage plots that already use it will keep showing it.`,
      )
    )
      return;
    try {
      await deleteUserIcon(icon);
      setIcons((prev) => prev.filter((i) => i.id !== icon.id));
      if (editingId === icon.id) setEditingId(null);
    } catch (e) {
      setErrors([`Couldn't remove: ${(e as Error).message}`]);
    }
  };

  const handleIconDragStart = (e: React.DragEvent, icon: UserIcon) => {
    const payload: IconDragPayload = { name: icon.name, url: icon.public_url };
    e.dataTransfer.setData(USER_ICON_DRAG_TYPE, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  };

  const isFileDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  if (!userId) {
    return (
      <div>
        <h4 className="text-sm font-medium text-gray-300 mb-2">My Icons</h4>
        <p className="text-xs text-gray-400">Sign in to upload and use your own icons.</p>
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg transition-colors ${isDraggingFiles ? "ring-2 ring-indigo-500 bg-gray-750" : ""}`}
      onDragOver={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={() => setIsDraggingFiles(false)}
      onDrop={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        setIsDraggingFiles(false);
        uploadFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium text-gray-300">
          My Icons {icons.length > 0 && <span className="text-gray-500">({icons.length})</span>}
        </h4>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!!progress}
          className="inline-flex items-center px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs rounded-md"
        >
          {progress ? (
            <>
              <Loader className="h-3.5 w-3.5 mr-1 animate-spin" />
              {progress.done}/{progress.total}
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5 mr-1" />
              Upload
            </>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={USER_ICON_MIME_TYPES.join(",")}
          className="hidden"
          onChange={(e) => e.target.files && uploadFiles(e.target.files)}
        />
      </div>

      <div className="flex gap-2 mb-2">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or tag"
            className="w-full bg-gray-700 text-white border border-gray-600 rounded-md pl-7 pr-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <input
          type="text"
          value={batchTags}
          onChange={(e) => setBatchTags(e.target.value)}
          placeholder="Tags for next upload"
          title="Comma-separated tags added to every icon in your next upload"
          className="w-36 bg-gray-700 text-white border border-gray-600 rounded-md px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {errors.length > 0 && (
        <div className="mb-2 text-xs text-red-300 bg-red-900/30 border border-red-800 rounded-md p-2 space-y-0.5">
          {errors.slice(0, 5).map((err, i) => (
            <div key={i}>{err}</div>
          ))}
          {errors.length > 5 && <div>…and {errors.length - 5} more</div>}
        </div>
      )}

      {editingId && (
        <div className="mb-2 p-2 bg-gray-700 rounded-md space-y-2">
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="Name"
            className="w-full bg-gray-800 text-white border border-gray-600 rounded-md px-2 py-1 text-xs"
          />
          <input
            type="text"
            value={editTags}
            onChange={(e) => setEditTags(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            placeholder="Tags, comma separated (e.g. drums, rare essence)"
            className="w-full bg-gray-800 text-white border border-gray-600 rounded-md px-2 py-1 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="inline-flex items-center px-2 py-1 text-xs text-gray-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5 mr-1" /> Cancel
            </button>
            <button
              type="button"
              onClick={saveEdit}
              className="inline-flex items-center px-2 py-1 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
            >
              <Check className="h-3.5 w-3.5 mr-1" /> Save
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-gray-400 py-4 text-center">Loading your icons…</div>
      ) : icons.length === 0 ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full border-2 border-dashed border-gray-600 hover:border-gray-500 rounded-lg py-5 text-xs text-gray-400"
        >
          Drop icon files here or click to upload (PNG, SVG, JPG, WEBP, GIF · up to 2 MB each)
        </button>
      ) : filtered.length === 0 ? (
        <div className="text-xs text-gray-400 py-4 text-center">No icons match “{query}”.</div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2 max-h-72 overflow-y-auto pr-1">
          {filtered.map((icon) => (
            <div key={icon.id} className="relative group">
              <button
                type="button"
                draggable
                onDragStart={(e) => handleIconDragStart(e, icon)}
                onClick={() => onAddIcon({ name: icon.name, url: icon.public_url })}
                title={`${icon.name}${icon.tags.length ? ` · ${icon.tags.join(", ")}` : ""}\nClick to add, or drag onto the stage`}
                className="w-full flex flex-col items-center p-2 hover:bg-gray-700 rounded-lg transition-colors touch-manipulation cursor-grab active:cursor-grabbing"
              >
                <div className="w-10 h-10 rounded-md flex items-center justify-center mb-1 bg-gray-100 p-1 ring-1 ring-gray-300">
                  <img
                    src={icon.public_url}
                    crossOrigin="anonymous"
                    alt={icon.name}
                    className="max-w-full max-h-full object-contain pointer-events-none"
                    loading="lazy"
                  />
                </div>
                <span className="text-xs text-gray-300 text-center line-clamp-1 max-w-full">
                  {icon.name}
                </span>
              </button>
              <div className="absolute top-0 right-0 flex md:hidden md:group-hover:flex gap-0.5">
                <button
                  type="button"
                  onClick={() => startEdit(icon)}
                  title="Rename / tag"
                  className="p-1 bg-gray-900/80 rounded text-gray-300 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(icon)}
                  title="Remove from My Icons"
                  className="p-1 bg-gray-900/80 rounded text-gray-300 hover:text-red-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-gray-500 mt-2">
        Click an icon to add it, or drag it onto the stage. Drop files here to upload.
      </p>
    </div>
  );
};

export default MyIcons;
