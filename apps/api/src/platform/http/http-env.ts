import type { SessionActor } from "../../kernel/actor";

export type HttpEnv = {
  Bindings: Env;
  Variables: { requestId: string; actor: SessionActor };
};
