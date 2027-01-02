import {
  type ConfirmPhoto,
  type ConsultantAvailability,
  type ConsultantVersion,
  confirmPhotoSchema,
  consultantAvailabilitySchema,
  type OwnConsultant,
  type PhotoUpload,
  type UpdateOwnConsultant,
  updateOwnConsultantSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

export type OwnProfileServices = {
  getOwnConsultant: (actor: Actor) => Promise<OwnConsultant | null>;
  updateOwnConsultant: (actor: Actor, input: UpdateOwnConsultant) => Promise<ConsultantVersion>;
  setOwnAvailability: (actor: Actor, input: ConsultantAvailability) => Promise<ConsultantVersion>;
  startPhotoUpload: (actor: Actor) => Promise<PhotoUpload>;
  confirmPhoto: (actor: Actor, input: ConfirmPhoto) => Promise<ConfirmPhoto>;
  removePhoto: (actor: Actor) => Promise<void>;
};

/** Profil milik pengguna yang masuk. Tidak menerima ID, jadi cakupan `own` sudah cukup. */
export function createOwnProfileRoutes(services: (env: Env) => OwnProfileServices): Hono<HttpEnv> {
  const canManage = requires("consultants.manage");

  return (
    new Hono<HttpEnv>()
      .get("/", requires("consultants.read"), sameActor, async (c) =>
        c.json({ data: await services(c.env).getOwnConsultant(c.get("actor")) }),
      )
      .patch("/", canManage, sameActor, validate("json", updateOwnConsultantSchema), async (c) =>
        c.json({
          data: await services(c.env).updateOwnConsultant(c.get("actor"), c.req.valid("json")),
        }),
      )
      .put(
        "/availability",
        canManage,
        sameActor,
        validate("json", consultantAvailabilitySchema),
        async (c) =>
          c.json({
            data: await services(c.env).setOwnAvailability(c.get("actor"), c.req.valid("json")),
          }),
      )
      // Berkasnya dikirim browser langsung ke penyimpanan, tidak pernah lewat Worker.
      .post("/photo/uploads", canManage, sameActor, async (c) =>
        c.json({ data: await services(c.env).startPhotoUpload(c.get("actor")) }, 201),
      )
      .put("/photo", canManage, sameActor, validate("json", confirmPhotoSchema), async (c) =>
        c.json({
          data: await services(c.env).confirmPhoto(c.get("actor"), c.req.valid("json")),
        }),
      )
      .delete("/photo", canManage, sameActor, async (c) => {
        await services(c.env).removePhoto(c.get("actor"));
        return c.body(null, 204);
      })
  );
}
