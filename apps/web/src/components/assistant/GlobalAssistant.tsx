"use client";

import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import Close from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { SIDEBAR_WIDTH } from "@/theme";
import { LinkButton } from "@/components/links";
import { FOOTER_ITEMS, NAV_GROUPS, START_ITEM, activeHref } from "../nav/nav-items";
import { AssistantChat } from "./AssistantChat";
import { readPageContext } from "./page-context";

const items = [START_ITEM, ...NAV_GROUPS.flatMap((g) => g.items), ...FOOTER_ITEMS];

const AssistantPresence = createContext<(active: boolean) => void>(() => {});

export function GlobalAssistantProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  return (
    <AssistantPresence.Provider value={setActive}>
      {children}
      <GlobalAssistant active={active} />
    </AssistantPresence.Provider>
  );
}

/** Only signed-in app frames expose the companion. State lives above page navigation. */
export function useGlobalAssistant() {
  const setActive = useContext(AssistantPresence);
  useEffect(() => {
    setActive(true);
    return () => setActive(false);
  }, [setActive]);
}

const OPEN_EVENT = "strategy-lab:open-assistant";
export function openGlobalAssistant() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** A local learning companion, available without leaving the current task. */
function GlobalAssistant({ active }: { active: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const [session, setSession] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [barDraft, setBarDraft] = useState("");
  const [draftRequest, setDraftRequest] = useState<{ id: number; text: string }>();
  const page =
    items.find((item) => item.href === activeHref(pathname, items))?.label ?? "this page";
  const show = () => {
    setVisited(true);
    setOpen(true);
  };

  useEffect(() => {
    if (!active) return;
    const onOpen = () => {
      setVisited(true);
      setOpen(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setVisited(true);
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [active]);

  if (!active) return null;

  return (
    <>
      <Box
        sx={{
          // Phones have the tab bar here instead, and an Ask AI button at the top.
          display: { xs: "none", md: "block" },
          position: "fixed",
          bottom: 0,
          left: { xs: 0, md: SIDEBAR_WIDTH },
          right: 0,
          zIndex: (t) => t.zIndex.appBar,
          bgcolor: "background.paper",
          borderTop: 1,
          borderColor: "divider",
          px: { xs: 2, md: 4 },
          py: 1,
          pb: "max(8px, env(safe-area-inset-bottom))",
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          component="form"
          sx={{ alignItems: "center" }}
          onSubmit={(e) => {
            e.preventDefault();
            if (barDraft.trim()) setDraftRequest({ id: Date.now(), text: barDraft });
            setBarDraft("");
            show();
          }}
        >
          <AutoAwesome color="primary" />
          <TextField
            size="small"
            fullWidth
            value={barDraft}
            onChange={(e) => setBarDraft(e.target.value)}
            placeholder={`Ask about ${page} or anything in Strategy Lab`}
            slotProps={{
              htmlInput: { maxLength: 2000, "aria-label": "Message the global assistant" },
            }}
          />
          <Button type="submit" aria-haspopup="dialog" aria-expanded={open}>
            Chat
          </Button>
        </Stack>
      </Box>
      {visited && (
        <Drawer
          data-assistant-exclude
          container={() => document.fullscreenElement ?? document.body}
          anchor="right"
          open={open}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: true }}
          slotProps={{
            paper: {
              role: "dialog",
              "aria-modal": true,
              "aria-labelledby": "global-assistant-title",
              id: "global-assistant",
              sx: {
                width: { xs: "100%", sm: expanded ? 860 : 560 },
                display: "flex",
                flexDirection: "column",
                maxWidth: "100%",
              },
            },
          }}
        >
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", p: 2, borderBottom: 1, borderColor: "divider" }}
          >
            <AutoAwesome color="primary" />
            <Box sx={{ flex: 1 }}>
              <Typography id="global-assistant-title" variant="h6">
                Your Strategy Lab guide
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Local AI · Reading {page}
              </Typography>
            </Box>
            <Button
              size="small"
              onClick={() => setExpanded((value) => !value)}
              sx={{ display: { xs: "none", sm: "inline-flex" } }}
            >
              {expanded ? "Narrow" : "Expand"}
            </Button>
            <IconButton aria-label="Close assistant" onClick={() => setOpen(false)}>
              <Close />
            </IconButton>
          </Stack>
          <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 1.5 }}>
              Ask what something means, understand what you see, or work out your next step. Each
              question includes the current page&apos;s text. Charts and unfinished form entries
              aren&apos;t included.
            </Typography>
            <AssistantChat
              key={session}
              context={{ kind: "general" }}
              localOnly
              shelf
              draftRequest={draftRequest}
              pageContext={readPageContext}
              suggestions={[
                "Explain this page in plain English",
                "What should I look at first?",
                "What can I do on this page?",
              ]}
              placeholder="What would you like to understand?"
            />
          </Box>
          <Stack direction="row" spacing={1} sx={{ p: 2, borderTop: 1, borderColor: "divider" }}>
            <Button
              size="small"
              onClick={() => {
                setDraftRequest(undefined);
                setSession((value) => value + 1);
              }}
            >
              New conversation
            </Button>
            <LinkButton href="/assistant" size="small" onClick={() => setOpen(false)}>
              Open analyst chat
            </LinkButton>
          </Stack>
        </Drawer>
      )}
    </>
  );
}
