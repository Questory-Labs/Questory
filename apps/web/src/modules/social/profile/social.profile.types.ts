import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type { FriendProfile, ProfileCompare } from "@questorylabs/shared";
import type { RecommendState } from "@/hooks/useRecommend";

export type FriendProfileDialog = "recommend" | "remove" | null;

export type FriendProfileViewProps = {
  friendId: string;
  profile: UseResourceResult<FriendProfile>;
  notFriends: boolean;
  compare: UseResourceResult<ProfileCompare>;
  recommend: RecommendState;
  dialog: FriendProfileDialog;
  openRecommend: () => void;
  openRemove: () => void;
  closeDialog: () => void;
  remove: () => void;
  removing: boolean;
  removeError: string | null;
};
