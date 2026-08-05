"use client";

/*
 * Landing SECTION 2 - the feature showcases, structured exactly like creed.md's
 * below-hero storytellers:
 *
 *  1. "How warg works": three alternating LoopRows on flat colour plates, each
 *     an auto-playing narrative demo (record -> hold -> undo).
 *  2. "Hold everything or nothing": a 2-up of PlateCards (rule toggle you can
 *     flip, tamper detection that plays itself).
 *  3. "Live in minutes": the numbered 3-up (connect, stream, guard).
 *
 * Every demo card is a fixed width on a uniform plate height, so rows read as
 * one system; all animation is transform/opacity/height inside a stable card.
 */

import {
  ConnectDemo,
  GuardDemo,
  HoldDemo,
  RecordDemo,
  RuleToggleDemo,
  StreamDemo,
  TamperDemo,
  UndoDemo,
} from "@/components/marketing/landing/demos";
import {
  LandingSectionHeading,
  LoopRow,
  PlateCard,
} from "@/components/marketing/landing/demo-kit";

/* The headline storyteller: warg's loop (record -> hold -> undo) told as three
 * alternating rows, each a live auto-playing demo on a flat colour plate. */
export function HowWargWorksSection() {
  return (
    <section className="px-6 py-24 md:px-10 md:py-28 lg:px-12">
      <LandingSectionHeading
        headline="How warg works"
        subline="The accountability layer every agent action runs through."
      />

      <div className="mx-auto mt-12 max-w-5xl space-y-5 md:mt-16 md:space-y-6">
        <LoopRow
          title="Every action becomes evidence"
          body="Your agent works exactly as before. warg records each call as a tamper-evident receipt, hashed and chained to the one before it as it lands."
          plate="var(--plate-indigo)"
        >
          <RecordDemo />
        </LoopRow>
        {/* Copy left, demo right, every row — one structure, no side-swapping. */}
        <LoopRow
          title="Risky moves wait for you"
          body="Describe what needs a human in plain language. When an action crosses the line, warg holds it mid-flight until someone says go."
          plate="var(--plate-amber)"
        >
          <HoldDemo />
        </LoopRow>
        <LoopRow
          title="And anything can be walked back"
          body="warg maps what each action touched and reverses the damage in dependency order, stopping exactly where commits become final."
          plate="var(--plate-mint)"
        >
          <UndoDemo />
        </LoopRow>
      </div>
    </section>
  );
}

export function HoldEverythingSection() {
  return (
    <section className="px-6 py-20 md:px-10 md:py-24 lg:px-12">
      <div className="mx-auto max-w-5xl">
        <LandingSectionHeading
          headline="Hold everything or nothing"
          subline="Approve every risky call, or let trusted agents run."
        />

        <div className="mt-12 grid items-stretch gap-5 md:grid-cols-2">
          <PlateCard
            plateColor="var(--plate-sky)"
            title="You decide what executes."
            body="Flip a rule between hold and alert. warg enforces it at the gateway before the tool ever fires."
          >
            <RuleToggleDemo />
          </PlateCard>
          <PlateCard
            plateColor="var(--plate-rose)"
            delay={0.08}
            title="Tampering has nowhere to hide."
            body="Every record is recomputed on read. Change one byte and the break is named, instantly."
          >
            <TamperDemo />
          </PlateCard>
        </div>
      </div>
    </section>
  );
}

export function LiveInMinutesSection() {
  return (
    <section className="px-6 py-24 md:px-10 md:py-28 lg:px-12">
      <LandingSectionHeading
        headline="Live in minutes"
        subline="Three steps to full accountability. No code changes."
      />

      <div className="mx-auto mt-14 grid max-w-6xl items-start gap-5 lg:grid-cols-3">
        <PlateCard
          plateColor="var(--plate-indigo)"
          number="1"
          numberColor="var(--ink-indigo)"
          title="Point your agent at warg"
          body="Swap one base URL. Your code, your provider, and your responses stay the same."
          square
        >
          <ConnectDemo />
        </PlateCard>
        <PlateCard
          plateColor="var(--plate-sky)"
          number="2"
          numberColor="var(--ink-indigo)"
          delay={0.08}
          title="Watch actions stream"
          body="Every call lands in the console as verified evidence, in real time."
          square
        >
          <StreamDemo />
        </PlateCard>
        <PlateCard
          plateColor="var(--plate-mint)"
          number="3"
          numberColor="var(--ink-indigo)"
          delay={0.16}
          title="Set your guardrails"
          body="Describe what needs a human in plain language. warg enforces it everywhere."
          square
        >
          <GuardDemo />
        </PlateCard>
      </div>
    </section>
  );
}
