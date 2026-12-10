import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";

export default function NotFound() {
  return (
    <Container maxWidth="sm" sx={{ py: 12, textAlign: "center" }}>
      <Typography variant="h2" component="h1" sx={{ mb: 1 }}>
        Page not found
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        That page doesn&apos;t exist, or it moved.
      </Typography>
      <Button href="/docs/" variant="contained" disableElevation sx={{ borderRadius: 99 }}>
        Go to the docs
      </Button>
    </Container>
  );
}
