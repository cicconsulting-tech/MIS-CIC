import { describe, expect, it } from "vitest";
import { errorCategory } from "./error-category";

const named = (name: string, message = "rahasia") => Object.assign(new Error(message), { name });

describe("errorCategory", () => {
  it.each([
    [
      "database-constraint",
      new Error("D1_ERROR: UNIQUE constraint failed: users.email: SQLITE_CONSTRAINT"),
    ],
    ["database-busy", new Error("D1_ERROR: SQLITE_BUSY")],
    ["database", new Error("D1_ERROR: no such column: x: SQLITE_ERROR")],
    ["login-token", named("JWTExpired")],
    ["login-token", named("JOSEAlgNotAllowed")],
    ["invalid-data", named("ZodError")],
    ["timeout", named("TimeoutError")],
    ["network", new TypeError("fetch failed")],
    ["code", new TypeError("x is undefined")],
    ["unknown", named("rahasia-nama")],
    ["unknown", "teks rahasia"],
  ])("%s", (category, error) => {
    expect(errorCategory(error)).toBe(category);
  });
});
