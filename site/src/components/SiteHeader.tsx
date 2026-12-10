import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import { REPO_URL } from "@/lib/site";
import { GitHubIcon } from "./icons";

const NAV = [
  { href: "/start/", label: "Find your path", wide: true },
  { href: "/learn/", label: "Learn" },
  { href: "/#features", label: "Features", wide: true },
  { href: "/docs/", label: "Docs" },
];

export function SiteHeader() {
  return (
    <Box component="header" className="sl-header">
      <Container
        maxWidth="lg"
        sx={{ display: "flex", alignItems: "center", gap: { xs: 1.5, sm: 3 }, height: 56 }}
      >
        <Link
          href="/"
          underline="none"
          color="text.primary"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            fontWeight: 700,
            fontSize: "1.05rem",
            mr: "auto",
          }}
        >
          <img src="/icon.svg" alt="" width={26} height={26} />
          Strategy Lab
        </Link>
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            color="text.secondary"
            underline="none"
            sx={{
              fontSize: "0.92rem",
              display: { xs: n.wide ? "none" : "inline", md: "inline" },
              "&:hover": { color: "text.primary" },
            }}
          >
            {n.label}
          </Link>
        ))}
        <Link
          href={REPO_URL}
          target="_blank"
          rel="noopener"
          color="text.secondary"
          aria-label="Strategy Lab on GitHub"
          sx={{ display: "flex", "&:hover": { color: "text.primary" } }}
        >
          <GitHubIcon />
        </Link>
        <Button
          href="/docs/quick-start/"
          variant="contained"
          size="small"
          disableElevation
          sx={{ borderRadius: 99, px: 2, display: { xs: "none", sm: "inline-flex" } }}
        >
          Install
        </Button>
      </Container>
    </Box>
  );
}
