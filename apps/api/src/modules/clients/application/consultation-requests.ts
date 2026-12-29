import {
  type ConsultationForm,
  type CreateConsultationRequest,
  checkRequestAnswers,
  type OwnRequests,
  phoneE164Schema,
  type RequestAnswers,
  type RequestSection,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError, ConflictError, ValidationError } from "../../../kernel/app-error";
import { requireCompleteMemberProfile } from "../../identity/public";
import type { ConsultationRequests, FirstClient } from "./request-ports";

type Profile = Parameters<typeof requireCompleteMemberProfile>[0];
type Dependencies = {
  requests: ConsultationRequests;
  readProfile: (userId: string) => Promise<Profile>;
  /** Null selama pengajuan tertutup di lingkungan ini. */
  currentForm: () => ConsultationForm | null;
  newId: () => string;
  now: () => number;
};

/** Pengajuan pertama yang bersamaan: yang kalah mencoba lagi memakai klien yang baru dibuat. */
const ATTEMPTS = 3;

/** Jawaban yang terisi, dikelompokkan menurut bagiannya. */
function answersBySection(form: ConsultationForm, answers: RequestAnswers) {
  const sections: Partial<Record<RequestSection, RequestAnswers>> = {};
  for (const { key, section } of form.questions) {
    const answer = answers[key];
    if (answer === undefined || answer === "" || (Array.isArray(answer) && answer.length === 0))
      continue;
    sections[section] = { ...sections[section], [key]: answer };
  }
  return Object.fromEntries(
    Object.entries(sections).map(([section, values]) => [section, JSON.stringify(values)]),
  ) as Partial<Record<RequestSection, string>>;
}

/** Formulirnya sudah diperiksa, jadi ketiga isian wajib ini pasti ada. */
function firstClient(answers: RequestAnswers, cityCode: string | null, newId: () => string) {
  return {
    id: newId(),
    entryId: newId(),
    businessName: String(answers.businessName),
    ownerName: String(answers.ownerName),
    ownerPhoneE164: phoneE164Schema.parse(answers.whatsapp),
    cityCode,
  } satisfies FirstClient;
}

export function createSubmitConsultationRequest(deps: Dependencies) {
  const { requests, readProfile, currentForm, newId, now } = deps;
  return async (
    { userId }: Actor,
    { requestId, programKey, formVersion, answers }: CreateConsultationRequest,
  ): Promise<{ status: "created" | "existing"; id: string }> => {
    const form = currentForm();
    if (!form) throw new BusinessRuleError("Pengajuan konsultasi belum dibuka.");
    const profile = await readProfile(userId);
    const answeredCity = typeof answers.city === "string" && answers.city ? answers.city : null;
    const cityCode = answeredCity ?? profile.cityCode;

    for (let attempt = 1; ; attempt += 1) {
      const context = await requests.load({
        memberId: profile.id,
        idempotencyKey: requestId,
        programKey,
        cityCode,
      });
      if (context.savedId) return { status: "existing", id: context.savedId };

      requireCompleteMemberProfile(profile);
      if (!context.hasConsent)
        throw new BusinessRuleError(
          "Pengajuan membutuhkan persetujuan pemrosesan data pribadi yang berlaku.",
        );
      if (formVersion !== form.version)
        throw new ConflictError("Formulir sudah diperbarui. Muat ulang halaman ini.");
      const problems = checkRequestAnswers(form, answers);
      if (!context.programId) problems.programKey = "Pilih layanan yang tersedia.";
      if (answeredCity && !context.hasCity) problems.city ??= "Pilih kota atau kabupaten.";
      if (!context.programId || Object.keys(problems).length > 0)
        throw new ValidationError(problems);

      const id = newId();
      try {
        await requests.save(
          {
            id,
            memberId: profile.id,
            userId,
            idempotencyKey: requestId,
            program: { id: context.programId, key: programKey },
            formVersion,
            sections: answersBySection(form, answers),
            at: now(),
          },
          context.clientId
            ? { id: context.clientId }
            : { first: firstClient(answers, cityCode, newId) },
        );
        return { status: "created", id };
      } catch (error) {
        if (!(error instanceof ConflictError) || attempt >= ATTEMPTS) throw error;
      }
    }
  };
}

export function createListOwnConsultationRequests({
  requests,
  currentForm,
}: Pick<Dependencies, "requests" | "currentForm">) {
  return async ({ userId }: Actor): Promise<OwnRequests> => ({
    ...(await requests.listOwn(userId)),
    formVersion: currentForm()?.version ?? null,
  });
}
