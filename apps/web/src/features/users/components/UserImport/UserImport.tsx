import { USER_IMPORT_COLUMNS } from "@cic/contracts";
import { ImportWizard, ImportWizardButton } from "@/components/organisms/ImportWizard";
import { useImportUsers } from "../../api";
import { previewUserImport } from "../../import/user-import";

export function UserImport() {
  return <ImportWizardButton dialog={(onClose) => <UserImportDialog onClose={onClose} />} />;
}

function UserImportDialog({ onClose }: { onClose: () => void }) {
  const write = useImportUsers();
  return (
    <ImportWizard
      title="Impor pengguna"
      description="Akun dibuat nonaktif, lalu diaktifkan satu per satu di layar ini. Peran yang bisa diimpor: Manajemen, Operasional, QA, dan Marketing; pisahkan dengan titik koma."
      itemLabel="pengguna"
      templateFilename="template-pengguna.csv"
      columns={USER_IMPORT_COLUMNS}
      preview={previewUserImport}
      write={write}
      onClose={onClose}
    />
  );
}
