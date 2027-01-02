import { meResponseSchema, type Permission, type Scope } from "@cic/contracts";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGetUnbound, authPost } from "@/lib/api-client";

const ME = ["me"];
const LOGOUT = ["logout"];

/** Pengguna yang sedang login. Error 401 berarti belum login. */
export function useMe() {
  return useQuery({
    queryKey: ME,
    queryFn: ({ signal }) => apiGetUnbound("/me", meResponseSchema, { signal }),
    select: (response) => response.data,
    staleTime: 60_000,
  });
}

/**
 * Hanya untuk menyembunyikan menu dan tombol. Pengaman sebenarnya adalah `requires()` di API.
 * Dengan `scope`: `all` untuk layar pengelola, dan `own` untuk layar milik sendiri. Orang yang
 * berperan pengelola sekaligus konsultan mendapat keduanya.
 */
export function useCan(): (permission: Permission, scope?: Scope) => boolean {
  const { data } = useMe();
  return (permission, scope) => {
    if (!data?.permissions.includes(permission)) return false;
    if (scope === "own") return data.ownPermissions.includes(permission);
    return scope === undefined || data.scopes[permission] === scope;
  };
}

/** Jawabannya bisa hilang di jalan sesudah sesinya dicabut, jadi pesannya tidak memastikan. */
export const LOGOUT_FAILED =
  "Keluar belum berhasil. Akun Anda mungkin masih masuk di perangkat ini. Tekan Keluar sekali lagi.";

/**
 * Keluar. Tombolnya ada di menu samping dan, di HP, di menu akun; keduanya memakai proses yang sama,
 * jadi yang sudah berjalan tidak dikirim lagi dan kedua tombol ikut nonaktif.
 */
export function useLogout(signIn = "/app/masuk") {
  const client = useQueryClient();
  const running = useIsMutating({ mutationKey: LOGOUT }) > 0;
  const { mutate, isSuccess, isError } = useMutation({
    mutationKey: LOGOUT,
    // Tanpa ini, saat offline permintaannya ditahan diam-diam dan tombolnya terkunci.
    networkMode: "always",
    mutationFn: () => authPost("/logout"),
    // Data pengguna sebelumnya tidak boleh tertinggal di layar atau di memori.
    onSuccess: () => {
      client.clear();
      window.location.assign(signIn);
    },
  });
  return {
    logout: () => {
      if (client.isMutating({ mutationKey: LOGOUT }) === 0) mutate();
    },
    // Tetap nonaktif sesudah berhasil, sampai halamannya berganti.
    pending: running || isSuccess,
    /** Untuk ditampilkan dengan `role="alert"` di dekat tombol yang ditekan. */
    problem: isError ? LOGOUT_FAILED : null,
  };
}
