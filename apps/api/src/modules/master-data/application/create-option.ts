import type { CreateOption, Option } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ValidationError } from "../../../kernel/app-error";
import { NO_CODE, optionCode } from "../domain/option-code";
import type { OptionRepository } from "./ports";

type Dependencies = { options: OptionRepository; newId: () => string; now: () => number };

export function createCreateOption({ options, newId, now }: Dependencies) {
  return async (actor: Actor, { set, label }: CreateOption): Promise<Option> => {
    const code = optionCode(label);
    if (!code) throw new ValidationError({ label: NO_CODE });
    const option = { id: newId(), set, code, label };
    await options.insert({ ...option, createdAt: now() }, actor);
    return { ...option, isActive: true, version: 1 };
  };
}
