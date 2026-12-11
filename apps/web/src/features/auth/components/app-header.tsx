import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TopNav, TopNavHeading, TopNavItem } from "@astryxdesign/core/TopNav";
import { useRouterState } from "@tanstack/react-router";

import { can, roleLabels } from "#/features/auth/permissions";
import { isUnauthorized } from "#/features/auth/session";
import { useLogout } from "#/features/auth/use-logout";
import type { CurrentUser } from "#/lib/api/types.gen";

export const AppHeader = ({ user }: { user: CurrentUser }) => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const logout = useLogout();

  return (
    <>
      <TopNav
        endContent={
          <HStack gap={4} vAlign="center">
            <VStack gap={0} hAlign="end">
              <Text type="body" weight="bold">
                {user.name}
              </Text>
              <Text type="body" color="secondary" size="sm">
                {roleLabels[user.role]}
              </Text>
            </VStack>
            <Button
              isLoading={logout.isPending}
              label="Log out"
              onClick={() => {
                logout.mutate({});
              }}
              variant="ghost"
            />
          </HStack>
        }
        heading={<TopNavHeading heading="ClaimFlow" headingHref="/" />}
        label="Main navigation"
        startContent={
          <>
            {can(user, "claim", "list") ? (
              <TopNavItem
                href="/claims"
                isSelected={pathname === "/claims"}
                label="My Claims"
              />
            ) : null}
            {can(user, "claim", "create") ? (
              <TopNavItem href="/claims/new" label="New Claim" />
            ) : null}
            {can(user, "review", "list") ? (
              <TopNavItem
                href="/reviews"
                isSelected={pathname === "/reviews"}
                label="Review Queue"
              />
            ) : null}
            {can(user, "finance", "list") ? (
              <TopNavItem
                href="/finance"
                isSelected={pathname === "/finance"}
                label="Finance Queue"
              />
            ) : null}
            <TopNavItem
              href="/all-claims"
              isSelected={pathname === "/all-claims"}
              label="All Claims"
            />
            {can(user, "report", "read") ? (
              <TopNavItem
                href="/reports"
                isSelected={pathname === "/reports"}
                label="Summary"
              />
            ) : null}
          </>
        }
      />
      {logout.isError && !isUnauthorized(logout.error) ? (
        <Banner
          description="Your session is still active. Try again."
          status="error"
          title="Could not log out."
        />
      ) : null}
    </>
  );
};
