import type { ClientDetail } from "@cic/contracts";
import { DescriptionItem } from "@/components/molecules/DescriptionList";
import { FieldGroupSection } from "@/components/molecules/FieldGroupSection";

type Groups = ClientDetail["groups"];
type Props = {
  groups: Pick<
    Groups,
    "identity" | "business" | "staffing" | "operations" | "financial" | "performance"
  >;
  /** Diisi hanya bila pengguna ini memang menerima ringkasan kliennya. */
  sector?: string | null | undefined;
};

/**
 * Kelompok data klien. Yang tidak dikirim server tidak ditampilkan sama sekali, juga tidak sebagai
 * kosong. Dipakai rincian klien, dan data yang dibuka konsultan lewat delegasi.
 */
export function ClientDataGroups({ groups, sector }: Props) {
  const { identity, business, staffing, operations, financial, performance } = groups;
  return (
    <>
      {identity && (
        <FieldGroupSection title="Pemilik">
          <DescriptionItem label="Nama">{identity.ownerName}</DescriptionItem>
          <DescriptionItem label="WA">{identity.ownerPhoneE164}</DescriptionItem>
          <DescriptionItem label="Jabatan">{identity.ownerPosition}</DescriptionItem>
        </FieldGroupSection>
      )}
      {business && (
        <FieldGroupSection title="Profil usaha">
          {sector !== undefined && <DescriptionItem label="Bidang usaha">{sector}</DescriptionItem>}
          <DescriptionItem label="Kepemilikan">{business.ownership?.label}</DescriptionItem>
          <DescriptionItem label="Bentuk usaha">{business.legalForm?.label}</DescriptionItem>
          <DescriptionItem label="Masa usaha">{business.businessAge?.label}</DescriptionItem>
          <DescriptionItem label="Lokasi">{business.city?.label}</DescriptionItem>
          <DescriptionItem label="Jumlah karyawan">{business.employeeCount}</DescriptionItem>
          <DescriptionItem label="Jumlah cabang">{business.branchCount}</DescriptionItem>
        </FieldGroupSection>
      )}
      {staffing && (
        <FieldGroupSection title="SDM">
          <DescriptionItem label="Skema imbalan">{staffing.payScheme?.label}</DescriptionItem>
          <DescriptionItem label="Tugas jelas sejak awal">
            {staffing.dutyClarity?.label}
          </DescriptionItem>
        </FieldGroupSection>
      )}
      {operations && (
        <FieldGroupSection title="Operasional">
          <DescriptionItem label="Pengelola harian">
            {operations.dailyManager?.label}
          </DescriptionItem>
        </FieldGroupSection>
      )}
      {financial && (
        <FieldGroupSection title="Keuangan">
          <DescriptionItem label="Omzet per bulan">{financial.revenueRange?.label}</DescriptionItem>
          <DescriptionItem label="Sumber modal">{financial.capitalSource?.label}</DescriptionItem>
        </FieldGroupSection>
      )}
      {performance && (
        <FieldGroupSection title="Kinerja">
          <DescriptionItem label="Fase usaha">{performance.operatingPhase?.label}</DescriptionItem>
          <DescriptionItem label="Model bisnis">
            {performance.businessModel && (
              <span className="whitespace-pre-line">{performance.businessModel}</span>
            )}
          </DescriptionItem>
        </FieldGroupSection>
      )}
    </>
  );
}
