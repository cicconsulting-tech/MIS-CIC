import { MEMBER_IMPORT_COLUMNS } from "@cic/contracts";
import { ImportWizard, ImportWizardButton } from "@/components/organisms/ImportWizard";
import { useImportMembers } from "../../api";
import { previewMemberImport } from "../../import/member-import";

export function MemberImport() {
  return <ImportWizardButton dialog={(onClose) => <MemberImportDialog onClose={onClose} />} />;
}

function MemberImportDialog({ onClose }: { onClose: () => void }) {
  const write = useImportMembers();
  return (
    <ImportWizard
      title="Impor Member"
      description="Akun dibuat nonaktif. Persetujuan pemrosesan data harus diberikan oleh Member sendiri."
      itemLabel="Member"
      templateFilename="template-member.csv"
      columns={MEMBER_IMPORT_COLUMNS}
      preview={previewMemberImport}
      write={write}
      onClose={onClose}
    />
  );
}
