import { OPTION_IMPORT_COLUMNS } from "@cic/contracts";
import { ImportWizard, ImportWizardButton } from "@/components/organisms/ImportWizard";
import { useImportOptions } from "../../api";
import { previewOptionImport } from "../../import/option-import";

export function OptionImport() {
  return <ImportWizardButton dialog={(onClose) => <OptionImportDialog onClose={onClose} />} />;
}

function OptionImportDialog({ onClose }: { onClose: () => void }) {
  const write = useImportOptions();
  return (
    <ImportWizard
      title="Impor pilihan"
      description="Setiap baris menambah satu pilihan aktif. Tulis kelompoknya seperti di layar ini, misalnya Bidang usaha. Kodenya dibuat otomatis dan disebutkan di laporan hasil."
      itemLabel="pilihan"
      templateFilename="template-pilihan.csv"
      columns={OPTION_IMPORT_COLUMNS}
      preview={previewOptionImport}
      write={write}
      onClose={onClose}
    />
  );
}
