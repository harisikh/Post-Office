import { useCallback, useEffect, useRef, useState } from 'react';

import { assetBlob } from './sealed';
import type { SealedAsset } from './types';

/**
 * THE TRANSPORT — the part of the machine that actually holds the recording.
 *
 * BRIEF §5.3 puts a tape and a disc into a brass cabinet with two ways in, and
 * this is the mechanism inside it: one media element, one decoded Blob, one
 * object URL, and the four things she can do to them. Machine.tsx is the
 * casting around this; it owns no bytes of its own.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A HOOK AND NOT PART OF THE COMPONENT.
 *
 * BRIEF §9 says her phone holds the padded plaintext, the JSON string, the
 * base64 inside it, the decoded bytes and then the Blob — four or five copies
 * of a file that is comfortable on a laptop. The rule that keeps that survivable
 * is "never more than one decrypted asset at a time", and a rule like that has
 * to live in ONE place or it is not a rule, it is a convention two components
 * are each hoping the other is keeping.
 *
 * So there is exactly one of these per machine, it is the only thing in the
 * project that calls assetBlob(), and it is the only thing that calls
 * createObjectURL. Loading a second asset revokes the first before it decodes
 * anything. Unmounting revokes and detaches. There is no path through this file
 * that leaves two blobs alive.
 *
 * ---------------------------------------------------------------------------
 * THE ONE RULE THAT WILL SILENTLY BREAK THIS ON HER PHONE.
 *
 * Safari on iOS refuses to begin playback except inside a direct user gesture,
 * and it refuses SILENTLY — the returned promise rejects and nothing else
 * happens, which on a site with no error text anywhere (BRIEF §8.1) is
 * indistinguishable from a machine that is simply broken.
 *
 * A gesture is spent by the first `await`. So `toggle()` below calls .play()
 * SYNCHRONOUSLY, on the first line, before anything else can happen — no await
 * in front of it, no promise chain leading to it, and emphatically not inside an
 * effect that a state change scheduled. It is called from the lever's
 * onPointerDown and it plays on that same tick or not at all.
 *
 * That is also why `load()` exists as a separate step and why the decode is done
 * THERE. Turning ~6MB of base64 into bytes is not free, and doing it inside the
 * play handler would put real work between her finger and .play(). By the time
 * the lever can be pushed, `src` has been set for a while and the element has
 * had time to buffer — so the lever's whole job is one synchronous call.
 *
 * Desktop Safari and every Chrome will let a mistake here work perfectly. Only
 * a real iPhone will tell the truth about it.
 */

/** How full each spool is at the two ends of the tape, as a CSS percentage. */
const SPOOL_FULL = 78;
const SPOOL_EMPTY = 34;

/** How long the tape takes to wind itself back to the start, in ms. */
const REWIND = 1100;

export interface Deck {
  /** True once the cassette is seated in the well / the disc is on the spindle. */
  loaded: boolean;
  /** True while the transport is actually running. */
  running: boolean;
  /**
   * True from the first time the lever is pulled until the object is ejected.
   *
   * The lamp, rather than the transport. A projector that went dark every time
   * she paused would strobe the whole room on and off around her, and a real
   * one does not — the lamp stays lit and the picture stops moving. So the
   * picture and the room's dimming both follow this and not `running`, which
   * means each of them transitions exactly twice: on at the first pull of the
   * lever, off when she takes the disc out.
   */
  started: boolean;
  /** 0 at the head of the tape, 1 at the end. What the reels are reading. */
  position: number;
  /**
   * The element the picture comes out of, for a disc. Null for a tape, which
   * has nothing to show — its element is created off-DOM and never rendered,
   * so there is no `<audio>` tag anywhere in this project to accidentally
   * un-hide (BRIEF §5.3).
   */
  video: HTMLVideoElement | null;
  /** Seat the object. Decodes, creates the one object URL, sets src. */
  load: () => void;
  /** Run or stop. MUST be called straight out of a pointer handler. */
  toggle: () => void;
  /** Give the object back and empty the machine. */
  eject: () => void;
}

/**
 * `asset` is the one thing this machine can play, or null if the payload had
 * nothing in it. `kind` decides which element is built — an off-DOM Audio for a
 * tape, a real <video> for a disc, because a picture has to be somewhere.
 */
export function useDeck(asset: SealedAsset | null): Deck {
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [position, setPosition] = useState(0);

  /* The media element, the object URL, and the rewind's frame handle. Refs
   * rather than state: every one of them is touched from handlers that must not
   * wait for a render, and none of them is drawn. */
  const media = useRef<HTMLMediaElement | null>(null);
  const url = useRef<string | null>(null);
  const winding = useRef<number | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);

  const kind = asset?.kind ?? null;

  /**
   * Lets go of the bytes. Called before loading anything else, on eject, and on
   * unmount — the three ways a machine can stop holding a recording.
   *
   * The order matters. The element is detached from the URL FIRST and told to
   * re-read it; revoking a URL a media element is still pointed at leaves the
   * element holding the buffer it already fetched, which is the copy that
   * actually costs megabytes. `load()` on an element with no src is what makes
   * it drop that buffer.
   */
  const drop = useCallback(() => {
    if (winding.current !== null) {
      cancelAnimationFrame(winding.current);
      winding.current = null;
    }

    const element = media.current;
    if (element !== null) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }

    if (url.current !== null) {
      URL.revokeObjectURL(url.current);
      url.current = null;
    }
  }, []);

  /* Nothing survives the machine going away. */
  useEffect(() => drop, [drop]);

  /*
   * A NEW ASSET MEANS THE OLD ONE IS GONE.
   *
   * In practice this never fires with a loaded deck — a stage holds one piece
   * of mail and unmounts before the next is opened. It is here because "one
   * asset at a time" has to be true structurally rather than because of how the
   * callers happen to be arranged today.
   */
  useEffect(() => {
    drop();
    setLoaded(false);
    setRunning(false);
    setStarted(false);
    setPosition(0);
  }, [asset, drop]);

  const load = useCallback(() => {
    if (asset === null || loaded) return;

    /* Whatever was in here before, out first. */
    drop();

    /*
     * The element is built here rather than on mount, so a machine she never
     * loads anything into never allocates one.
     *
     * A tape's element is created with `new Audio()` and is never appended to
     * the document. That is not an optimisation — BRIEF §5.3 forbids "a
     * `<video>` or `<audio>` tag sitting on top of the page", and an element
     * that is not in the DOM cannot acquire controls, cannot be styled into
     * view by a later stylesheet, and cannot be found by anything looking for
     * one. A disc needs a real element because a picture has to land somewhere;
     * that one is rendered by Machine.tsx with no `controls` attribute.
     */
    let element = media.current;
    if (element === null) {
      if (kind === 'video') {
        const created = document.createElement('video');
        created.playsInline = true;
        /* Belt and braces: the attribute is what old iOS actually reads, and
         * without it a video goes fullscreen with Apple's own chrome over it —
         * which is precisely the visible media control §5.3 rules out. */
        created.setAttribute('playsinline', '');
        created.setAttribute('webkit-playsinline', '');
        element = created;
        setVideo(created);
      } else {
        element = new Audio();
      }
      element.preload = 'auto';
      media.current = element;
    }

    const object = URL.createObjectURL(assetBlob(asset));
    url.current = object;
    element.src = object;
    element.load();

    setLoaded(true);
    setPosition(0);
  }, [asset, loaded, kind, drop]);

  /**
   * RUN, OR STOP. The first statement is the .play() call and that is the whole
   * design of this function — see the note at the top of the file.
   */
  const toggle = useCallback(() => {
    const element = media.current;
    if (element === null) return;

    if (element.paused) {
      /* If she is pushing the lever again after the tape ran out, it is back at
       * the head — the rewind already put it there. Nothing to reset. */
      if (winding.current !== null) {
        cancelAnimationFrame(winding.current);
        winding.current = null;
        setPosition(0);
      }

      /*
       * SYNCHRONOUS, FIRST, NO AWAIT. Everything below this line is bookkeeping
       * that happens after the browser has already been told to play.
       *
       * The rejection is swallowed on purpose. A refusal here produces a lever
       * that came down and a machine that stayed quiet, which is the same
       * wordless refusal a wrong password gets (BRIEF §8.1) — there is nothing
       * in this project that could report it and nothing that should.
       */
      const begun = element.play();
      if (begun !== undefined) void begun.catch(() => undefined);
      setRunning(true);
      setStarted(true);
    } else {
      element.pause();
      setRunning(false);
    }
  }, []);

  const eject = useCallback(() => {
    drop();
    media.current = null;
    setVideo(null);
    setLoaded(false);
    setRunning(false);
    setStarted(false);
    setPosition(0);
  }, [drop]);

  /*
   * WHERE THE TAPE IS, READ OFF THE TRANSPORT ITSELF.
   *
   * `timeupdate` fires about four times a second, which sounds coarse until you
   * work out what it is driving: a spool whose radius travels 44% across the
   * whole recording. Four hundred steps over a three-minute tape is a hundredth
   * of a percent each, and there is no frame loop anywhere in this room for it
   * to have to justify itself against.
   */
  useEffect(() => {
    const element = media.current;
    if (element === null || !loaded) return undefined;

    const onTime = () => {
      const { currentTime, duration } = element;
      if (!Number.isFinite(duration) || duration <= 0) return;
      setPosition(Math.min(1, currentTime / duration));
    };

    /*
     * IT STOPS, AND THEN IT WINDS ITSELF BACK.
     *
     * BRIEF §5.3 wants nothing here to look digital, and a player that finishes
     * and sits at the end with a full take-up reel is a progress bar that has
     * reached 100%. A tape deck at the end of a side stops, and then you wind
     * it back — so the transport does that itself, visibly, over about a
     * second, and lands at the head.
     *
     * That is also what makes playing it again ONE action: the lever is the only
     * thing she has to touch, because the tape is already where it needs to be.
     */
    const onEnded = () => {
      setRunning(false);
      element.currentTime = 0;

      const from = performance.now();
      const step = (now: number) => {
        const through = Math.min(1, (now - from) / REWIND);
        /* Fast at first and slowing as the reel fills — which is what a rewind
         * actually does, because the take-up radius is growing. */
        setPosition(1 - (1 - (1 - through) ** 2));
        if (through < 1) {
          winding.current = requestAnimationFrame(step);
        } else {
          winding.current = null;
          setPosition(0);
        }
      };
      winding.current = requestAnimationFrame(step);
    };

    /* If she pauses from anywhere but the lever — the phone taking a call, the
     * page going to the background — the lever has to come back up with it. */
    const onPause = () => setRunning(false);
    const onPlay = () => setRunning(true);

    element.addEventListener('timeupdate', onTime);
    element.addEventListener('ended', onEnded);
    element.addEventListener('pause', onPause);
    element.addEventListener('play', onPlay);

    return () => {
      element.removeEventListener('timeupdate', onTime);
      element.removeEventListener('ended', onEnded);
      element.removeEventListener('pause', onPause);
      element.removeEventListener('play', onPlay);
    };
  }, [loaded]);

  return { loaded, running, started, position, video, load, toggle, eject };
}

/**
 * How full each spool is, given where the tape is. The supply reel empties as
 * the take-up reel fills, and the two together are the position indicator —
 * which is the one a machine of this age actually has (BRIEF §5.3).
 */
export function spools(position: number): { left: string; right: string } {
  const swing = SPOOL_FULL - SPOOL_EMPTY;
  return {
    left: `${(SPOOL_FULL - swing * position).toFixed(1)}%`,
    right: `${(SPOOL_EMPTY + swing * position).toFixed(1)}%`,
  };
}
