import { hostname, networkInterfaces } from "node:os";
import { networkKind } from "@strategy-lab/shared";

export interface PhoneAddress {
  kind: "home" | "tailscale" | "name";
  url: string;
  /** Plain words: "Home Wi-Fi", "Tailscale (anywhere)", "This Mac's name". */
  label: string;
}

/**
 * The addresses a phone can use to reach this computer's phone port: its home
 * network address, its Tailscale address (works away from home once Tailscale
 * is set up) and its Bonjour name. Tailscale comes first when there is one.
 */
export function phoneAddresses(port: number): PhoneAddress[] {
  const home: PhoneAddress[] = [];
  const tail: PhoneAddress[] = [];
  // Wi-Fi and Ethernet first; virtual machine and container bridges last.
  const rank = (name: string) =>
    /^(en|eth|wlan|wlp|enp|wi-?fi|ethernet)/i.test(name)
      ? 0
      : /^(docker|br-|bridge|vmnet|vboxnet|veth|virbr)/i.test(name)
        ? 2
        : 1;
  const nics = Object.entries(networkInterfaces()).sort(([a], [b]) => rank(a) - rank(b));
  for (const [, list] of nics) {
    for (const nic of list ?? []) {
      if (nic.internal || nic.family !== "IPv4") continue;
      const kind = networkKind(nic.address);
      if (nic.address.startsWith("169.254.")) continue;
      if (kind === "home")
        home.push({ kind, url: `http://${nic.address}:${port}`, label: "Home Wi-Fi" });
      else if (kind === "tailscale")
        tail.push({ kind, url: `http://${nic.address}:${port}`, label: "Tailscale (anywhere)" });
    }
  }
  const out = [...tail.slice(0, 1), ...home.slice(0, 2)];
  const name = hostname().trim();
  if (name && /^[a-z0-9.-]+$/i.test(name)) {
    const local = name.toLowerCase().endsWith(".local") ? name : `${name}.local`;
    out.push({
      kind: "name",
      url: `http://${local.toLowerCase()}:${port}`,
      label: "This computer's name",
    });
  }
  return out;
}
