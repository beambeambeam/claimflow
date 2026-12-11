import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import {
  HStack,
  Layout,
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
  VStack,
} from "@astryxdesign/core/Layout";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TopNav, TopNavHeading, TopNavItem } from "@astryxdesign/core/TopNav";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  ClaimsPreview,
  FinancePreview,
  HeroClaim,
  ReportingLinePreview,
  SummaryPreview,
} from "#/features/home/components/landing-previews";
import { getHealthOptions } from "#/lib/api/@tanstack/react-query.gen";

const mainAction = { label: "Start a claim", href: "/claims/new" };

const sections = [
  { id: "claims", label: "Claims" },
  { id: "review", label: "Review" },
  { id: "finance", label: "Finance" },
  { id: "summary", label: "Summary" },
];

// One feature block: the heading and its line, then the preview of the screen.
const Feature = ({
  id,
  title,
  description,
  children,
  variant = "transparent",
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
  variant?: "transparent" | "muted";
}) => (
  <Section padding={10} variant={variant}>
    <VStack gap={8} hAlign="stretch">
      <VStack gap={3}>
        <Heading id={id} level={2} type="display-3" textWrap="balance">
          {title}
        </Heading>
        <Text type="large" color="secondary" textWrap="pretty">
          {description}
        </Text>
      </VStack>
      {children}
    </VStack>
  </Section>
);

const decisions = [
  {
    label: "Approve",
    description:
      "The claim is approved, or goes to Finance when it is over 10,000.00 THB.",
  },
  {
    label: "Return",
    description: "The requester fixes it and resubmits the same claim.",
  },
  {
    label: "Reject",
    description: "The claim ends. Trying again takes a new claim.",
  },
];

export const HomePage = () => {
  const { data: health } = useSuspenseQuery(getHealthOptions());

  return (
    <Layout
      contentWidth={1200}
      height="auto"
      header={
        <LayoutHeader hasDivider>
          <TopNav
            endContent={
              <HStack gap={2} vAlign="center">
                <Button href="/login" label="Log in" variant="ghost" />
                <Button
                  href={mainAction.href}
                  label={mainAction.label}
                  variant="primary"
                />
              </HStack>
            }
            heading={<TopNavHeading heading="ClaimFlow" headingHref="/" />}
            label="Main navigation"
            startContent={sections.map((section) => (
              <TopNavItem
                href={`/#${section.id}`}
                key={section.id}
                label={section.label}
              />
            ))}
          />
        </LayoutHeader>
      }
      content={
        <LayoutContent isScrollable={false} padding={6}>
          <VStack as="main" gap={10} hAlign="stretch">
            <Section padding={10} variant="transparent">
              <Grid align="center" columns={{ minWidth: 420, max: 2 }} gap={10}>
                <VStack gap={6}>
                  <VStack gap={4}>
                    <Heading level={1} type="display-1" textWrap="balance">
                      Expense claims for department teams
                    </Heading>
                    <Text type="large" color="secondary" textWrap="pretty">
                      Members submit paid expenses with their receipts. The
                      assigned reviewer approves, returns or rejects each claim,
                      and claims over 10,000.00 THB go to Finance for a final
                      decision.
                    </Text>
                  </VStack>
                  <HStack gap={3}>
                    <Button
                      href={mainAction.href}
                      label={mainAction.label}
                      size="lg"
                      variant="primary"
                    />
                    <Button
                      href="/#review"
                      label="See the review steps"
                      size="lg"
                    />
                  </HStack>
                </VStack>
                <HeroClaim />
              </Grid>
            </Section>

            <Feature
              description="Save a draft, attach a photo or PDF to each line item, and submit when the total is right. A returned claim comes back to you to fix and resubmit."
              id="claims"
              title="Claims with their receipts, up to five files a line item"
            >
              <ClaimsPreview />
            </Feature>

            <Feature
              description="Every requester has one assigned reviewer, and nobody decides on their own claim."
              id="review"
              title="Review along the reporting line"
              variant="muted"
            >
              <Grid align="start" columns={{ minWidth: 360, max: 2 }} gap={10}>
                <List edge="flush" hasDividers density="spacious">
                  {decisions.map((decision) => (
                    <ListItem
                      description={
                        <Text type="body" color="secondary">
                          {decision.description}
                        </Text>
                      }
                      key={decision.label}
                      label={<Heading level={3}>{decision.label}</Heading>}
                    />
                  ))}
                </List>
                <ReportingLinePreview />
              </Grid>
            </Feature>

            <Feature
              description="After the reviewer approves, claims over 10,000.00 THB wait here, oldest first. Every Finance Officer sees the same queue."
              id="finance"
              title="One Finance Queue for high-value claims"
            >
              <FinancePreview />
            </Feature>

            <Feature
              description="Counts by status, approved totals by month and category, and the average decision time. Reviewers see their own claims; Finance sees the whole department."
              id="summary"
              title="Decision Summary for reviewers and Finance"
              variant="muted"
            >
              <SummaryPreview />
            </Feature>

            <Section padding={10} variant="transparent">
              <Grid align="center" columns={{ minWidth: 420, max: 2 }} gap={6}>
                <VStack gap={3}>
                  <Heading level={2} type="display-3">
                    ClaimFlow for your department
                  </Heading>
                  <Text type="large" color="secondary">
                    Log in with your department account to submit or review
                    claims.
                  </Text>
                </VStack>
                <HStack gap={3} hAlign="end">
                  <Button href="/login" label="Log in" size="lg" />
                  <Button
                    href={mainAction.href}
                    label={mainAction.label}
                    size="lg"
                    variant="primary"
                  />
                </HStack>
              </Grid>
            </Section>
          </VStack>
        </LayoutContent>
      }
      footer={
        <LayoutFooter hasDivider padding={6}>
          <VStack gap={6} hAlign="stretch">
            <Grid columns={{ minWidth: 200, max: 3 }} gap={6}>
              <VStack gap={2}>
                <Heading level={2}>ClaimFlow</Heading>
                <Text type="supporting" color="secondary">
                  Expense reimbursement for department members, reviewers and
                  Finance.
                </Text>
              </VStack>
              <VStack gap={2}>
                <Text type="label">On this page</Text>
                {sections.map((section) => (
                  <Link href={`/#${section.id}`} key={section.id}>
                    {section.label}
                  </Link>
                ))}
              </VStack>
              <VStack gap={2}>
                <Text type="label">In the app</Text>
                <Link href="/login">Log in</Link>
                <Link href="/claims">My Claims</Link>
                <Link href="/reviews">Review Queue</Link>
                <Link href="/reports">Summary</Link>
              </VStack>
            </Grid>
            <Divider />
            <HStack gap={4} hAlign="between">
              <Text type="supporting" color="secondary">
                © 2026 ClaimFlow
              </Text>
              <Text type="code" color="secondary">
                {`API version ${health.version}`}
              </Text>
            </HStack>
          </VStack>
        </LayoutFooter>
      }
    />
  );
};
