import { FriendProfileController } from "@/modules/social/profile/social.profile.controller";
import { FriendProfileView } from "@/modules/social/profile/social.profile.view";

const FriendProfilePage = () => (
  <FriendProfileController>
    <FriendProfileView />
  </FriendProfileController>
);

export default FriendProfilePage;
