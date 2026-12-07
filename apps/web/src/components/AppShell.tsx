import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { auth, signOut } from "@/auth";
import { NavButton } from "./NavButton";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <>
      <AppBar position="static" color="default" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <Typography variant="h6" component="div" sx={{ fontWeight: 700, mr: 2 }}>
            Strategy Lab
          </Typography>
          <NavButton href="/">Dashboard</NavButton>
          <NavButton href="/today">Today</NavButton>
          <NavButton href="/stocks">My stocks</NavButton>
          <NavButton href="/pots">Play money</NavButton>
          <NavButton href="/strategies">Strategies</NavButton>
          <NavButton href="/runs">Backtests</NavButton>
          <NavButton href="/glossary">Glossary</NavButton>
          <NavButton href="/system">System</NavButton>
          <Box sx={{ flexGrow: 1 }} />
          {session?.user && (
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/sign-in" });
              }}
            >
              <Typography component="span" variant="body2" sx={{ mr: 2, color: "text.secondary" }}>
                {session.user.name ?? session.user.email}
              </Typography>
              <Button type="submit" size="small" variant="outlined">
                Sign out
              </Button>
            </form>
          )}
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: 4 }}>
        {children}
      </Container>
    </>
  );
}
