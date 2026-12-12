import { supabase } from "./supabase";

export const USER_ICONS_BUCKET = "user-icons";
export const USER_ICON_MAX_BYTES = 2 * 1024 * 1024;
export const USER_ICON_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
];

/** MIME type used when dragging a library icon onto the stage canvas. */
export const USER_ICON_DRAG_TYPE = "application/x-sounddocs-icon";

export interface UserIcon {
  id: string;
  user_id: string;
  name: string;
  tags: string[];
  storage_path: string;
  public_url: string;
  created_at: string;
}

export interface IconDragPayload {
  name: string;
  url: string;
}

/** "kick_drum-mic.v2.png" -> "kick drum mic v2" */
export const nameFromFilename = (filename: string): string =>
  filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Icon";

export const parseTags = (raw: string): string[] =>
  Array.from(
    new Set(
      raw
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

/** Every word typed must appear in the icon name or one of its tags. */
export const matchesIconSearch = (icon: UserIcon, query: string): boolean => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = `${icon.name} ${icon.tags.join(" ")}`.toLowerCase();
  return words.every((w) => haystack.includes(w));
};

export const fetchUserIcons = async (userId: string): Promise<UserIcon[]> => {
  const { data, error } = await supabase
    .from("user_icons")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as UserIcon[];
};

export const validateIconFile = (file: File): string | null => {
  if (!USER_ICON_MIME_TYPES.includes(file.type)) {
    return `${file.name}: use PNG, JPG, WEBP, GIF or SVG`;
  }
  if (file.size > USER_ICON_MAX_BYTES) {
    return `${file.name}: larger than 2 MB`;
  }
  return null;
};

export const uploadUserIcon = async (
  userId: string,
  file: File,
  name?: string,
  tags: string[] = [],
): Promise<UserIcon> => {
  const problem = validateIconFile(file);
  if (problem) throw new Error(problem);

  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(USER_ICONS_BUCKET)
    .upload(storagePath, file, {
      cacheControl: "31536000",
      contentType: file.type,
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const {
    data: { publicUrl },
  } = supabase.storage.from(USER_ICONS_BUCKET).getPublicUrl(storagePath);

  const { data, error } = await supabase
    .from("user_icons")
    .insert({
      user_id: userId,
      name: (name ?? nameFromFilename(file.name)).trim() || "Icon",
      tags,
      storage_path: storagePath,
      public_url: publicUrl,
    })
    .select()
    .single();

  if (error) {
    // Don't leave an orphaned file behind if the row insert fails.
    await supabase.storage.from(USER_ICONS_BUCKET).remove([storagePath]);
    throw error;
  }
  return data as UserIcon;
};

export const updateUserIcon = async (
  id: string,
  updates: { name?: string; tags?: string[] },
): Promise<UserIcon> => {
  const { data, error } = await supabase
    .from("user_icons")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as UserIcon;
};

/**
 * Removes the icon from the library. By default the image file is kept so
 * stage plots that already use it don't end up with a broken image; pass
 * deleteFile=true to remove the file from storage as well.
 */
export const deleteUserIcon = async (icon: UserIcon, deleteFile = false): Promise<void> => {
  const { error } = await supabase.from("user_icons").delete().eq("id", icon.id);
  if (error) throw error;
  if (deleteFile) {
    const { error: storageError } = await supabase.storage
      .from(USER_ICONS_BUCKET)
      .remove([icon.storage_path]);
    if (storageError) throw storageError;
  }
};
