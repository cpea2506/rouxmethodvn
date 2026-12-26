import type { Failure, StudioError } from "./lessons.ts";
import { say, type StudioKey } from "./messages.ts";

export interface Alert {
    key: StudioKey;
    detail?: string;
}

const WORDS: Record<Exclude<Failure, "changed">, StudioKey> = {
    meanwhile: "failedMeanwhile",
    outdated: "failedOutdated",
    linking: "failedLinking",
    busy: "failedBusy",
    invalid: "failedInvalid",
    build: "failedBuild",
    server: "failedServer",
    forbidden: "failedForbidden",
    unpublished: "failedUnpublished",
    lastPublisher: "failedLastPublisher",
    offline: "failedOffline",
    linked: "failedLinked",
    fixed: "isFixed",
    parent: "failedParent",
    exists: "failedExists",
    picture: "failedPicture",
    embedAddress: "failedEmbedAddress",
    embedSilent: "failedEmbedSilent",
    embedClosed: "failedEmbedClosed",
};

/** Failures whose detail helps the writer, and is not only for the console. */
const DETAILED = new Set<Failure>(["invalid", "build", "linked", "linking"]);
/** Failures after which the menu here may no longer be the one that is kept. */
const UNSETTLING = new Set<Failure>(["build", "outdated", "meanwhile"]);

export const isUnsettling = (failure: Failure): boolean => UNSETTLING.has(failure);

export const alertOf = ({ failure, message }: StudioError): Alert => ({
    // A newer server may name a failure that this page does not know yet.
    key: (WORDS as Partial<Record<Failure, StudioKey>>)[failure] ?? "failedServer",
    detail: DETAILED.has(failure) ? message : undefined,
});

export const textOf = ({ key, detail }: Alert): string => [say(key), detail].filter(Boolean).join(" ");
