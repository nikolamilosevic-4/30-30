import type { PlayerSummary } from "./academic";
import type { CommunityGateway } from "./community";
import type { Profile, ProfileDetails, ProfileBackup } from "./profiles";

export const GROUP_PLAYER_LIMIT = 25;

/** Contract for the future authenticated backend, NOT evidence of a current online service.
 * The server derives player/group IDs from its session, enforces the group-wide limit
 * transactionally, and never accepts a visible profile selection as authentication.
 */
export interface SharedGroupGateway {
  readonly scope: "shared";
  readonly community: CommunityGateway;
  authenticatedPlayer(): Promise<{ playerId: string; groupId: string } | null>;
  publicPlayers(): Promise<PlayerSummary[]>;
  subscribePublicChanges(onChange: () => void): () => void;
  /** Private endpoints always operate on the authenticated player only. */
  myProfile(): Promise<Profile>;
  createMyProfile(
    details: ProfileDetails,
    idempotencyKey: string,
  ): Promise<Profile>;
  saveMyProfile(profile: Profile, expectedRevision: number): Promise<Profile>;
  exportMyBackup(): Promise<ProfileBackup>;
}
