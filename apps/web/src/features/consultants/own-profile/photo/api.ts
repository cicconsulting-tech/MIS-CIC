import {
  confirmPhotoResponseSchema,
  type PhotoUpload,
  photoUploadResponseSchema,
} from "@cic/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { apiDelete, apiSend } from "@/lib/api-client";
import { useGuardedWrite } from "@/session/private-data";
import { CONSULTANTS } from "../../api";

const PATH = "/me/consultant-profile/photo";

export class UploadError extends Error {}

/** Langsung ke penyimpanan foto, tanpa cookie. Jawabannya tidak dipercaya: server memeriksa sendiri. */
async function sendFile({ url, fields }: PhotoUpload, photo: Blob): Promise<void> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  body.append("file", photo, "foto.jpg");
  const response = await fetch(url, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    body,
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!response?.ok)
    throw new UploadError("Foto gagal diunggah. Periksa koneksi, lalu tekan Simpan foto lagi.");
}

/** Bila berkasnya sudah terkirim tetapi konfirmasinya gagal, pengulangan hanya mengonfirmasi lagi. */
export function useSavePhoto() {
  const client = useQueryClient();
  const sent = useRef<{ photo: Blob; uploadId: string } | null>(null);
  return useGuardedWrite({
    send: async (photo: Blob, headers) => {
      if (sent.current?.photo !== photo) {
        const { data } = await apiSend(
          "POST",
          `${PATH}/uploads`,
          undefined,
          photoUploadResponseSchema,
          headers,
        );
        await sendFile(data, photo);
        sent.current = { photo, uploadId: data.uploadId };
      }
      const { uploadId } = sent.current;
      return apiSend("PUT", PATH, { uploadId }, confirmPhotoResponseSchema, headers);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: CONSULTANTS }),
  });
}

export function useRemovePhoto() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: (_: undefined, headers) => apiDelete(PATH, headers),
    onSuccess: () => client.invalidateQueries({ queryKey: CONSULTANTS }),
  });
}
