"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import type { ConversationSummary } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteChat, renameChat } from "@/app/assistant/actions";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const about = (c: ConversationSummary) =>
  c.context.kind === "stock"
    ? c.context.symbol
    : c.context.kind === "run"
      ? "Backtest"
      : c.context.kind === "overview"
        ? "My stocks"
        : c.context.kind === "goal"
          ? "My goal"
          : null;

/** Saved Ask AI conversations, newest first, with rename and delete. */
export function ChatList({
  chats,
  activeId,
  onNew,
  onOpen,
}: {
  chats: ConversationSummary[];
  activeId: string | null;
  onNew: () => void;
  onOpen: (id: string) => void;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<{ el: HTMLElement; chat: ConversationSummary } | null>(null);
  const [renaming, setRenaming] = useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null);
  const [title, setTitle] = useState("");
  const [pending, start] = useTransition();

  return (
    <Stack spacing={1}>
      <Button variant="outlined" startIcon={<AddIcon />} onClick={onNew}>
        New chat
      </Button>
      {chats.length === 0 ? (
        <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
          Your chats are saved here, on this computer, so you can pick one up again.
        </Typography>
      ) : (
        <List dense disablePadding sx={{ maxHeight: 640, overflowY: "auto" }}>
          {chats.map((c) => (
            <ListItemButton
              key={c.id}
              selected={c.id === activeId}
              onClick={() => onOpen(c.id)}
              sx={{ borderRadius: 1, pr: 5 }}
            >
              <ListItemText
                primary={c.title}
                secondary={[
                  about(c),
                  when(c.updatedAt),
                  `${c.turns} question${c.turns === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                slotProps={{ primary: { noWrap: true, title: c.title } }}
              />
              <IconButton
                size="small"
                aria-label={`More for ${c.title}`}
                sx={{ position: "absolute", right: 4 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenu({ el: e.currentTarget, chat: c });
                }}
              >
                <MoreHorizIcon fontSize="small" />
              </IconButton>
            </ListItemButton>
          ))}
        </List>
      )}
      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            setTitle(menu!.chat.title);
            setRenaming(menu!.chat);
            setMenu(null);
          }}
        >
          Rename
        </MenuItem>
        <MenuItem
          onClick={() => {
            setDeleting(menu!.chat);
            setMenu(null);
          }}
          sx={{ color: "error.main" }}
        >
          Delete
        </MenuItem>
      </Menu>
      <Dialog open={!!renaming} onClose={() => setRenaming(null)} fullWidth maxWidth="xs">
        <DialogTitle>Rename chat</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            <TextField
              autoFocus
              fullWidth
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 120 } }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenaming(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={pending || !title.trim()}
            onClick={() =>
              start(async () => {
                await renameChat(renaming!.id, title);
                setRenaming(null);
                router.refresh();
              })
            }
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!deleting} onClose={() => setDeleting(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete this chat?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            “{deleting?.title}” and its answers will be removed from this computer. This can&apos;t
            be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const id = deleting!.id;
                await deleteChat(id);
                setDeleting(null);
                if (id === activeId) onNew();
                router.refresh();
              })
            }
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
