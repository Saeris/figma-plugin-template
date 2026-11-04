/**
 * Tests the sandbox entry through the same typed bridge the UI uses. Figma ships no headless runtime or test harness, so this swaps the `figma` global for a small fake and imports `code.ts` for real. Each assertion is about what the document ends up looking like, or what the UI is told, because that's what a plugin's users see.
 *
 * The fake only proves your logic against your idea of the Plugin API, not Figma's real behavior, so keep it minimal and still try changes in Figma. Grow it only as far as your handlers need.
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vite-plus/test";
import { uiBridgeOver, type UiBridge } from "../../ipc/bridge.js";
import { toSubscription } from "../../ipc/disposable.js";
import type { Channel } from "../../ipc/transport.js";

type Listener = (message: unknown) => void;

const fakeFigma = (): {
  figma: Record<string, unknown>;
  page: { selection: unknown[]; children: { x: number; fills: unknown[] }[] };
  uiChannel: Channel;
  changeSelection: (nodes: unknown[]) => void;
} => {
  const toMain = new Set<Listener>();
  const toUi = new Set<Listener>();
  // Deferred, because the real channel is asynchronous `postMessage`.
  const send = async (
    listeners: Set<Listener>,
    message: unknown
  ): Promise<void> => {
    await Promise.resolve();
    for (const listener of listeners) listener(message);
  };

  const page = {
    selection: [] as unknown[],
    children: [] as { x: number; fills: unknown[] }[],
    appendChild(node: { x: number; fills: unknown[] }): void {
      this.children.push(node);
    }
  };

  const documentEvents = new Map<string, () => void>();

  return {
    page,
    figma: {
      currentPage: page,
      showUI: vi.fn<(html: string, options: ShowUIOptions) => void>(),
      closePlugin: vi.fn<(message?: string) => void>(),
      createRectangle: () => ({ x: 0, fills: [] }),
      viewport: { scrollAndZoomIntoView: vi.fn<(nodes: unknown[]) => void>() },
      on: (event: string, listener: () => void) => {
        documentEvents.set(event, listener);
      },
      ui: {
        postMessage: (message: unknown) => void send(toUi, message),
        on: (_event: "message", listener: Listener) => toMain.add(listener),
        off: (_event: "message", listener: Listener) => toMain.delete(listener)
      }
    },
    uiChannel: {
      post: (envelope) => void send(toMain, envelope),
      subscribe: (listener) => {
        toUi.add(listener);
        return toSubscription(() => toUi.delete(listener));
      }
    },
    changeSelection: (nodes) => {
      page.selection = nodes;
      documentEvents.get("selectionchange")?.();
    }
  };
};

describe("sandbox entry", () => {
  let fake: ReturnType<typeof fakeFigma>;
  let ui: UiBridge;

  beforeEach(async () => {
    fake = fakeFigma();
    vi.stubGlobal("figma", fake.figma);
    vi.stubGlobal("__html__", "<html></html>");
    ui = uiBridgeOver(fake.uiChannel);
    // `code.ts` wires itself up on import, so each test needs a fresh evaluation.
    vi.resetModules();
    await import("../code.js");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens the UI with theme colors, without which every --figma-color-* variable is undefined", () => {
    expect(fake.figma.showUI).toHaveBeenCalledWith(
      "<html></html>",
      expect.objectContaining({ themeColors: true })
    );
  });

  it("adds the requested rectangles to the page without stacking them", async () => {
    await expect(ui.call("createRectangles", { count: 3 })).resolves.toEqual({
      created: 3
    });

    expect(fake.page.children).toHaveLength(3);
    expect(new Set(fake.page.children.map(({ x }) => x)).size).toBe(3);
  });

  it("selects what it created, so the user can act on the result straight away", async () => {
    await ui.call("createRectangles", { count: 2 });

    expect(fake.page.selection).toEqual(fake.page.children);
  });

  it("keeps the UI's selection count live as the user selects layers", async () => {
    const counts: number[] = [];
    ui.on("selectionChanged", ({ count }) => counts.push(count));

    fake.changeSelection([{}, {}]);

    await vi.waitFor(() => expect(counts).toEqual([2]));
  });

  it("closes the plugin with the UI's message", async () => {
    await ui.call("close", { notify: "Done" });

    expect(fake.figma.closePlugin).toHaveBeenCalledWith("Done");
  });
});
