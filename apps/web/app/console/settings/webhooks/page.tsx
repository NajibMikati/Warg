"use client";

/*
 * SETTINGS ▸ WEBHOOKS, the canonical home for outbound webhooks. Today warg
 * sends one: the COMPENSATION webhook (a signed POST of the compensation context
 * to your endpoint when warg needs to undo an action). Real data via
 * /api/compensation-endpoints; the configure + test + signing-secret flow reuses
 * the same drawer the Connectors page uses, so there is one source of truth.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowSquareOut, Plus } from "@phosphor-icons/react";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  SettingsCard,
  StateRow,
  StatusChip,
  QuietButton,
  EmptyState,
  CardFooter,
} from "../ui";
import { Skeleton } from "@/components/ui/skeleton";
import { WebhookDrawer, type Endpoint } from "../connectors/outbound";
import { CONSOLE_ACCOUNT as ACCOUNT } from "@/lib/account";

export default function WebhooksPage() {
  const [endpoint, setEndpoint] = useState<Endpoint | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/compensation-endpoints?account_id=${ACCOUNT}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEndpoint(d.endpoint ?? null))
      .catch(() => setEndpoint(null));
  }, []);
  useEffect(load, [load]);

  const loading = endpoint === undefined;

  return (
    <ScaffoldContainer>
      <PageHeader
        title="Webhooks"
        description="Outbound HTTP that warg sends to your systems. Each delivery is signed so you can verify it came from warg."
      />

      <ScaffoldSection
        title="Compensation webhook"
        description="When warg needs to undo an action it can POST the compensation context to your endpoint, signed with HMAC-SHA256. Your service performs the inverse and replies."
      >
        <SettingsCard
          mode="list"
          footer={
            !loading && !endpoint ? (
              <CardFooter helper="warg signs every delivery; you verify with the signing secret.">
                <QuietButton onClick={() => setEditing(true)}>
                  <Plus size={13} weight="bold" className="mr-1" /> Add endpoint
                </QuietButton>
              </CardFooter>
            ) : undefined
          }
        >
          {loading ? (
            <div className="flex h-[56px] items-center gap-3 px-4">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3.5 w-56" />
                <Skeleton className="mt-1 h-2.5 w-40" />
              </div>
              <Skeleton className="h-[22px] w-16 rounded-full" />
            </div>
          ) : endpoint ? (
            <StateRow
              mono={false}
              name={endpoint.url}
              meta={`Signing secret ····${endpoint.secret_hint}`}
              trailing={
                <>
                  <StatusChip tone={endpoint.enabled ? "verified" : "neutral"}>
                    {endpoint.enabled ? "Enabled" : "Disabled"}
                  </StatusChip>
                  <QuietButton onClick={() => setEditing(true)}>Configure</QuietButton>
                </>
              }
            />
          ) : (
            <EmptyState>
              <p className="text-[13px] text-muted">
                No endpoint configured. Add one and warg will POST compensation context to it,
                signed, whenever it needs to undo an action.
              </p>
            </EmptyState>
          )}
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="How it works"
        description="The compensation webhook is the second executor warg tries, after in-process SDK handlers."
      >
        <SettingsCard>
          <p className="text-[13px] leading-relaxed text-muted">
            warg first tries an in-process SDK handler registered from your agent code. If none
            matches, it falls back to this webhook. The body carries the original action and the
            captured prior state so your service can compute the inverse.
          </p>
          <Link
            href="/docs/reversibility"
            className="inline-flex w-fit items-center gap-1 text-[13px] font-medium text-accent underline-offset-2 hover:underline"
          >
            Executed vs recorded compensation <ArrowSquareOut size={12} />
          </Link>
        </SettingsCard>
      </ScaffoldSection>

      {editing && (
        <WebhookDrawer
          existing={endpoint ?? null}
          onClose={() => setEditing(false)}
          onChanged={() => {
            setEditing(false);
            load();
          }}
        />
      )}
    </ScaffoldContainer>
  );
}
