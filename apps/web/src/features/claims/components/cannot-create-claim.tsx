import { PageHeader } from "#/components/page-header";

// The page for a member without the claim:create permission, such as a Finance Officer (BR-15). It shows no form.
export const CannotCreateClaim = () => (
  <PageHeader
    description="Your account has no assigned reviewer, so it cannot submit claims."
    title="You can't create claims."
  />
);
