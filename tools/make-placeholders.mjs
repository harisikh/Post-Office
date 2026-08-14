#!/usr/bin/env node
/**
 * make-placeholders.mjs
 * ---------------------------------------------------------------------------
 * Writes three obviously-fake files into content/assets/, so that all three
 * asset paths — audio, video, image — can be exercised end to end before any
 * real recording exists.
 *
 *   placeholder-tape.m4a    2s  AAC in an M4A container
 *   placeholder-disc.mp4    2s  H.264 in an MP4 container, 320x568
 *   placeholder-photo.png   1   a checkerboard
 *
 * ---------------------------------------------------------------------------
 * THEY ARE REAL FILES IN THE REAL FORMATS, AND THAT IS THE ENTIRE POINT.
 *
 * A placeholder that is a text file with ".mp4" on the end tests nothing worth
 * testing. It would pass the size ceiling, pass the extension allowlist, base64
 * cleanly, decrypt cleanly, and fail on her phone — which is the one place
 * failure is unrecoverable, because there is no error text anywhere in this
 * site (BRIEF §8.1) and a tape that will not play is indistinguishable from a
 * tape that will not open.
 *
 * So these are genuinely encoded: real AAC, real H.264, a real PNG. If one of
 * them plays on an iPhone, the pipeline is proven for everything of that kind
 * that comes after it.
 *
 * ---------------------------------------------------------------------------
 * NO ffmpeg REQUIRED, BECAUSE THIS IS A MAC.
 *
 * macOS ships two encoders in /usr/bin that between them cover audio and video,
 * and Node's own zlib covers the image:
 *
 *   afconvert    AAC. Part of CoreAudio, on every Mac, no install.
 *   swiftc       AVFoundation, via a small program compiled on the fly. It is
 *                the same encoder QuickTime uses.
 *
 * That matters because the alternative is telling myself to "just install
 * ffmpeg first", and a setup step between me and posting something is a step
 * that eventually stops the posting. ffmpeg is still what the README recommends
 * for REAL files, where control over bitrate and scaling is worth having; this
 * is only for the stand-ins.
 *
 * If either tool is missing, that one file is skipped with a loud note and the
 * others are still written. A partial set of placeholders is more useful than a
 * refusal.
 *
 * ---------------------------------------------------------------------------
 * WHAT MAKES THEM "OBVIOUSLY FAKE".
 *
 * Deliberate, not incidental. The audio is two flat beeps, the video is a
 * sliding bar with a counter, and the image is a checkerboard — none of which
 * could be mistaken for something I recorded, at a glance, in a hurry, months
 * from now. A placeholder that looks plausible is a placeholder that ships.
 *
 * They are also marked in the manifest (`"placeholder": true`), which is what
 * makes `npm run seal` and `npm run preflight` list them on every run.
 */

import { writeFile, mkdir, rm } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const OUT = path.join(root, 'content/assets');

const written = [];
const skipped = [];

/* ---------------------------------------------------------------------------
 * THE IMAGE — a PNG, written by hand.
 *
 * A PNG is four chunks and a CRC, and Node already has the only hard part
 * (deflate) built in. That is a much better trade than shelling out to `sips`,
 * which would work but would make the simplest of the three the one with an
 * external dependency.
 * ------------------------------------------------------------------------- */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function checkerboardPng(width, height, square) {
  /* Raw RGB, one filter byte per scanline (0 = none). */
  const raw = Buffer.alloc(height * (1 + width * 3));
  let at = 0;

  for (let y = 0; y < height; y += 1) {
    raw[at] = 0;
    at += 1;
    for (let x = 0; x < width; x += 1) {
      const dark = (Math.floor(x / square) + Math.floor(y / square)) % 2 === 0;
      /* In the room's palette rather than magenta — obviously fake without
       * being obviously ugly if it is ever seen for a second by accident. */
      raw[at] = dark ? 0x2a : 0xd4;
      raw[at + 1] = dark ? 0x19 : 0xb1;
      raw[at + 2] = dark ? 0x0c : 0x63;
      at += 3;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; /* bit depth */
  ihdr[9] = 2; /* colour type: truecolour */

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------------------------------------------------------------------------
 * THE AUDIO — a WAV built here, handed to afconvert to become real AAC.
 * ------------------------------------------------------------------------- */

function beepWav({ rate = 22050, seconds = 2 }) {
  const samples = rate * seconds;
  const data = Buffer.alloc(samples * 2);

  for (let i = 0; i < samples; i += 1) {
    const t = i / rate;
    /* Two flat beeps with silence between them. Nobody will mistake this for
     * something I said. */
    const sounding = t % 1 < 0.28;
    const hz = t < 1 ? 440 : 660;
    const value = sounding ? Math.sin(2 * Math.PI * hz * t) * 0.22 : 0;
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); /* PCM */
  header.writeUInt16LE(1, 22); /* mono */
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

/* ---------------------------------------------------------------------------
 * THE VIDEO — AVFoundation, through a Swift program compiled on the fly.
 *
 * Portrait and phone-shaped, because that is what a video of me actually is,
 * and BRIEF §5.3 makes size the whole point for a disc: it is projected onto
 * the wall of the post office rather than shown in a peephole. A landscape
 * placeholder would have made every layout decision in the next session against
 * the wrong shape.
 * ------------------------------------------------------------------------- */

const SWIFT_SOURCE = `
import AVFoundation
import CoreGraphics
import Foundation

let out = URL(fileURLWithPath: CommandLine.arguments[1])
try? FileManager.default.removeItem(at: out)

let W = 320, H = 568
let FPS: Int32 = 24
let TOTAL = Int(FPS) * 2

guard let writer = try? AVAssetWriter(outputURL: out, fileType: .mp4) else { exit(1) }
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: W,
  AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoAverageBitRateKey: 300_000,
  ],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
  assetWriterInput: input,
  sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32ARGB),
    kCVPixelBufferWidthKey as String: W,
    kCVPixelBufferHeightKey as String: H,
  ])
writer.add(input)
writer.startWriting()
writer.startSession(atSourceTime: .zero)

let space = CGColorSpaceCreateDeviceRGB()

for frame in 0..<TOTAL {
  while !input.isReadyForMoreMediaData { usleep(2000) }
  var pb: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb)
  guard let buffer = pb else { break }
  CVPixelBufferLockBaseAddress(buffer, [])
  let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(buffer), width: W, height: H,
    bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
    space: space, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!

  // Obviously a test card: flat ground, a bar sliding down it, and a counter.
  ctx.setFillColor(CGColor(red: 0.11, green: 0.09, blue: 0.07, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
  ctx.setFillColor(CGColor(red: 0.83, green: 0.62, blue: 0.25, alpha: 1))
  let y = CGFloat(frame) / CGFloat(TOTAL) * CGFloat(H - 40)
  ctx.fill(CGRect(x: 0, y: y, width: CGFloat(W), height: 40))
  ctx.setFillColor(CGColor(red: 0.9, green: 0.85, blue: 0.7, alpha: 1))
  ctx.fill(CGRect(x: 20, y: CGFloat(H) / 2 - 6, width: CGFloat(12 * (frame % 8 + 1)), height: 12))

  CVPixelBufferUnlockBaseAddress(buffer, [])
  adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: FPS))
}

input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
if writer.status != .completed { exit(1) }
`;

async function main() {
  await mkdir(OUT, { recursive: true });

  /* ---- the image ------------------------------------------------------ */

  const png = checkerboardPng(900, 1100, 60);
  await writeFile(path.join(OUT, 'placeholder-photo.png'), png);
  written.push(`placeholder-photo.png  ${(png.length / 1024).toFixed(0)}KB  image/png`);

  /* ---- the audio ------------------------------------------------------ */

  const scratch = path.join(tmpdir(), `post-office-placeholders-${process.pid}`);
  await mkdir(scratch, { recursive: true });

  try {
    const wav = path.join(scratch, 'beep.wav');
    const m4a = path.join(OUT, 'placeholder-tape.m4a');
    await writeFile(wav, beepWav({}));
    execFileSync('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', wav, m4a], {
      stdio: 'pipe',
    });
    const { size } = await import('node:fs/promises').then((fs) => fs.stat(m4a));
    written.push(`placeholder-tape.m4a   ${(size / 1024).toFixed(0)}KB  audio/mp4 (AAC)`);
  } catch (err) {
    skipped.push(`placeholder-tape.m4a — afconvert failed: ${err.message.split('\n')[0]}`);
  }

  /* ---- the video ------------------------------------------------------ */

  try {
    const source = path.join(scratch, 'mkvid.swift');
    const binary = path.join(scratch, 'mkvid');
    const mp4 = path.join(OUT, 'placeholder-disc.mp4');

    await writeFile(source, SWIFT_SOURCE);
    execFileSync('/usr/bin/swiftc', ['-O', '-o', binary, source], { stdio: 'pipe' });
    execFileSync(binary, [mp4], { stdio: 'pipe' });

    const { size } = await import('node:fs/promises').then((fs) => fs.stat(mp4));
    written.push(`placeholder-disc.mp4   ${(size / 1024).toFixed(0)}KB  video/mp4 (H.264)`);
  } catch (err) {
    skipped.push(
      `placeholder-disc.mp4 — swiftc/AVFoundation failed: ${err.message.split('\n')[0]}\n` +
        `    Xcode command line tools may not be installed: xcode-select --install`,
    );
  }

  await rm(scratch, { recursive: true, force: true });

  /* ---- say what happened ---------------------------------------------- */

  console.log(`[placeholders] wrote ${written.length} file(s) into content/assets/:`);
  for (const one of written) console.log(`[placeholders]   · ${one}`);

  if (skipped.length > 0) {
    console.log('');
    console.log(`[placeholders] ${skipped.length} could NOT be written:`);
    for (const one of skipped) console.log(`[placeholders]   · ${one}`);
  }

  console.log('');
  console.log('[placeholders] These are stand-ins and they are marked as such in the');
  console.log('[placeholders] manifest ("placeholder": true). Both "npm run seal" and');
  console.log('[placeholders] "npm run preflight" list every one still on the wall.');
}

main().catch((err) => {
  console.error('[placeholders] failed:', err.message ?? err);
  process.exitCode = 1;
});
