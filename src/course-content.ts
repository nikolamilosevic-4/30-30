/** Hosted course material is supplied only after authenticated membership checks. */
import { localContent } from "./local-content";
export type CoursePackages = Record<string, unknown>;
declare global {
  var roadTo30Content: CoursePackages | undefined;
}
export function coursePackage(id: string): unknown {
  const value = (globalThis.roadTo30Content ?? localContent)[id];
  if (!value)
    throw Error(
      "Course content is unavailable. Sign in and retry loading your courses.",
    );
  return value;
}
