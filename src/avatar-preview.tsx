import { AvatarStudio } from "./avatar-studio";
export default function AvatarPreview({ avatarId }: { avatarId: string }) {
  return <AvatarStudio avatarId={avatarId} interactive />;
}
