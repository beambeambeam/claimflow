import { AppShell } from "@astryxdesign/core/AppShell";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { VStack } from "@astryxdesign/core/Layout";
import { Link } from "@astryxdesign/core/Link";
import { Heading, Text } from "@astryxdesign/core/Text";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { LoginForm } from "#/features/auth/components/login-form";
import { getLandingPath } from "#/features/auth/landing";
import { getMeQueryKey } from "#/lib/api/@tanstack/react-query.gen";
import type { CurrentUserEnvelope } from "#/lib/api/types.gen";
import { isSafeRedirect } from "#/lib/redirect";

export const LoginPage = ({ redirect }: { redirect: string | undefined }) => {
  const queryClient = useQueryClient();
  const router = useRouter();

  const handleLoggedIn = (envelope: CurrentUserEnvelope) => {
    queryClient.setQueryData(getMeQueryKey(), envelope);

    const target = isSafeRedirect(redirect)
      ? redirect
      : getLandingPath(envelope.data.role);

    router.history.push(target);
  };

  return (
    <AppShell contentPadding={6}>
      <Center axis="both" height="100%">
        <Grid
          align="center"
          columns={{ minWidth: 360, max: 2 }}
          gap={10}
          maxWidth={1080}
          width="100%"
        >
          <VStack gap={4}>
            <Text type="display-2" as="p" textWrap="balance">
              Expense claims for department teams
            </Text>
            <Text type="large" color="secondary" textWrap="pretty">
              Submit paid expenses with their receipts, review the claims
              assigned to you, or give the final decision on claims over
              10,000.00 THB.
            </Text>
            <Link href="/">See how ClaimFlow works</Link>
          </VStack>
          <Card padding={8} width="100%">
            <VStack gap={4} hAlign="stretch">
              <VStack gap={1}>
                <Text type="body" color="secondary" weight="bold">
                  ClaimFlow
                </Text>
                <Heading level={1}>Log in</Heading>
              </VStack>
              <LoginForm onLoggedIn={handleLoggedIn} />
            </VStack>
          </Card>
        </Grid>
      </Center>
    </AppShell>
  );
};
