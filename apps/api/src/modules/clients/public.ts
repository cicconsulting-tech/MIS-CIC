/** Yang boleh dipakai modul lain dari clients. */
export {
  CLIENT_IS_CLOSED,
  NOT_YET_QUALIFIED,
  READY_FOR_ASSESSMENT,
} from "./infrastructure/client-conditions";
/** Kolom dan bentuk setiap kelompok data. Alias tabelnya `c`. Haknya diperiksa pemanggil. */
export { clientGroupColumns, readClientGroups } from "./infrastructure/d1-client-reader";
