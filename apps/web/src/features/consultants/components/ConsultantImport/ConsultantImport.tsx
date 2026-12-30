import { CONSULTANT_IMPORT_COLUMNS } from "@cic/contracts";
import { ImportWizard, ImportWizardButton } from "@/components/organisms/ImportWizard";
import { useImportConsultants } from "../../api";
import { previewConsultantImport } from "../../import/consultant-import";

export function ConsultantImport() {
  return <ImportWizardButton dialog={(onClose) => <ConsultantImportDialog onClose={onClose} />} />;
}

function ConsultantImportDialog({ onClose }: { onClose: () => void }) {
  const write = useImportConsultants();
  return (
    <ImportWizard
      title="Impor konsultan"
      description="Setiap baris membuat akun nonaktif beserta profilnya. Judul kolom dan kodenya sama dengan berkas Ekspor CSV."
      itemLabel="konsultan"
      templateFilename="template-konsultan.csv"
      columns={CONSULTANT_IMPORT_COLUMNS}
      preview={previewConsultantImport}
      write={write}
      onClose={onClose}
    />
  );
}
