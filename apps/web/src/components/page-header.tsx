import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import type { ReactNode } from "react";

// The head of an app page, in the landing page's type: the page name as a display heading, one plain line on what the
// page is for, and the page's own action at the end.
export const PageHeader = ({
  title,
  description,
  endContent,
}: {
  title: string;
  description: string;
  endContent?: ReactNode;
}) => (
  <HStack gap={4} hAlign="between" vAlign="end">
    <VStack gap={2}>
      <Heading level={1} textWrap="balance" type="display-3">
        {title}
      </Heading>
      <Text color="secondary" textWrap="pretty" type="large">
        {description}
      </Text>
    </VStack>
    {endContent}
  </HStack>
);
