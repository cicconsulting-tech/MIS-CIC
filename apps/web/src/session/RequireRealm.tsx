import type { Realm } from "@cic/contracts";
import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { ApiError } from "@/lib/api-client";
import { useMe } from "./session";

export function RequireRealm({ realm, children }: { realm: Realm; children: ReactNode }) {
  const me = useMe();
  if (me.isPending)
    return (
      <p role="status" className="p-6">
        Memuat...
      </p>
    );
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      return <Navigate to={realm === "member" ? "/portal/masuk" : "/app/masuk"} replace />;
    }
    return (
      <main className="p-6">
        <ErrorNotice error={me.error} onRetry={() => me.refetch()} />
      </main>
    );
  }
  if (me.data.realm !== realm) {
    return <Navigate to={me.data.realm === "member" ? "/portal" : "/app"} replace />;
  }
  return children;
}
