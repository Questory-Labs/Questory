import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type { PrivacyViewer, SharedProfile } from "@questorylabs/shared";

export type ProfilePreviewViewProps = {
  viewer: PrivacyViewer;
  setViewer: (viewer: PrivacyViewer) => void;
  profile: UseResourceResult<SharedProfile>;
};
