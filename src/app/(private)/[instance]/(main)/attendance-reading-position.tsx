import { Component, type RefObject } from "react";
import type { UiDensity } from "@/lib/ui-system/tokens";

type Props = { areaRef: RefObject<HTMLElement | null>; density: UiDensity };
type State = Record<string, never>;
type Anchor = { scroller: HTMLElement; row: Element; offset: number };
type Snapshot = { queue?: Anchor; message?: Anchor; followLatest?: HTMLElement };

function firstVisibleRow(scroller: HTMLElement, selector: string): Anchor | undefined {
  const top = scroller.getBoundingClientRect().top;
  const row = Array.from(scroller.querySelectorAll(selector)).find(
    element => element.getBoundingClientRect().bottom > top,
  );
  return row && { scroller, row, offset: row.getBoundingClientRect().top - top };
}

function restoreAnchor({ scroller, row, offset }: Anchor) {
  if (!scroller.contains(row)) return false;
  const delta = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - offset;
  if (Math.abs(delta) < 1) return false;
  const previous = scroller.scrollTop;
  scroller.scrollTop += delta;
  return scroller.scrollTop !== previous;
}

/** Snapshot the current reading position before React updates the density in CSS. */
export class AttendanceReadingPosition extends Component<Props, State, Snapshot | null> {
  private measurement?: AbortController;

  componentWillUnmount() {
    this.measurement?.abort();
  }

  getSnapshotBeforeUpdate(previous: Props): Snapshot | null {
    const area = this.props.areaRef.current;
    if (!area || previous.density === this.props.density) return null;
    const snapshot: Snapshot = {};
    const queue = area.querySelector<HTMLElement>(".attendance-conversation-list");
    if (queue?.clientHeight && queue.scrollTop > 0) {
      snapshot.queue = firstVisibleRow(queue, ".attendance-conversation-item");
    }
    const history = area.querySelector<HTMLElement>(".ip-message-history");
    if (history?.clientHeight) {
      if (history.scrollHeight - history.clientHeight - history.scrollTop <= 2) {
        snapshot.followLatest = history;
      } else {
        snapshot.message = firstVisibleRow(history, "ul > li");
      }
    }
    return snapshot;
  }

  componentDidUpdate(_previous: Props, _state: State, snapshot: Snapshot | null) {
    if (!snapshot) return;
    this.measurement?.abort();
    if (snapshot.message) restoreAnchor(snapshot.message);
    const history = snapshot.followLatest;
    if (history) history.scrollTop = history.scrollHeight;

    const queue = snapshot.queue;
    if (!queue) return;
    restoreAnchor(queue);

    // Virtuoso recalculates variable row offsets after its resize observer fires.
    // The queue is stable once subsequent layout frames require no correction.
    const measurement = new AbortController();
    this.measurement = measurement;
    const stop = () => measurement.abort();
    for (const event of ["pointerdown", "wheel", "keydown", "touchstart"]) {
      queue.scroller.addEventListener(event, stop, { passive: true, signal: measurement.signal });
    }
    const deadline = performance.now() + 500;
    let stableFrames = 0;
    const settle = () => {
      if (measurement.signal.aborted) return;
      stableFrames = restoreAnchor(queue) ? 0 : stableFrames + 1;
      if (stableFrames >= 3 || performance.now() >= deadline) stop();
      else requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
  }

  render() {
    return null;
  }
}
