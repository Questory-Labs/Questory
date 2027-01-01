import { FriendsPeopleController } from "@/modules/social/friends/social.friends.controller";
import { FriendsPeopleView } from "@/modules/social/friends/social.friends.view";

const FriendsPage = () => (
  <FriendsPeopleController>
    <FriendsPeopleView />
  </FriendsPeopleController>
);

export default FriendsPage;
