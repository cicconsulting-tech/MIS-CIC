import {
  checkRequestAnswers,
  createConsultationRequestSchema,
  type ConsultationForm as FormDefinition,
  type MemberProfileData,
  type OwnRequests,
  type RequestAnswer,
  type RequestAnswers,
  requestSectionSchema,
  requestSectionTitles,
  visibleQuestions,
} from "@cic/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SelectField } from "@/components/molecules/FormField";
import { useToast } from "@/components/molecules/Toast";
import { ConfirmDialog } from "@/components/organisms/Dialog";
import { ApiError } from "@/lib/api-client";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { ConsultationQuestion } from "./ConsultationQuestion";
import { useSubmitMemberRequest } from "./member-requests-api";

const sections = requestSectionSchema.options;
const focusHeading = (node: HTMLHeadingElement | null) => {
  node?.focus();
};

function visibleAnswers(form: FormDefinition, answers: RequestAnswers): RequestAnswers {
  const visible = new Set(visibleQuestions(form, answers).map(({ key }) => key));
  return Object.fromEntries(Object.entries(answers).filter(([key]) => visible.has(key)));
}

function answersMatch(left: RequestAnswer | undefined, right: RequestAnswer | undefined) {
  if (Array.isArray(left)) {
    if (!Array.isArray(right)) return left.length === 0 && right === undefined;
    return left.length === right.length && left.every((answer) => right.includes(answer));
  }
  return left === right;
}

export function ConsultationForm({
  form,
  profile,
  programs,
  onCancel,
  onSaved,
}: {
  form: FormDefinition;
  profile: MemberProfileData;
  programs: OwnRequests["programs"];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState(0);
  const [program, setProgram] = useState("");
  const [initialProvince] = useState(profile.provinceCode ?? "");
  const [province, setProvince] = useState(initialProvince);
  const [initialAnswers] = useState<RequestAnswers>(() =>
    visibleAnswers(
      form,
      Object.fromEntries(
        form.questions.flatMap(({ key, prefill }) => {
          const value = prefill ? profile[prefill] : null;
          return value ? [[key, value]] : [];
        }),
      ),
    ),
  );
  const [answers, setAnswers] = useState(initialAnswers);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sendError, setSendError] = useState<unknown>(null);
  const submitting = useRef(false);
  const send = useSubmitMemberRequest();
  const toast = useToast();
  const client = useQueryClient();
  const section = sections[step - 1];
  const questions = visibleQuestions(form, answers);
  const final = step === sections.length;
  const dirty =
    program !== "" ||
    province !== initialProvince ||
    form.questions.some(({ key }) => !answersMatch(answers[key], initialAnswers[key]));
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      // Logout clears the session before redirecting out of the app.
      if (!client.getQueryData(["me"])) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [client, dirty]);

  function requestCancel() {
    if (dirty) setConfirmCancel(true);
    else onCancel();
  }

  function change(key: string, answer: RequestAnswer | undefined) {
    setAnswers((previous) => {
      const next = { ...previous };
      if (answer === undefined || answer === "") delete next[key];
      else next[key] = answer;
      return visibleAnswers(form, next);
    });
    setErrors((previous) => ({ ...previous, [key]: "" }));
    setSendError(null);
  }

  function goToError(fields: Record<string, string>) {
    const first = questions.find(({ key }) => Object.hasOwn(fields, key));
    if (first) setStep(sections.indexOf(first.section) + 1);
    setErrors(fields);
  }

  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setSendError(null);
    if (!programs.some(({ key }) => key === program)) {
      setErrors({ programKey: "Pilih layanan terlebih dahulu." });
      setStep(0);
      return;
    }
    if (!section) {
      setErrors({});
      setStep(1);
      return;
    }

    const payload = createConsultationRequestSchema.safeParse({
      requestId,
      programKey: program,
      formVersion: form.version,
      answers: visibleAnswers(form, answers),
    });
    if (!payload.success) {
      const fields: Record<string, string> = {};
      for (const issue of payload.error.issues) {
        const key = issue.path[0] === "answers" ? issue.path[1] : undefined;
        if (typeof key === "string") fields[key] ??= "Periksa kembali isian ini.";
      }
      goToError(fields);
      if (!Object.keys(fields).length) setSendError(new Error("Invalid consultation answers"));
      return;
    }

    const problems = checkRequestAnswers(form, payload.data.answers);
    if (!final) {
      const currentProblems: Record<string, string> = {};
      for (const question of questions) {
        const message = problems[question.key];
        if (question.section === section && message) currentProblems[question.key] = message;
      }
      setErrors(currentProblems);
      if (!Object.keys(currentProblems).length) setStep(step + 1);
      return;
    }
    if (Object.keys(problems).length) {
      goToError(problems);
      return;
    }

    submitting.current = true;
    try {
      await send.mutateAsync(payload.data);
      if (send.isCurrent()) onSaved();
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      if (!send.isCurrent()) return;
      if (error instanceof ApiError) goToError(error.fields);
      setSendError(error);
    } finally {
      submitting.current = false;
      send.reset();
    }
  }

  return (
    <form
      noValidate
      autoComplete="off"
      onSubmit={(event) => void next(event)}
      className="grid gap-4 rounded-panel border border-line bg-surface p-4 sm:p-6"
    >
      <h2
        key={step}
        ref={focusHeading}
        tabIndex={-1}
        className="font-display text-xl font-semibold"
      >
        {section ? requestSectionTitles[section] : "Pilih layanan"}
      </h2>
      {section && (
        <p className="text-sm text-ink-soft">
          Bagian {step} dari {sections.length}
        </p>
      )}
      <fieldset disabled={send.isPending} className="grid min-w-0 gap-4">
        {!section && (
          <SelectField
            label="Layanan (wajib)"
            value={program}
            error={errors.programKey}
            required
            choices={[
              { value: "", label: "Pilih layanan" },
              ...programs.map(({ key, name }) => ({ value: key, label: name })),
            ]}
            onChange={(event) => {
              setProgram(event.target.value);
              setErrors({});
            }}
          />
        )}
        {section === "consent" && (
          <p>
            Pernyataan nomor 37 menjelaskan batas sesi awal. Persetujuan pemrosesan data pribadi
            dicatat secara terpisah.
          </p>
        )}
        {questions
          .filter((question) => question.section === section)
          .map((question) => (
            <ConsultationQuestion
              key={question.key}
              question={question}
              answer={answers[question.key]}
              error={errors[question.key]}
              onChange={(answer) => change(question.key, answer)}
              province={province}
              onProvinceChange={setProvince}
            />
          ))}
      </fieldset>
      {Object.values(errors).some(Boolean) && (
        <p role="alert" className="text-danger">
          Periksa isian yang ditandai.
        </p>
      )}
      {sendError != null && <ErrorNotice error={sendError} />}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" disabled={send.isPending} onClick={requestCancel}>
          Batal
        </Button>
        {step > 0 && (
          <Button
            type="button"
            variant="secondary"
            disabled={send.isPending}
            onClick={() => {
              setStep(step - 1);
              setErrors({});
              setSendError(null);
            }}
          >
            Sebelumnya
          </Button>
        )}
        <Button type="submit" busy={send.isPending}>
          {final ? "Kirim pengajuan" : "Lanjut"}
        </Button>
      </div>
      {(confirmCancel || blocker.state === "blocked") && (
        <ConfirmDialog
          title="Tinggalkan formulir pengajuan?"
          message="Perubahan yang belum dikirim akan hilang jika Anda meninggalkan formulir ini."
          confirmLabel="Buang perubahan"
          busy={false}
          onClose={() => {
            setConfirmCancel(false);
            if (blocker.state === "blocked") blocker.reset();
          }}
          onConfirm={() => {
            if (blocker.state === "blocked") blocker.proceed();
            else onCancel();
          }}
        />
      )}
    </form>
  );
}
