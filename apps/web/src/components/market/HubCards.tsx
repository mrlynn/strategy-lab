import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import School from "@mui/icons-material/SchoolOutlined";
import {
  ECON_KIND,
  splitMovers,
  type CalendarItem,
  type Lesson,
  type Mover,
} from "@strategy-lab/shared";
import type { PoliticianTradeDoc } from "@strategy-lab/db";
import { LinkButton, TextLink } from "@/components/links";
import { Stat } from "@/components/Stat";
import { Term } from "@/components/Term";
import { PersonAvatar } from "@/components/politicians/PersonBits";
import { StockLogo } from "@/components/stocks/StockLogo";
import { SignalChip } from "@/components/today/SignalChip";
import { TYPE_LABEL } from "@/lib/politician-filters";
import type { MarketHub } from "@/lib/market-hub";
import { day, money, signedPct } from "@/lib/format";

const UP = "success.main";
const DOWN = "error.main";
const signColor = (x: number | null | undefined) =>
  x == null || x === 0 ? "text.secondary" : x > 0 ? UP : DOWN;
const signedMoney = (x: number | null | undefined, digits = 0) =>
  x == null ? "—" : `${x > 0 ? "+" : ""}${money(x, digits)}`;

function CardTitle({
  children,
  action,
  jump,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  jump?: string;
}) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
      <Typography variant="h2" sx={{ flexGrow: 1 }} {...(jump ? { "data-jump-label": jump } : {})}>
        {children}
      </Typography>
      {action}
    </Stack>
  );
}

/** Market headlines under "Today's story". */
export function Headlines({ items }: { items: MarketHub["headlines"] }) {
  if (!items.length)
    return (
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        No market headlines stored yet. They come with the nightly update (Alpaca news).
      </Typography>
    );
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="overline" color="text.secondary">
        The news behind it
      </Typography>
      <Stack component="ul" spacing={1} sx={{ listStyle: "none", p: 0, m: 0, mt: 0.5 }}>
        {items.map((h) => (
          <Box component="li" key={h._id}>
            <TextLink href={h.url} target="_blank" rel="noreferrer" underline="hover">
              {h.headline}
            </TextLink>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              {h.outlet ?? "News"} ·{" "}
              {h.publishedAt.toLocaleString("en-US", {
                weekday: "short",
                hour: "numeric",
                minute: "2-digit",
                timeZone: "America/New_York",
              })}{" "}
              ET
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/** Section 4: what you own, today, against the market; and the next stock award vest. */
export function MyMoneyCard({
  money: m,
  asOf,
}: {
  money: MarketHub["money"];
  asOf: string | null;
}) {
  const pf = m.portfolio;
  const t = pf.totals;
  const mine = t.dayGainPct;
  const diff = mine != null && m.spyDay != null ? mine - m.spyDay : null;
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <CardTitle
          jump="My money"
          action={
            <LinkButton size="small" href="/holdings">
              Details
            </LinkButton>
          }
        >
          What it means for you
        </CardTitle>
        {pf.rows.length === 0 ? (
          <Alert
            severity="info"
            action={
              <LinkButton color="inherit" size="small" href="/holdings/import">
                Import
              </LinkButton>
            }
          >
            Tell the lab what you own (an E*TRADE download works) and this card shows how your money
            moved today next to the market.
          </Alert>
        ) : (
          <>
            <Stack direction="row" spacing={4} sx={{ flexWrap: "wrap", rowGap: 2 }}>
              <Stat
                label={<Term k="marketValue">What you own is worth</Term>}
                value={money(t.value + t.cash, 0)}
                size="large"
                sub={asOf ? `After the ${day(asOf)} close` : undefined}
              />
              <Stat
                label={<Term k="daysGain">Today</Term>}
                change={t.dayGain}
                value={
                  <Box component="span" sx={{ color: signColor(t.dayGain) }}>
                    {signedMoney(t.dayGain)}
                  </Box>
                }
                sub={mine != null ? signedPct(mine, 2) : undefined}
              />
              <Stat
                label={<Term k="sp500">S&amp;P 500</Term>}
                change={m.spyDay}
                value={
                  <Box component="span" sx={{ color: signColor(m.spyDay) }}>
                    {signedPct(m.spyDay, 2)}
                  </Box>
                }
                sub="The yardstick"
              />
            </Stack>
            {diff != null && (
              <Typography variant="body2" sx={{ mt: 2 }}>
                {Math.abs(diff) < 0.001
                  ? "Your stocks moved about the same as the market today."
                  : diff > 0
                    ? `Your stocks did ${(diff * 100).toFixed(2)} percentage points better than the market today.`
                    : `Your stocks did ${(Math.abs(diff) * 100).toFixed(2)} percentage points worse than the market today.`}{" "}
                <Typography component="span" variant="body2" color="text.secondary">
                  One day says little; it&apos;s the weeks and months that count.
                </Typography>
              </Typography>
            )}
          </>
        )}
        {m.awardCount > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  <Term k="rsu">Stock awards</Term>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {m.nextVest
                    ? `Next vest: ${m.nextVest.shares.toLocaleString("en-US")} ${m.nextVest.symbol} shares on ${day(m.nextVest.date)} (${m.nextVest.days === 0 ? "today" : `in ${m.nextVest.days} day${m.nextVest.days === 1 ? "" : "s"}`})${m.nextVest.value != null ? `, about ${money(m.nextVest.value, 0)} at today's price` : ""}.`
                    : "No more vests scheduled."}
                  {m.awardsUnvestedValue != null &&
                    ` Still to vest in all: about ${money(m.awardsUnvestedValue, 0)}.`}
                </Typography>
              </Box>
              <LinkButton size="small" href="/holdings/awards">
                Awards
              </LinkButton>
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Section 5: rule signals, price alerts and play-money pots, in a glance. */
export function SignalsCard({ s }: { s: MarketHub["signals"] }) {
  const newOnes = s.actionable.filter((a) => a.isNew).length;
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <CardTitle
          jump="Signals"
          action={
            <LinkButton size="small" href="/today">
              Open Today
            </LinkButton>
          }
        >
          Signals and alerts
        </CardTitle>
        <Stack direction="row" spacing={4} sx={{ mb: 2, flexWrap: "wrap", rowGap: 2 }}>
          <Stat
            label={<Term k="signal">Buy or sell signals</Term>}
            value={s.following ? s.actionable.length : "—"}
            sub={
              s.following
                ? `${newOnes} new tonight · ${s.following} rule${s.following === 1 ? "" : "s"} followed`
                : "Not following any rules yet"
            }
          />
          <Stat
            label="Price alerts hit"
            value={s.alerts.length}
            sub={<TextLink href="/watchlist">Watchlist</TextLink>}
          />
          <Stat
            label={<Term k="playMoneyPot">Play-money pots</Term>}
            value={s.pots.length}
            sub={<TextLink href="/pots">See pots</TextLink>}
          />
        </Stack>
        {s.actionable.length > 0 && (
          <Stack spacing={1} sx={{ mb: 2 }}>
            {s.actionable.slice(0, 5).map((a) => (
              <Stack
                key={`${a.strategy}-${a.symbol}`}
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "center" }}
              >
                <SignalChip action={a.action} />
                <TextLink href={`/stocks/${a.symbol}`} sx={{ fontWeight: 700, minWidth: 52 }}>
                  {a.symbol}
                </TextLink>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
                  {a.strategy}
                </Typography>
                {a.isNew && <Chip size="small" color="warning" label="New" />}
              </Stack>
            ))}
            {s.actionable.length > 5 && (
              <Typography variant="caption" color="text.secondary">
                and {s.actionable.length - 5} more on Today.
              </Typography>
            )}
          </Stack>
        )}
        {s.alerts.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {s.alerts.slice(0, 4).map((a, i) => (
              <span key={a._id.toHexString()}>
                {i > 0 && "; "}
                <TextLink href={`/stocks/${a.symbol}`}>{a.symbol}</TextLink> closed {a.direction}{" "}
                {money(a.price)}
              </span>
            ))}
            {s.alerts.length > 4 ? ` and ${s.alerts.length - 4} more` : ""}.
          </Alert>
        )}
        {s.pots.map((p) => (
          <Stack key={p.id} direction="row" spacing={1} sx={{ alignItems: "baseline", mb: 0.5 }}>
            <TextLink href={`/pots/${p.id}`} sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>
              {p.name}
            </TextLink>
            <Typography variant="body2" sx={{ color: signColor(p.totalReturn), fontWeight: 600 }}>
              {signedPct(p.totalReturn)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              vs SPY {signedPct(p.benchmarkReturn)}
            </Typography>
          </Stack>
        ))}
        {s.following === 0 && s.pots.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Follow a rule you&apos;ve tested and its buy and sell signals show up here each morning.
            Start on <TextLink href="/today">Today</TextLink>.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function MoverRow({ m }: { m: Mover }) {
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 0.75 }}>
      <StockLogo symbol={m.symbol} size={28} />
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <TextLink href={`/stocks/${m.symbol}`} sx={{ fontWeight: 700 }}>
          {m.symbol}
        </TextLink>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} noWrap>
          {m.tags.join(" · ")}
        </Typography>
      </Box>
      <Box sx={{ textAlign: "right" }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 700,
            color: signColor(m.dayChange),
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {signedPct(m.dayChange, 1)}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontVariantNumeric: "tabular-nums" }}
        >
          {m.dayGain != null ? `${signedMoney(m.dayGain)} for you` : money(m.close)}
        </Typography>
      </Box>
    </Stack>
  );
}

function TradeRow({ t }: { t: PoliticianTradeDoc }) {
  const bought = t.type === "buy";
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 0.75 }}>
      <PersonAvatar
        name={t.memberName}
        {...(t.party ? { party: t.party } : {})}
        {...(t.photoId ? { photoId: t.photoId } : {})}
        size={28}
      />
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="body2" noWrap>
          <TextLink
            href={`/politicians/${encodeURIComponent(t.memberKey)}`}
            sx={{ fontWeight: 600 }}
          >
            {t.memberName}
          </TextLink>{" "}
          <Box
            component="span"
            sx={{ color: bought ? UP : t.type === "other" ? "text.secondary" : DOWN }}
          >
            {TYPE_LABEL[t.type].toLowerCase()}
          </Box>{" "}
          <TextLink href={`/stocks/${t.symbol}`} sx={{ fontWeight: 700 }}>
            {t.symbol}
          </TextLink>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {t.amountText} · traded {day(t.tradeDate)}, reported {day(t.disclosedDate)}
        </Typography>
      </Box>
    </Stack>
  );
}

/** Section 6: the biggest moves among your stocks, plus Congress trades in them. */
export function MoversCard({
  movers,
  congress,
}: {
  movers: Mover[];
  congress: PoliticianTradeDoc[];
}) {
  const { up, down } = splitMovers(movers, 4);
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <CardTitle
          jump="Movers"
          action={
            <LinkButton size="small" href="/stocks">
              My stocks
            </LinkButton>
          }
        >
          Movers that matter to you
        </CardTitle>
        {movers.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Add stocks on <TextLink href="/stocks">My stocks</TextLink>, import what you own or set
            a price alert, and the biggest movers among them show up here.
          </Typography>
        ) : (
          <Box
            sx={{
              display: "grid",
              gap: { xs: 1, sm: 3 },
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            }}
          >
            <Box>
              <Typography variant="overline" sx={{ color: UP }}>
                Up the most
              </Typography>
              {up.length ? (
                up.map((m) => <MoverRow key={m.symbol} m={m} />)
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Nothing on your list rose.
                </Typography>
              )}
            </Box>
            <Box>
              <Typography variant="overline" sx={{ color: DOWN }}>
                Down the most
              </Typography>
              {down.length ? (
                down.map((m) => <MoverRow key={m.symbol} m={m} />)
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Nothing on your list fell.
                </Typography>
              )}
            </Box>
          </Box>
        )}
        <Divider sx={{ my: 2 }} />
        <Typography variant="overline" color="text.secondary">
          <Term k="stockAct">Congress trades</Term> in your stocks, last 3 weeks
        </Typography>
        {congress.length ? (
          congress.map((t) => <TradeRow key={t._id.toHexString()} t={t} />)
        ) : (
          <Typography variant="body2" color="text.secondary">
            None reported. Members of Congress must report trades within 45 days, so this fills in
            as reports arrive. See all on <TextLink href="/politicians">Politicians</TextLink>.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function dateLabel(date: string, today: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const t = new Date(`${today}T00:00:00Z`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

const KIND_CHIP: Record<
  string,
  { label: string; color: "primary" | "warning" | "info" | "secondary" }
> = {
  fed: { label: "Fed", color: "primary" },
  cpi: { label: "Inflation", color: "warning" },
  jobs: { label: "Jobs", color: "info" },
  earnings: { label: "Earnings", color: "secondary" },
};

/** Section 7: the next two weeks: economic dates and earnings for your stocks. */
export function CalendarCard({
  items,
  today,
  econRunsOut,
  earningsSource,
}: {
  items: CalendarItem[];
  today: string;
  econRunsOut: boolean;
  earningsSource: "finnhub" | "none";
}) {
  const byDate = new Map<string, CalendarItem[]>();
  for (const i of items) byDate.set(i.date, [...(byDate.get(i.date) ?? []), i]);
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <CardTitle jump="Calendar">Coming up</CardTitle>
        {items.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Nothing big in the next two weeks.
          </Typography>
        )}
        <Stack spacing={1.5}>
          {[...byDate.entries()].map(([date, list]) => (
            <Box key={date}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: date === today ? "primary.main" : "text.secondary" }}
              >
                {dateLabel(date, today)}
              </Typography>
              {list.map((i) => {
                const chip = KIND_CHIP[i.type === "econ" ? i.kind : "earnings"]!;
                return (
                  <Stack
                    key={i.type === "econ" ? `${i.kind}-${i.date}` : `${i.symbol}-${i.date}`}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "flex-start", mt: 0.5 }}
                  >
                    <Chip
                      size="small"
                      label={chip.label}
                      color={chip.color}
                      variant="outlined"
                      sx={{ minWidth: 76, mt: 0.125 }}
                    />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {i.type === "econ" ? (
                          <Term k={ECON_KIND[i.kind].glossary}>{i.title}</Term>
                        ) : (
                          <>
                            <TextLink href={`/stocks/${i.symbol}`}>{i.symbol}</TextLink> reports{" "}
                            <Term k="earnings">earnings</Term>
                          </>
                        )}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block" }}
                      >
                        {i.type === "econ"
                          ? `${i.time} ET · ${ECON_KIND[i.kind].why}`
                          : `${i.time ? `${i.time[0]!.toUpperCase()}${i.time.slice(1)}` : "Time not set"}${i.epsEstimate != null ? ` · analysts expect $${i.epsEstimate.toFixed(2)} a share` : ""}`}
                      </Typography>
                    </Box>
                  </Stack>
                );
              })}
            </Box>
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
          Fed, inflation and jobs dates are the official schedules (federalreserve.gov, bls.gov)
          {econRunsOut
            ? "; the built-in list ends with 2027, so add the next year's then"
            : ""}.{" "}
          {earningsSource === "none"
            ? "To see when your companies report earnings, add a free Finnhub key (FINNHUB_API_KEY in .env.local)."
            : "Earnings dates come from Finnhub."}
        </Typography>
      </CardContent>
    </Card>
  );
}

/** Section 8: one idea a day, tied to something on the page. */
export function LessonCard({ lesson }: { lesson: Lesson }) {
  return (
    <Card
      sx={{
        height: "100%",
        bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.06)",
      }}
    >
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
          <School color="primary" fontSize="small" />
          <Typography variant="overline" color="primary" data-jump-skip>
            Learn one thing
          </Typography>
        </Stack>
        <Typography variant="h2" sx={{ mb: 1 }} data-jump-label="Learn">
          {lesson.question}
        </Typography>
        <Typography variant="body2" sx={{ mb: lesson.today ? 1.5 : 1 }}>
          {lesson.answer}
        </Typography>
        {lesson.today && (
          <Typography
            variant="body2"
            sx={{
              p: 1.25,
              borderRadius: 2,
              bgcolor: "background.paper",
              fontWeight: 500,
              mb: 1,
            }}
          >
            <b>Today:</b> {lesson.today}
          </Typography>
        )}
        <TextLink href={`/glossary#${lesson.glossary}`} variant="body2">
          More in the glossary
        </TextLink>
      </CardContent>
    </Card>
  );
}
