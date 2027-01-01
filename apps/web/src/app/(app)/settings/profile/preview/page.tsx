import { ProfilePreviewController } from "@/modules/social/preview/social.preview.controller";
import { ProfilePreviewView } from "@/modules/social/preview/social.preview.view";

const ProfilePreviewPage = () => (
  <ProfilePreviewController>
    <ProfilePreviewView />
  </ProfilePreviewController>
);

export default ProfilePreviewPage;
