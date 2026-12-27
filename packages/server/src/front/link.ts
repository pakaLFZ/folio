/**
 * The device the front shows and whether its server answers. A small request
 * every few seconds tells a live link from one that has silently frozen, which
 * an ssh forward can stay for most of a minute.
 */
export interface FrontDevice {
  id: string;
  name: string;
  /** `ssh` for another machine, `local` for this one, `offline` for the copies of an ssh device. */
  kind: "ssh" | "local" | "offline";
  state: "idle" | "connecting" | "connected" | "failed";
  error?: string;
  /** Its server's address here, with any path prefix. */
  url?: string | null;
  /** The workspace holding the ssh device's copies. */
  copies?: string | null;
}

export type Phase = "connecting" | "connected" | "lost";

export interface LinkTimes {
  beatMs: number;
  answerMs: number;
  misses: number;
}

const TIMES: LinkTimes = { beatMs: 2500, answerMs: 4000, misses: 3 };

export class Link {
  device: FrontDevice | null = null;
  phase: Phase = "connecting";
  private missed = 0;
  /** Requests that wait for the phase to change. */
  private waiting: (() => void)[] = [];
  private timer: NodeJS.Timeout | null = null;
  /** Counts devices set, so an answer for the one before is ignored. */
  private turn = 0;

  /**
   * @param changed - called on every change of phase, with the new one.
   * @param times - how often to ask, how long to wait and how many misses make a lost link.
   */
  constructor(private readonly changed: (phase: Phase) => void, private readonly times: LinkTimes = TIMES) {}

  /** The server's address with a trailing slash, null without one. */
  get base(): string | null {
    const url = this.device?.url;
    return url ? url.replace(/\/*$/, "/") : null;
  }

  /** Show a device, or take its new state. */
  set(device: FrontDevice): void {
    const same = this.device?.id === device.id && this.device.url === device.url && this.device.state === device.state;
    this.device = device;
    if (same) return;
    this.turn += 1;
    this.missed = 0;
    if (this.timer) clearTimeout(this.timer);
    // Through "connecting" even from one live device to another, so what starts with a link starts for the new one.
    this.move(device.state === "failed" ? "lost" : "connecting");
    if (device.state === "connected" && this.base) void this.beat(this.turn);
  }

  stop(): void {
    this.turn += 1;
    if (this.timer) clearTimeout(this.timer);
  }

  /** Resolves once the device is no longer connecting, or after `ms`. */
  settled(ms: number): Promise<void> {
    if (this.phase !== "connecting") return Promise.resolve();
    return new Promise((done) => {
      const timer = setTimeout(done, ms);
      timer.unref();
      this.waiting.push(() => (clearTimeout(timer), done()));
    });
  }

  /** Resolves once the device answers, however long that takes; true then, false when `gone` came first. */
  async answers(gone: Promise<void>): Promise<boolean> {
    let left = false;
    void gone.then(() => (left = true));
    while (this.phase !== "connected" && !left) await Promise.race([gone, new Promise<void>((done) => this.waiting.push(done))]);
    return !left;
  }

  private move(phase: Phase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    for (const go of this.waiting.splice(0)) go();
    this.changed(phase);
  }

  private async beat(turn: number): Promise<void> {
    const gone = await this.ask();
    if (turn !== this.turn) return;
    this.missed = gone === null ? 0 : this.missed + 1;
    if (gone === null) this.move("connected");
    else if (gone === "refused" || this.missed >= this.times.misses) this.move("lost");
    this.timer = setTimeout(() => void this.beat(turn), this.missed ? this.times.beatMs / 5 : this.times.beatMs);
    this.timer.unref();
  }

  /** Ask the server who it is: null when it answers, else whether the address refused or stayed silent. */
  private async ask(): Promise<"refused" | "silent" | null> {
    try {
      const res = await fetch(`${this.base}api/whoami`, { signal: AbortSignal.timeout(this.times.answerMs) });
      await res.arrayBuffer();
      return null;
    } catch (error) {
      const code = ((error as Error).cause as NodeJS.ErrnoException | undefined)?.code;
      return code === "ECONNREFUSED" ? "refused" : "silent";
    }
  }
}
