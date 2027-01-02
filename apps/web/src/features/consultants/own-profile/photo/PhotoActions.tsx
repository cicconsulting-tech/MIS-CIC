import { PHOTO_SOURCE_TYPES } from "@cic/contracts";
import { Camera, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { useToast } from "@/components/molecules/Toast";
import { ConfirmDialog } from "@/components/organisms/Dialog";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { ownProblem } from "../api";
import { UploadError, useRemovePhoto, useSavePhoto } from "./api";
import type { Square } from "./crop";
import { PhotoCropDialog } from "./PhotoCropDialog";
import { cropToFile, fileProblem, readImage } from "./photo-file";

/** Mengganti dan menghapus foto sendiri. Hanya dipasang bila server mengizinkannya. */
export function PhotoActions({ hasPhoto }: { hasPhoto: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const cropped = useRef<{ square: Square; photo: Blob } | null>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isRemoving, setRemoving] = useState(false);
  const save = useSavePhoto();
  const remove = useRemovePhoto();
  const toast = useToast();

  // Gambar asal bisa puluhan MB di memori; dilepas begitu tidak dipakai.
  useEffect(() => () => image?.close(), [image]);

  async function choose(file: File | undefined) {
    if (!file) return;
    const reason = fileProblem(file);
    setProblem(reason);
    if (reason) return;
    try {
      cropped.current = null;
      setImage(await readImage(file));
    } catch {
      setProblem("Foto ini tidak bisa dibaca. Pilih foto lain.");
    }
  }

  const explain = (error: unknown) => {
    if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
    else setProblem(error instanceof UploadError ? error.message : ownProblem(error));
  };

  async function savePhoto(square: Square) {
    if (!image) return;
    setProblem(null);
    try {
      // Potongan yang sama tidak dikirim dua kali saat dicoba lagi.
      if (cropped.current?.square !== square)
        cropped.current = { square, photo: await cropToFile(image, square) };
      await save.mutateAsync(cropped.current.photo);
      if (!save.isCurrent()) return;
      setImage(null);
      toast("Foto profil disimpan.");
    } catch (error) {
      explain(error);
    }
  }

  async function removePhoto() {
    setProblem(null);
    try {
      await remove.mutateAsync(undefined);
      if (remove.isCurrent()) toast("Foto profil dihapus.");
    } catch (error) {
      explain(error);
    }
    setRemoving(false);
  }

  return (
    <div className="mb-4.5">
      <div className="flex flex-wrap gap-2.5">
        <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>
          <Camera aria-hidden="true" className="size-4" />
          {hasPhoto ? "Ganti foto" : "Unggah foto"}
        </Button>
        {hasPhoto && (
          <Button variant="secondary" size="sm" onClick={() => setRemoving(true)}>
            <Trash2 aria-hidden="true" className="size-4" />
            Hapus foto
          </Button>
        )}
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        JPG, PNG, atau WebP, paling besar 2 MB. Terlihat oleh Tim Pusat yang membuka data konsultan,
        dan tidak tampil di halaman depan.
      </p>
      <input
        ref={input}
        type="file"
        aria-label="Pilih foto profil"
        accept={PHOTO_SOURCE_TYPES.join(",")}
        className="hidden"
        onChange={(event) => {
          void choose(event.currentTarget.files?.[0]);
          // Supaya berkas yang sama bisa dipilih lagi.
          event.currentTarget.value = "";
        }}
      />
      {problem && !image && (
        <p role="alert" className="mt-2 text-danger">
          {problem}
        </p>
      )}
      {image && (
        <PhotoCropDialog
          image={image}
          saving={save.isPending}
          problem={problem}
          onSave={savePhoto}
          onClose={() => {
            setImage(null);
            setProblem(null);
          }}
        />
      )}
      {isRemoving && (
        <ConfirmDialog
          title="Hapus foto profil?"
          message="Inisial nama Anda akan tampil sebagai gantinya. Fotonya ikut dihapus dari penyimpanan."
          confirmLabel="Hapus foto"
          busy={remove.isPending}
          onConfirm={removePhoto}
          onClose={() => setRemoving(false)}
        />
      )}
    </div>
  );
}
