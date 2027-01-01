import { CatchUpController } from "@/modules/social/catch-up/social.catch-up.controller";
import { CatchUpView } from "@/modules/social/catch-up/social.catch-up.view";

const CatchUpPage = () => (
  <CatchUpController>
    <CatchUpView />
  </CatchUpController>
);

export default CatchUpPage;
