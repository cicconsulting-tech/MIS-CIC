import { CLIENT_IMPORT_COLUMNS } from "@cic/contracts";
import { ImportWizard, ImportWizardButton } from "@/components/organisms/ImportWizard";
import { useImportClients } from "../../api";
import { previewClientImport } from "../../import/client-import";

export function ClientImport() {
  return <ImportWizardButton dialog={(onClose) => <ClientImportDialog onClose={onClose} />} />;
}

function ClientImportDialog({ onClose }: { onClose: () => void }) {
  const write = useImportClients();
  return (
    <ImportWizard
      title="Impor klien"
      description="Setiap baris membuat klien baru di tahap Lead masuk. Nomor WA dan nama usaha yang sama dilewati sebagai kemungkinan duplikat; data yang ada tidak diubah."
      itemLabel="klien"
      templateFilename="template-klien.csv"
      columns={CLIENT_IMPORT_COLUMNS}
      preview={previewClientImport}
      write={write}
      onClose={onClose}
    />
  );
}
