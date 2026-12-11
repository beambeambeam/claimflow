import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { List, ListItem } from "@astryxdesign/core/List";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Heading, Text } from "@astryxdesign/core/Text";

import { StatusBadge } from "#/components/status-badge";
import type { ClaimStatus } from "#/lib/api/types.gen";
import { formatMoney } from "#/lib/format";

// Previews of the app's own screens for the landing page, built from the same components and
// filled with the demo accounts from the README. They hold no controls.

const ClaimHeader = ({
  number,
  title,
  meta,
  status,
}: {
  number: string;
  title: string;
  meta: string;
  status: ClaimStatus;
}) => (
  <HStack gap={3} hAlign="between" vAlign="start">
    <VStack gap={1}>
      <Text type="code" color="secondary">
        {number}
      </Text>
      <Text type="large" weight="bold">
        {title}
      </Text>
      <Text type="supporting" color="secondary">
        {meta}
      </Text>
    </VStack>
    <StatusBadge status={status} />
  </HStack>
);

const Amount = ({ value }: { value: string }) => (
  <Text type="body" hasTabularNumbers textWrap="nowrap">
    {formatMoney(value)}
  </Text>
);

const heroLines = [
  {
    item: "Train, Bangkok to Chiang Mai",
    receipt: "SRT-55102 · 1 file",
    amount: "1240.00",
  },
  {
    item: "Hotel, 2 nights",
    receipt: "INV-88231 · 2 files",
    amount: "2980.00",
  },
  {
    item: "Taxi to the venue",
    receipt: "GRAB-4417 · 1 file",
    amount: "340.00",
  },
];

export const HeroClaim = () => (
  <Card elevation="med" padding={6}>
    <VStack gap={4} hAlign="stretch">
      <ClaimHeader
        meta="req.anan · Travel · 3 line items"
        number="CLM-2026-900014"
        status="SUBMITTED"
        title="Workshop travel, Chiang Mai"
      />
      <List edge="flush" hasDividers>
        {heroLines.map((line) => (
          <ListItem
            description={line.receipt}
            endContent={<Amount value={line.amount} />}
            key={line.receipt}
            label={line.item}
          />
        ))}
      </List>
      <Divider variant="strong" />
      <HStack hAlign="between">
        <Text type="body" weight="bold">
          Total
        </Text>
        <Text type="large" weight="bold" hasTabularNumbers>
          {formatMoney("4560.00")}
        </Text>
      </HStack>
      <Banner
        collapsible={false}
        description="Assigned reviewer for req.anan"
        status="info"
        title="Waiting for rev.malee"
      />
    </VStack>
  </Card>
);

interface ClaimRow {
  [key: string]: string;
  number: string;
  title: string;
  total: string;
  status: ClaimStatus;
}

const myClaims: ClaimRow[] = [
  {
    number: "CLM-2026-900014",
    title: "Workshop travel",
    total: "4560.00",
    status: "SUBMITTED",
  },
  {
    number: "CLM-2026-900013",
    title: "Client lunch, Silom",
    total: "1180.00",
    status: "APPROVED",
  },
  {
    number: "CLM-2026-900011",
    title: "Conference ticket",
    total: "12500.00",
    status: "PENDING_FINANCE",
  },
  {
    number: "CLM-2026-900010",
    title: "Printer toner",
    total: "2150.00",
    status: "RETURNED",
  },
  {
    number: "CLM-2026-900008",
    title: "Team offsite snacks",
    total: "640.00",
    status: "DRAFT",
  },
];

const claimColumns: TableColumn<ClaimRow>[] = [
  {
    key: "number",
    header: "Claim",
    renderCell: (row) => (
      <VStack gap={1} hAlign="start">
        <Text type="body">{row.title}</Text>
        <Text type="code" color="secondary" textWrap="nowrap">
          {row.number}
        </Text>
        <StatusBadge status={row.status} />
      </VStack>
    ),
  },
  {
    key: "total",
    header: "Total",
    align: "end",
    renderCell: (row) => <Amount value={row.total} />,
  },
];

export const ClaimsPreview = () => (
  <Grid columns={{ minWidth: 360, max: 2 }} gap={6} align="start">
    <Card padding={4}>
      <VStack gap={3} hAlign="stretch">
        <Heading level={3}>My Claims</Heading>
        <Table columns={claimColumns} data={myClaims} idKey="number" />
      </VStack>
    </Card>
    <Card padding={6}>
      <VStack gap={4} hAlign="stretch">
        <ClaimHeader
          meta="req.anan · Office supplies · 1 line item"
          number="CLM-2026-900010"
          status="RETURNED"
          title="Printer toner"
        />
        <Banner
          collapsible={false}
          description="The receipt shows 2 cartridges and the line item says 3. Please fix the quantity."
          status="warning"
          title="Returned by rev.malee"
        />
        <List
          edge="flush"
          hasDividers
          header={<Text type="label">Receipt files, 2 of 5</Text>}
        >
          <ListItem description="PDF · 184 KB" label="receipt-ofm-20931.pdf" />
          <ListItem description="JPG · 1.2 MB" label="toner-box.jpg" />
        </List>
      </VStack>
    </Card>
  </Grid>
);

const reportingLine = [
  { role: "Staff", who: "req.anan submits a claim" },
  { role: "Section Head", who: "rev.malee decides on it" },
  { role: "Department Head", who: "rev.prasert reviews the Section Heads" },
  { role: "Finance Officer", who: "fin.wanida gives the final decision" },
];

export const ReportingLinePreview = () => (
  <Card padding={6}>
    <VStack gap={4} hAlign="stretch">
      <Heading level={3}>Reporting line</Heading>
      <Stepper activeStep={1} label="Reporting line" orientation="vertical">
        {reportingLine.map((step, index) => (
          <Step
            description={step.who}
            key={step.role}
            label={step.role}
            step={index}
          />
        ))}
      </Stepper>
    </VStack>
  </Card>
);

interface QueueRow {
  [key: string]: string;
  number: string;
  requester: string;
  total: string;
  waiting: string;
}

const financeQueue: QueueRow[] = [
  {
    number: "CLM-2026-900016",
    requester: "req.niran",
    total: "18240.00",
    waiting: "6 days",
  },
  {
    number: "CLM-2026-900011",
    requester: "req.anan",
    total: "12500.00",
    waiting: "3 days",
  },
  {
    number: "CLM-2026-900021",
    requester: "rev.malee",
    total: "26900.00",
    waiting: "1 day",
  },
  {
    number: "CLM-2026-900019",
    requester: "req.ploy",
    total: "10450.00",
    waiting: "4 hours",
  },
];

const queueColumns: TableColumn<QueueRow>[] = [
  {
    key: "number",
    header: "Claim",
    renderCell: (row) => (
      <VStack gap={0.5}>
        <Text type="code" textWrap="nowrap">
          {row.number}
        </Text>
        <Text type="supporting" color="secondary">
          {`${row.requester} · waiting ${row.waiting}`}
        </Text>
      </VStack>
    ),
  },
  {
    key: "total",
    header: "Total",
    align: "end",
    renderCell: (row) => <Amount value={row.total} />,
  },
];

export const FinancePreview = () => (
  <Grid columns={{ minWidth: 360, max: 2 }} gap={6} align="start">
    <Card padding={4}>
      <VStack gap={3} hAlign="stretch">
        <Heading level={3}>Finance Queue</Heading>
        <Table columns={queueColumns} data={financeQueue} idKey="number" />
      </VStack>
    </Card>
    <Card padding={6}>
      <VStack gap={4} hAlign="stretch">
        <ClaimHeader
          meta="req.niran · Equipment · approved by rev.somchai"
          number="CLM-2026-900016"
          status="PENDING_FINANCE"
          title="Projector for meeting room 4"
        />
        <HStack hAlign="between">
          <Text type="body" weight="bold">
            Total
          </Text>
          <Text type="large" weight="bold" hasTabularNumbers>
            {formatMoney("18240.00")}
          </Text>
        </HStack>
        <Banner
          collapsible={false}
          description="Approve or reject with a reason. A final decision cannot return the claim."
          status="info"
          title="Final decision"
        />
      </VStack>
    </Card>
  </Grid>
);

const statusCounts: { status: ClaimStatus; count: number }[] = [
  { status: "SUBMITTED", count: 14 },
  { status: "PENDING_FINANCE", count: 3 },
  { status: "APPROVED", count: 86 },
  { status: "RETURNED", count: 9 },
];

interface MonthRow {
  month: string;
  travel: string;
  meals: string;
  total: string;
}

const monthRows: MonthRow[] = [
  {
    month: "Oct 2026",
    travel: "48210.00",
    meals: "9340.00",
    total: "57550.00",
  },
  {
    month: "Nov 2026",
    travel: "39870.00",
    meals: "12115.00",
    total: "51985.00",
  },
  {
    month: "Dec 2026",
    travel: "21460.00",
    meals: "6080.00",
    total: "27540.00",
  },
];

export const SummaryPreview = () => (
  <VStack gap={6} hAlign="stretch">
    <Grid columns={{ minWidth: 140 }} gap={4}>
      {statusCounts.map((tile) => (
        <Card key={tile.status}>
          <VStack gap={2} hAlign="start">
            <StatusBadge status={tile.status} />
            <Heading level={3} type="display-3">
              {tile.count}
            </Heading>
          </VStack>
        </Card>
      ))}
      <Card>
        <VStack gap={2} hAlign="start">
          <Text type="label" color="secondary">
            Average decision time
          </Text>
          <Heading level={3} type="display-3">
            1.8 days
          </Heading>
        </VStack>
      </Card>
    </Grid>
    <Card padding={4}>
      <VStack gap={3} hAlign="stretch">
        <Heading level={3}>Approved totals by month</Heading>
        <List edge="flush" hasDividers>
          {monthRows.map((row) => (
            <ListItem
              description={`Travel ${formatMoney(row.travel)} · Meals ${formatMoney(row.meals)}`}
              endContent={<Amount value={row.total} />}
              key={row.month}
              label={row.month}
            />
          ))}
        </List>
      </VStack>
    </Card>
  </VStack>
);
