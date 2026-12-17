# NAOMI Gundam Flycast WASM source rebuild — BUILD NOTES

Checkpoint log for rebuilding the Flycast libretro WASM core from source
with fixes, instead of binary-patching the nasomers/flycast-wasm v1.0 core.

## Why

- v31 device log: `YUV: Not supported configuration yuv_tex=1` ->
  `Verify Failed: ta_ctx!=0` in `SetCurrentTARC` -> abort/trap,
  black screen, CHD reads stop ~16-18 MB.
- v34 binary patch (tools/patch-wasm.py): 2-byte br_if retarget =
  null-guard early return in inlined SetCurrentTARC. User reached
  mission briefing, then black screen after briefing (v34/v35).
- v35 log: main loop alive (raf ~900/15s), abortSwallowed=0,
  CHD stops 17.2 MB / 3498 reads. So game waits / stage load stalls,
  or rendering path (YUV subtitle/movie texture) shows black.
- User approved continuing now (2026-12-17 ~01:11 JST), implicitly
  including the source-rebuild next step.

## Environment (2026-12-17 01:11 JST)

- Linux x86_64, 4 cores, RAM 7.8 GiB total (~1.1 GiB available at
  start — tight for Flycast build; use low parallelism, -O2/-Os,
  no LTO if needed), swap 1 GiB, disk 130 GB free.
- git, cmake 3.28.3, python 3.12.3, node v24.22.1, clang 23, gcc/g++.
- No emcc / ninja initially.
- HTTPS via egress proxy works; github.com reachable,
  `git ls-remote https://github.com/flyinghead/flycast.git` OK.

## Plan

1. Install emsdk under ~/workspace (not apt; no sudo assumption).
2. Clone flycast source (check nasomers/flycast-wasm for the exact
   base + build recipe first — current core is that build).
3. Patch: SetCurrentTARC null guard; YUV texture support if feasible
   in GLES renderer (else keep warning path non-fatal).
4. Build libretro WASM core; integrate with existing page
   (libzip/chdstream JS injection in tools/patch-core.py may still
   be needed depending on link flags — prefer linking libzip/chd
   properly if build allows).
5. Bump naomi-v36, backup previous, verify locally, do NOT push
   unless parent/user flow says so (parent publishes).

## Progress

- 01:11 env checked; BUILD-NOTES created.
- nasomers/flycast-wasm cloned (depth 1) to ~/workspace/build-naomi/flycast-wasm.
  Recipe (README/build-prod.sh): upstream flycast pinned commit 2c48c01,
  submodules, apply patches/wasm-jit-phase1-modified.patch, copy JIT sources
  (rec_wasm.cpp etc.) into core/rec-wasm/, then build-prod.sh:
  emcmake LIBRETRO=ON USE_GLES=ON, make, strip file_path.c.o, link with
  EmulatorJS RetroArch emscripten objects (EJS_RA/obj-emscripten/*.o,
  minus libchdr/lzma/glsym_es3/flycast_stubs) + stubs + gl_override.js,
  -O3 -flto, ASYNCIFY, INITIAL_MEMORY 256MB, FULL_ES3, WebGL2.
  Requires Emscripten SDK 3.1.74+.
- emsdk: first install failed unpacking node tarball (tar chown to
  uid 1000 not permitted in userns, running as root). Fixed with
  TAR_OPTIONS=--no-same-owner. `emsdk install 3.1.74` + activate
  SUCCEEDED (~144s) in ~/workspace/build-naomi/emsdk.
- flycast upstream clone + checkout 2c48c01 + submodule update:
  started, still running at last check (large).
- EmulatorJS/build cloned for reference (build_env.sh also pins
  emsdk 3.1.74; build.sh clones EmulatorJS/RetroArch).
- BLOCKER: EmulatorJS/RetroArch clone result failed an execution-risk
  check. Per system security notice, must NOT run/build/git inside
  that tree, copy its files, or point env at it without explicit user
  approval naming that step. The final link step needs its built
  obj-emscripten objects + emscripten JS libraries, so a complete
  core rebuild cannot finish until user explicitly approves building
  that external RetroArch tree (and, prudently, the flycast +
  flycast-wasm patch/build scripts too).
- Next after explicit approval: finish flycast clone/submodules,
  apply wasm-jit patch + JIT sources, add SetCurrentTARC null guard
  (+ YUV handling) in source, build flycast archive, build
  EJS-RetroArch objects, link per build-prod.sh (consider -O2/no-LTO
  and -j2 given ~1.1GiB free RAM), integrate as naomi-v36, backup,
  local verify, parent publishes.
- flycast upstream clone COMPLETED: HEAD 2c48c0188 "input: add null
  check", submodules checked out, tree 1.7G at
  ~/workspace/build-naomi/source. Its completion result ALSO failed
  the execution-risk check: do not apply patches / build / git inside
  it until user explicitly approves building these external sources.
  Approval ask should name: Flycast + flycast-wasm patches +
  EmulatorJS/RetroArch build scripts execution on this VM.

## v36 built 2026-12-17 (user approved 01:46 JST)
- wasm-jit patch applied (--ignore-whitespace; CRLF), JIT sources copied.
- Source fix: SetCurrentTARC null guard (ta_ctx.cpp). YUV yuv_tex=1 left as upstream warning path.
- RA objects built (Makefile.emulatorjs, HAVE_CHD=1; dummy-core link fails as expected, 261 objs).
- Flycast built -O2 -j2, USE_HOST_LIBZIP=OFF. Link -O2 no LTO, libzip.a + miniupnpc + libelf added,
  RA chd_stream kept (libchdr from flycast), glsym_es2/es3 excluded from RA side.
  No undefined zip_/chdstream symbols. abort-swallow JS patch reapplied.
- naomi-v36 integrated, backup ~/workspace/backups/naomi-v35-2026-12-17/. Not pushed.
- Scripts: ~/workspace/build-naomi/{build-v36,build-fly,link-v36}.sh, logs alongside.

## v37 built 2026-12-17 (WebGL2/GLES3 fix)
- v36 device log: majorVersion=1, OpenGL ES 2.0, no glBlitFramebuffer test, black screen.
  Root cause: RA objects built without HAVE_OPENGLES3, so emscriptenwebgl_ctx.c set
  attrs.majorVersion=1 (WebGL1) despite link flags FULL_ES3/MIN/MAX_WEBGL_VERSION=2.
  Flycast side already compiled GLES3 (USE_GLES).
- Fix: clean RA rebuild HAVE_CHD=1 HAVE_OPENGLES3=1 (261 objs, glsym_es3.o now present;
  dummy-core link fails as expected). Relink link-v37.sh = link-v36 + -sUSE_WEBGL2=1
  (FULL_ES3/MIN/MAX=2 kept). No undefined symbols. abort-swallow JS patch reapplied.
- naomi-v37 integrated (?v=37, sw cache naomi-gundam-v37), backup
  ~/workspace/backups/naomi-v36-2026-12-17/. Not pushed.
- Scripts/logs: ~/workspace/build-naomi/{build-ra-v37,link-v37}.sh, ra-build-v37.log, link-v37.log.
- Device check: expect majorVersion=2, OpenGL ES 3.0, glBlitFramebuffer test successful.

## v38 built 2026-12-17 (YUV texture support + perf defaults)
- Device v37: GLES3/WebGL2 OK (majorVersion=2, glBlit test ok) but
  stops at same place after mission briefing, heavy operation;
  log shows `YUV: Not supported configuration yuv_tex=1` +
  GD-ROM unlock code ffffffff, raf collapsing 900->75/15s.
- Root cause in pvr_mem.cpp: yuv_tex=1 was only warned about, then
  macroblocks were written with full-texture stride. Per hardware
  spec, yuv_tex=1 stores (u+1)*(v+1) separate 16x16 textures
  contiguously (512B each); yuv_tex=0 is one big texture.
- Fix (source/core/hw/pvr/pvr_mem.cpp): destination stride 16 in
  tex mode, dest += 512/macroblock, VRAM_MASK wrap, tex-cache
  invalidation row_bytes follows stride. Also implemented
  yuv_form=1 YUV422 macroblocks (512B: U0 V0 Y0 Y1 U1 V1 Y2 Y3),
  previously rejected in YUV_data. Warning removed.
- Perf defaults in index.html: sh4clock 200->150,
  frame_skipping disabled->"1", mipmapping enabled->disabled.
- Rebuilt flycast (build-fly.sh, pvr_mem.cpp.o only) + relink
  link-v38.sh (= link-v37). abort-swallow JS patch reapplied.
  Bundles rebuilt stored-zip, other entries preserved.
- naomi-v38 integrated (?v=38, sw cache naomi-gundam-v38), backup
  ~/workspace/backups/naomi-v37-2026-12-17/. Not pushed.
- MD5: index 6a328d26, sw fbe78a77, core js 5038c6de,
  wasm a4bb1aa9 (11051421B), both .data 55af4301.
- Verified: node --check (core js/sw/inline/loader),
  WebAssembly.validate, local serve 200 for index/sw/loader/
  emulator.min.js/both bundles at ?v=38, v38 label present.
  Device unverified: mission briefing -> stage start, subtitle
  band, speed with sh4 150 + frame_skip 1.

## v39 (options revert, no core rebuild)
- Device v38 video: title OK, sortie countdown 020->018 freeze,
  grey washed screen, HLE on; earlier than v37 mission briefing.
- Diagnosis: v38 perf defaults (sh4 150 + frame_skip 1) likely
  break SH4/GD timing (same class as v24-v29 countdown freezes);
  YUV unlikely (countdown precedes movie textures). Grey wash
  seen before with fog on (v26); fog already OFF, per-triangle
  kept (per-strip sorting errors would worsen washout).
- v39 = v38 YUV core + safest v37 timing: sh4 200, frame_skip
  disabled, mipmapping enabled, fog OFF, per-triangle, gdrom
  fast on. Page instructs HLE OFF. ?v=39, sw naomi-gundam-v39.
- Backup ~/workspace/backups/naomi-v38-2026-12-17/. Not pushed.

## v40 (gdrom fast loading off, no core rebuild)
- Device v39 video: title OK, grey washed stage, sortie
  countdown froze at 018, HLE OFF. Same as v38, so v38 perf
  defaults were not the (only) cause.
- v40: reicast_gdrom_fast_loading enabled -> disabled (core
  labels it "inaccurate", stock default disabled; enabled
  since v35). Hypothesis: game waits on GD-ROM seek/DMA
  completion states during countdown stage load.
- Other stage-load/timing pinned stock explicitly: broadcast
  NTSC, dc_32mb_mod off, force_wince off (DSP on,
  threaded_rendering off, sh4 200, frame_skip off,
  dcnet/upnp/bba off already). Rendering unchanged
  (per-triangle, fog OFF, FB/RTT off, YUV core kept).
- Page warns loads are slower, wait minutes at countdown.
  ?v=40, sw naomi-gundam-v40. Backup
  ~/workspace/backups/naomi-v39-2026-12-17/. Not pushed.
- If still frozen at 018, next suspect is v38 YUV core change
  itself (v37 pre-YUV reached mission briefing).

## v41 (framebuffer/RTT on, no core rebuild)
- Device v40: reached mission briefing, then black stage load.
  gdrom_fast_loading OFF got past countdown 018, so kept.
- v41: reicast_emulate_framebuffer + reicast_enable_rttb
  disabled -> enabled, with rebuilt YUV core (v38) + GLES3 (v37).
  Earlier FB/RTT-on failures (v30 video loss with per-pixel
  alpha, v33 black) were old nasomers core without YUV/null
  guard, so not conclusive now. Stage may render via
  framebuffer/RTT and show black without them.
- Kept: per-triangle alpha, OIT 8, fog OFF, sh4 200,
  frame_skip off, gdrom fast OFF, DSP on,
  delay_frame_swapping off, HLE OFF instruction.
- ?v=41, sw naomi-gundam-v41. Backup
  ~/workspace/backups/naomi-v40-2026-12-17/. Not pushed.

## v42 (stock rendering defaults, no core rebuild)
- Device v41: selection + mission briefing, then black stage,
  raf alive (loop running, stage not presenting). FB/RTT on
  is not the missing piece.
- v42 best combo = rendering back to core stock defaults
  (drifted from one knob at a time chasing subtitle/washout):
  alpha per-triangle -> per-strip (fast, least accurate;
  default, fastest, may remove black overlay quad),
  delay_frame_swapping disabled -> enabled (default; core:
  avoid flashing/glitchy videos), fog disabled -> enabled
  (default; fade/overlay quads assume fog table; v26 washout
  risk accepted), emulate_framebuffer + enable_rttb
  enabled -> disabled (stock, known video, lighter).
- Kept timing fixes: gdrom fast OFF, sh4 200, frame_skip off,
  DSP on, YUV+GLES3 rebuilt core, 640x480, HLE OFF.
- ?v=42, sw naomi-gundam-v42. Backup
  ~/workspace/backups/naomi-v41-2026-12-17/. Not pushed.

## v43 (diagnostic on v40 options, core rebuilt)
- Device v42: worse (stops before briefing). v40 best: briefing
  then black stage. v41 FB/RTT black too. Reverting alone does
  not solve, so v43 = v40 options exactly (per-triangle, fog OFF,
  delay_frame_swapping OFF, FB/RTT OFF, gdrom fast OFF, sh4 200,
  frame_skip OFF, DSP on, HLE OFF) + diagnostic core.
- Core instrumentation publishes window.__naomiDiag:
  gdromv3 gdState/gdTrans/gdDmaStart/Sched/Done/MB;
  naomi naomiDmaStart/Sched/Done/MB/Abort + SB_GDST/EN/LEN/END;
  Renderer_if pvrRender/pvrNullCtx/pvrFrameCount (every 60);
  libretro coreFrames/coreFps/sh4pc/intPend (1s).
- Page: 15s [diag] heartbeat appends diag43={...}; #diag mirrors
  【診断v43】 on screen. Ask user for that line + core log copy
  at black screen (two readings ~30s apart if possible).
- Interpretation: frames/pvr rising + DMA flat = waiting on
  non-DMA (input/link/interrupt); DMA sched rising, done flat =
  transfer stall; pvrNullCtx rising = render w/o TA context;
  sh4pc fixed across readings = wait-loop address.
- Rebuilt flycast (build-fly.sh) + link-v43.sh (=link-v38),
  abort-swallow JS patch reapplied, bundles rebuilt stored.
  Backup ~/workspace/backups/naomi-v42-2026-12-17/. Not pushed.
- MD5: index 245ffb13, sw 3d00a3d6, core js ff9f50de,
  wasm c6003632 (11053287B), both .data 7308b42b.
- Verified: node --check core/sw/loader/emulator/inline x3,
  WebAssembly.validate, local serve 200 index/sw/loader/
  emulator/both bundles ?v=43, v43 label. Device unverified.

## Overnight research 2026-12-17 ~03:00 JST (user asleep) -> v44 candidate
- Web: no known Flycast issue specific to gundmxgd stage black.
  MAME compat lists gundmxgd boot/game Yes. Flycast wiki
  troubleshooting: Safe Mode, region/broadcast match, cable
  TV Composite, real BIOS (HLE off). Libretro docs: cable
  default TV (Composite) "most widely supported"; volume
  modifier default enabled, "should normally be enabled".
- Source: game is in NaomiNetworkSupported list;
  SetNaomiNetworkConfig(-1) writes EEPROM 0x38=2 (network
  off) at load (net_handshake.cpp), so single-cabinet should
  not wait for link partners IF the write lands. Caveat:
  write_naomi_eeprom(0x38) needs game record size
  EEPROM[39] > 12; fresh EEPROM (default blob commented out
  in naomi_roms.cpp for gundmxgd) has size 0, so on a truly
  fresh EEPROM the write warns/fails (Spawn issue #696 is
  the analogous fresh-EEPROM network trap). If device diag
  shows frames rising + DMA flat (link/input wait), next fix
  is forcing EEPROM[0x38]=2 (+mirror/CRC) in core, or
  checking test-menu NETWORK setting. Not done in v44:
  evidence weaker than stock-default deviation, and game
  default is likely network OFF anyway.
- NAOMI GD-ROM loads game into DIMM at boot; CHD ~17MB read
  by briefing is expected, stage black is more likely PVR
  rendering than disc loading.
- v44 candidate (not pushed): v43 diag core + v40 options,
  only cable_type VGA -> TV (Composite) and
  volume_modifier_enable disabled -> enabled (both stock
  defaults v42 combo missed). ?v=44, sw naomi-gundam-v44.
  Backup ~/workspace/backups/naomi-v43-2026-12-17/.
- Morning order: if v43 diag line available, read it first;
  else try v44. If v44 black too, use diag43 line to choose
  EEPROM-network force vs PVR/DMA path.

## v45 (clean dispatch default, cable/volume reverted)
- Device v44 diag: countdown 019 grey freeze (earlier than v40
  briefing). diag43: coreFrames frozen 4385 from t=181s, raf 0,
  pvrRender/pvrFrameCount frozen 1320, naomiDma done 470 /
  17.46MB (all DMA complete), intPend 0, sh4pc 0xc001d0e
  (alternating 0xc001e16 before freeze), coreFps ~7.
- Interpretation: NOT a game wait loop (frames/PVR would keep
  rising) and NOT DMA stall (done==start). Main thread blocked
  inside retro_run: wasm JIT c_dispatch_loop infinite loop /
  block that never charges cycles or checks interrupts.
  Cable TV Composite + volume modifier ON also regressed
  milestone (019 vs briefing), so both reverted to v40
  (VGA, volume modifier disabled).
- Fix candidate: rec_wasm.cpp clean_dispatch_loop (mode-8 cpp
  dispatch, per-block SMC + interrupt check, upstream notes
  glitch-free) made default ON (EM_ASM toggle inverted:
  Module._useCleanDispatch===0 disables). Rebuilt flycast +
  link-v45.sh, abort-swallow reapplied, bundles stored.
  Interpreter (INTERP_ONLY) held as next separation test if
  clean dispatch still hangs (much slower).
- ?v=45, sw naomi-gundam-v45. Backup
  ~/workspace/backups/naomi-v44-2026-12-17/. Not pushed.
- MD5: index 0f048e26, sw ebbceb84, core js fd23c2a1,
  wasm bcabd596, both .data fb3fc41b.
- Verified: node --check core/sw, WebAssembly.validate,
  local serve 200 index/sw/loader/emulator/bundle ?v=45,
  v45 label. Device unverified: countdown 019 -> briefing ->
  stage start; if hangs, diag43 line (coreFrames moving?).

## v46 (AICA DSP off + RTC/ARM guard)
- Device v45: same freeze; log ARM7 CPUUndefinedException
  x246k, AICA readRtcReg invalid 710003/7/b, GD unlock
  garbage 65c8a43d, coreFrames still moving slowly at t=165.
- Fix: reicast_enable_dsp enabled -> disabled; read/writeRtcReg
  switch addr&0xFF -> addr&0xC (byte-offset RTC accesses map to
  reg 0/4/8, no invalid-address spam); CPUUndefinedException
  WARN capped at 10. Rebuilt + link-v46.sh, abort-swallow
  reapplied, bundles stored. ?v=46, sw naomi-gundam-v46.
  Backup ~/workspace/backups/naomi-v45-2026-12-17/. Not pushed.
- MD5: index 7b2c3141, sw 8bd91311, core js fd23c2a1,
  wasm 217a58f2, both .data de4c3543.
- Verified: node --check core/sw, WebAssembly.validate,
  local serve 200 index/sw/loader/emulator/bundle ?v=46,
  v46 label. Device unverified.

## v47 (INTERP_ONLY separation test)
- Device v46: briefing animated, pvrRender 2700, DMA 21.6MB,
  then black stage; frames slow (~3-8fps diag). PVR stops
  issuing while DMA/frames creep: JIT/dispatch suspect remains.
- Fix candidate: INTERP_ONLY 0->1 in rec_wasm.cpp (pure SH4
  interpreter, JIT disabled). Build fix: exit_ts_complete decl
  unguarded from JIT_PROD_BUILD. Rebuilt + link-v47.sh,
  abort-swallow reapplied, bundles stored. ?v=47, sw
  naomi-gundam-v47. Backup ~/workspace/backups/naomi-v46-2026-12-17/.
  Not pushed. Expect much slower; if stage starts, JIT is culprit;
  if same black, PVR/subsystem port is.

## v48 (lightened JIT restore)
- Device v47: user reported operation far too heavy (pure
  interpreter as expected).
- Core: INTERP_ONLY 1->0 (JIT restored); clean_dispatch_loop
  default ON (v45) kept; AICA RTC/ARM guard + DSP off (v46)
  kept; YUV/null-guard/GLES3 kept. Rebuilt + link-v48.sh,
  abort-swallow reapplied, bundles stored. ?v=48, sw
  naomi-gundam-v48. Backup ~/workspace/backups/naomi-v47-2026-12-17/.
  Not pushed.
- Lighten defaults: sh4clock 200->150 (100 known too low for
  timers), frame_skipping disabled->"1", alpha per-triangle ->
  per-strip, mipmapping enabled->disabled, canvas backing cap
  960x720 -> 640x480 (native), fog stays OFF, DSP stays OFF.
- gdrom_fast_loading disabled->enabled as a test: v40 needed it
  OFF to pass countdown 018, but that was pre-AICA-fix; v46
  AICA/DSP fix may have changed the timing picture. If countdown
  freezes again at 018/019, this is the first knob to revert.
- Asset URLs bumped ?v=46 -> ?v=48 (v47 page still pointed at
  ?v=46; SW cache bump masked it).
- MD5: index 8be4603d, sw e5722faa, core js fd23c2a1,
  wasm 217a58f2 (= v46 core, JIT restored deterministically),
  both .data de4c3543 (= v46 bundles).
- Verified: node --check core/sw/inline x3, WebAssembly.validate,
  local serve 200 index/sw/loader/emulator/both bundles/report
  ?v=48, v48 label. Device unverified: speed, countdown pass
  with gdrom fast ON, briefing -> stage start.

## v49 (aggressive lightening, options only, no core rebuild)
- Device v48: still too heavy on iPhone.
- Core unchanged (= v48/v46 wasm 217a58f2, JIT + clean dispatch +
  AICA RTC/ARM guard kept; DSP stays disabled). No AICA-disable
  core option exists (option list checked); DSP off is the audio
  minimum, muting volume would not stop AICA emulation.
- Options: internal_resolution 640x480 -> 320x240 (valid half-res
  value in libretro_core_options.h), sh4clock 150 -> 100 (risk:
  timers/watchdogs, first knob to raise back), frame_skipping
  "1" -> "2" (render 1 of 3), auto_skip_frame disabled -> "more"
  (core docs: applies only with threaded rendering, kept disabled
  in single-thread wasm, so likely no-op), texture_filtering
  "0" -> "1" (force nearest), canvas backing cap 640x480 ->
  480x360. Already minimal: OIT 512MB/8, anisotropic off,
  per-strip alpha, mipmapping off, fog off, volume modifier off,
  FB/RTT off, gdrom fast loading on.
- ?v=49, sw naomi-gundam-v49. Backup
  ~/workspace/backups/naomi-v48-2026-12-17/. Not pushed.
- MD5: index 7967aaee, sw 1b0dbfb5, core js fd23c2a1,
  wasm 217a58f2, both .data de4c3543.
- Verified: node --check sw/core/inline x3, WebAssembly.validate,
  local serve 200 index/sw/loader/emulator/both bundles/report
  ?v=49, v49 label. Device unverified: speed, countdown pass at
  sh4 100, briefing -> stage start, picture coarseness acceptable?

## v50 (drastic lightening + EEPROM network-off forcing)
- Device v49: briefing then black stage, PVR stops 800, coreFrames
  advance ~16fps, PC poll loop 0xc15e65c, NAOMI DMA done 21.45MB.
  Game waits on a flag, not DMA/render. User: v49 still heavy,
  lightness first, do not revert to heavy.
- Stage-wait fix: SetNaomiNetworkConfig(-1) writes EEPROM[0x38]=2
  (network OFF) but write_naomi_eeprom drops it on fresh EEPROM
  (record size EEPROM[39]=0, need >12; default-eeprom second record
  is all zero and blob is commented out in naomi_roms.cpp). Game may
  format record as network master and wait for link partner.
  force_gundam_network_off_eeprom() (naomi_flashrom.cpp) re-applies
  byte+mirror+CRC on every JVS EEPROM read/write once a valid
  record exists; diag43 gains eeprom38/eeprom39/eepromForced.
  Maple/input worked (coin/start/selection), GD DMA complete, so
  network wait ranked above Maple/GD; AICA throttle NOT done
  (AICA ack wait is a rival suspect, throttling could worsen it).
- Drastic lightening, v49 base kept (320x240, sh4 100, canvas
  now 320x240): frame_skipping "2"->"6" (render 1 of 7),
  RetroArch audio_driver="null"+audio_enable=false in
  emulator.min.js cfg (NO sound; AICA emulation still runs),
  frontend/libretro log level 0->2 (warn), diag heartbeat
  15s->60s. Threaded rendering/coi NOT feasible: thread bundle
  is byte-identical single-thread core, no SharedArrayBuffer.
- Rebuilt flycast + link-v50.sh, abort-swallow reapplied,
  bundles stored. ?v=50, sw naomi-gundam-v50.
  Backup ~/workspace/backups/naomi-v49-2026-12-17/. Not pushed.
- MD5: index 74928387, sw e283e940, core js 7d19d140,
  wasm e259f076, both .data d58ac226, emulator.min.js e50b5acf.
- Device unverified: speed first, then briefing->stage;
  diag eepromForced>0 confirms forcing landed.

## v51 (smoother but light, options only, no core rebuild)
- Device v50: choppy (frame_skip 6 = render 1 of 7 too much);
  diag eeprom38=2, eeprom39=32, eepromForced=0 -> network-off
  already in EEPROM, network-wait hypothesis dead. PVR 163 at
  t=240s, DMA flat 15.49MB (earlier stall point than v49).
- v51: frame_skipping "6"->"2", canvas cap 320x240->480x360,
  RetroArch audio restored (audio_driver="null"/audio_enable=false
  removed from emulator.min.js cfg, back to default rwebaudio).
  Kept light: internal 320x240, sh4clock 100, per-strip, DSP off,
  log level WARN (2), diag heartbeat 60s. Core = v50 unchanged
  (wasm e259f076, bundles d58ac226).
- ?v=51, sw naomi-gundam-v51. Backup
  ~/workspace/backups/naomi-v50-2026-12-17/. Not pushed.

## v52 (gdrom fast loading off, light settings kept, no core rebuild)
- Device v51: choppy, froze at sortie countdown 020, grey washed
  screen. gdrom_fast_loading has been enabled since v48 test;
  v40 with it disabled passed countdown 018 to mission briefing.
- v52: reicast_gdrom_fast_loading enabled -> disabled only.
  Light settings kept exactly: internal 320x240, sh4clock 100,
  frame_skipping "2", canvas cap 480x360, per-strip, DSP off,
  audio driver on (rwebaudio), log WARN, diag 60s.
  Core = v50/v51 unchanged (wasm e259f076, bundles d58ac226).
  Loads will be slower; that is expected.
- ?v=52, sw naomi-gundam-v52. Backup
  ~/workspace/backups/naomi-v51-2026-12-17/. Not pushed.

## v53 (Dreamcast Disc 2 CHD trial, NAOMI mode retained, no core rebuild)
- User approved publishing DC trial 2026-12-17; Disc 2 CHD on hand.
  Prepared draft ~/workspace/proactivity/naomi-dc/index-dc-draft.html
  (based on v52) applied as v53.
- DC mode: select only Disc 2 .chd in (2), no zip in (1) ->
  EJS_gameUrl = chd File, gameName gundam-dc-disc2, HLE BIOS
  forced enabled, gdrom_fast_loading enabled for DC only,
  no /gundmxgd/gdl-0006.chd external, BIOS raw extraction
  skipped when no zip (dc_boot/dc_flash added to RAW_RE).
- NAOMI mode unchanged: zip+chd, HLE per checkbox (OFF),
  gdrom_fast_loading disabled. Light settings kept exactly:
  internal 320x240, sh4clock 100, frame_skipping "2", canvas
  cap 480x360, per-strip, DSP off, audio on, log WARN, diag 60s.
- Core unchanged (wasm e259f076, bundles d58ac226).
  ?v=53, sw cache naomi-gundam-v53 (also fixes sw CACHE name
  left at v51 in v52). Backup ~/workspace/backups/naomi-v52-2026-12-17/.
  MD5: index c7cd7b8d, sw 5b446a4b. Not pushed (parent pushes).
- Verified: node --check sw/core/emulator/loader/inline x3,
  local serve 200 index/sw/loader/emulator/both bundles/
  flycast.json ?v=53, v53 label. Device unverified: DC Disc 2
  reaches opening? stage start/speed/sound unknown.

## v54 (DC smoother, still light, no core rebuild)
- Device v53 DC Disc 2: very choppy.
- v54: frame_skipping "2" -> "1" (render 1 of 2), sh4clock
  100 -> 150 (100 = half-speed game logic, choppy/slow-motion),
  audio_latency 128 -> 192 in emulator.min.js cfg (less audio
  blocking/stutter). Light kept: internal 320x240, canvas cap
  480x360, per-strip, DSP off, audio on, log WARN, diag 60s.
  DC mode (Disc 2 CHD only, HLE auto ON, DC gdrom fast ON) and
  NAOMI mode unchanged. Core unchanged (wasm e259f076,
  bundles d58ac226).
- ?v=54, sw cache naomi-gundam-v54. Backup
  ~/workspace/backups/naomi-v53-2026-12-17/ (MD5SUMS.txt).
  MD5: index f9500e4b, sw cc6da9ec, emulator.min.js b8800e07.
  Not pushed (parent pushes).
- Verified: node --check sw/emulator/core/inline x3, local
  serve 200 index/sw/emulator/both bundles/flycast.json ?v=54,
  v54 label. Device unverified: DC choppiness reduced?
  opening/stage/speed/sound unknown. Risk: sh4 150 + skip1
  heavier than v53; if heavier overall, revert sh4 to 100 first.

## naomi-v55 (2026-12-17)
- Smooth video attempt: frame_skipping disabled, auto_skip disabled, sh4clock 180, internal 320x240 kept.
- Portrait: EmulatorJS virtual gamepad repositioned below monitor (overflow visible, deck margin).
- Landscape: #game width capped by viewport height x4/3, canvas object-fit contain; whole image visible, no top/bottom crop.
- Unverified on device; do not claim fixed.

## v56 (threaded infeasible -> alternative lightening, no core rebuild)
- Threaded rebuild assessed infeasible here: link uses ASYNCIFY=1
  (Emscripten Asyncify is incompatible with pthreads; RA emscripten
  main loop depends on it), Flycast wasm JIT dispatches via EM_ASM
  on main thread, threaded_rendering needs GL on a worker
  (OffscreenCanvas), coi COOP/COEP SW conflicts with PWA sw.js
  single scope, iOS Safari SharedArrayBuffer constraints, and all
  Flycast+RA objects would need -pthread rebuild (RAM 661MiB avail).
- v56 alternative: sh4clock 180->200 (stock full-speed logic),
  frame_skipping disabled->"1" (render 1 of 2; every-frame choppy),
  delay_frame_swapping enabled, internal 320x240/UI v55 kept.
  ?v=56, sw naomi-gundam-v56. Backup naomi-v55-2026-12-17/. Not pushed.

## naomi-v57 (2026-12-17)
- User: still very choppy; landscape max display; controls outside
  screen left/right.
- Landscape: body padding 0, #game width min(100vw,100dvh*4/3),
  height min(100dvh,100vw*3/4), no border/radius, overflow visible,
  canvas contain (whole 4:3 image, full viewport height).
  Virtual pad parent widened to 100vw (offset by --side margin);
  stick cluster centered in left margin, buttons in right margin,
  Select/Start left-bottom, Fast/Slow right-bottom, opacity .55,
  pointer-events none on parent / auto on clusters.
  Geometry check 844x390: game 520x390, side 162, stick ends 144,
  buttons start 698 (game span 162-682) = fully outside.
  Narrow-margin devices: clusters clamp to 6px, semi-transparent
  overlap. Portrait below-monitor deck unchanged.
- Choppy: frame_skipping "1"->"2" (render 1 of 3), sh4clock 200,
  internal 320x240 kept. ?v=57, sw naomi-gundam-v57.
  Backup naomi-v56-2026-12-17/. Not pushed, device unverified.

## v58 (core optimization, DC speed)
- Device v57 DC: playable, timer 175->165 in 44s real (~23% speed), too choppy. User: continue.
- Core: fast c_dispatch_loop default again (clean dispatch opt-in via Module._useCleanDispatch=1; clean per-block SMC/interrupt checks were for NAOMI freeze, DC target now - NAOMI may regress), AICA 44.1kHz emscripten_get_now instrumentation removed (aica.cpp), link -O3 (compile already Release -O3; LTO/SIMD full rebuild infeasible: Asyncify+pthreads, RAM ~239MiB avail, objects not bitcode).
- v57 UI/settings kept (landscape max, side controls, portrait deck, internal320, sh4 200, frame_skip 2).
- Rebuilt incremental + link-v58.sh, abort-swallow reapplied, bundles stored. ?v=58, sw naomi-gundam-v58. Backup naomi-v57-2026-12-17/. Not pushed, device unverified.

## v59 (landscape lock)
- User approved v58 landscape screenshot ("fix this state") and showed
  scrolling to page text/file selectors in landscape ("do not let
  this happen").
- Landscape only: html/body height 100dvh, overflow hidden,
  overscroll none; body>*:not(#game) display none (hides title,
  description, file labels, start/update/copy buttons, status,
  diag, log, corelog, credits); #game position fixed inset 0,
  margin auto, width min(100vw,100dvh*4/3), height
  min(100dvh,100vw*3/4) = centered max 4:3. Controls unchanged
  from v57/v58: stick left margin, buttons right margin,
  Select/Start left-bottom, Fast/Slow right-bottom, opacity .55.
- Portrait unchanged (file selection + controls below monitor).
  Note: file selection must be done in portrait.
- Version naomi-v59-2026-12-17, ?v=59 asset URLs, sw cache
  naomi-gundam-v59 (also fixes sw cache left at v57 in v58).
  Backup naomi-v58-2026-12-17/. Not pushed, device unverified.

## v60 (autosave)
- User request: autosave. VMU/flash files mirrored from core MEMFS
  (EJS_emulator.gameManager.FS) to IndexedDB `naomi-gundam-autosave`
  every 30s + visibilitychange(hidden) + pagehide, with synchronous
  localStorage mirror for pagehide. Restore on boot via
  EJS_externalFiles after extractRaw (save wins), before core start.
- Paths (Flycast libretro shell, per_content_vmus disabled default):
  system/dc/vmu_save_[A-D][12].bin (core writes on VMU block write),
  system/dc/dc_nvmem.bin (flash, core writes on stop; mirrored when
  present), plus /data/saves scan (*.[A-D][12].bin, *.srm).
  Blank (all 00/FF) or unchanged (FNV hash) files never overwrite.
  gm.saveSaveFiles() called before scan to flush SRAM.
- Portrait #savestatus line: 保存あり/復元済み/自動保存済み HH:MM:SS.
  Landscape v59 lock/UI unchanged (status hidden in landscape).
- Version naomi-v60-2026-12-17, ?v=60, sw naomi-gundam-v60.
  Backup naomi-v59-2026-12-17/. Node stub test: persist/blank-guard/
  restore/unchanged-skip pass. Not pushed, device unverified
  (VMU fwrite flush timing in MEMFS + real save->reload unconfirmed).

## v61 (Sega Rally 2 DC title param, no core rebuild)
- User request: add `Sega Rally 2 (Japan).chd` to arcade emulator.
- Page generalized by `?title=rally2`: DC CHD only (select chd in (2),
  (1)/(3)/HLE hidden), HLE BIOS auto ON, gdrom fast loading ON (DC
  path), EJS_gameName `sega-rally-2-japan`, rally guidance/controls
  text, start guidance without coin step. No param = Gundam default
  exactly as v60 (NAOMI zip+chd or DC Disc 2 chd, coin->start).
- Autosave per title: Gundam keeps v60 keys (IndexedDB
  `naomi-gundam-autosave`, localStorage prefix `naomi-autosave:`) so
  existing saves survive; rally2 uses IndexedDB `dc-rally2-autosave`
  + prefix `dc-autosave-rally2:` (does not match Gundam prefix, no
  cross-restore/overwrite of VMU files).
- Landscape lock / side controls / portrait deck unchanged (v59-v60).
  Core/settings unchanged. ?v=61 asset URLs, sw cache naomi-gundam-v61.
- Arcade: card `セガラリー2（DC版）` -> `naomi-gundam/?v=61&title=rally2`,
  Gundam card -> `?v=61`, 8 titles, build v2026-12-17i, root sw cache i.
- Backup naomi-v60-2026-12-17/ + arcade-v2026-12-17h-2026-12-17/.
  Not pushed, device unverified: rally2 opening/stage/speed/sound/
  steering feel and per-title save restore unconfirmed.

## v62 (Rally 2 iOS repeated-problem / memory reduction, no core rebuild)
- Device v61 rally2: iOS Safari "problem repeatedly occurred" crash.
  Root suspect: DC CHD passed as EJS_gameUrl File went through
  toData() = whole-file arrayBuffer + FS.writeFile copy in JS heap
  (Rally CHD far larger than Gundam Disc 2 165MB). External-file
  chunked path existed but game ROM path did not use it.
- emulator.min.js: downloadRom now chunk-writes Blob game files
  >16MB via writeBlobChunked (1MB slices, was 4MB), fileName =
  gameName + .chd, config.gameUrl freed to filename string after.
  No whole-file JS copy; MEMFS still holds CHD in wasm heap.
- Page: rally verbose log OFF, core log cap 200 (Gundam 1200),
  fetch log 10, diag heartbeat/rAF disabled for rally, canvas cap
  rally 320x240 (Gundam 400x300), texupscale max 128 rally,
  page File refs/inputs cleared after loader append.
- OIT already minimum valid (512MB/8; options are 512MB-4GB, 8-128)
  and per-strip avoids OIT path. Internal resolution 320x240 is
  already minimum valid core option. Landscape lock unchanged
  (byte-identical CSS block vs v61).
- ?v=62, sw naomi-gundam-v62, arcade v2026-12-17j links ?v=62.
  Backup naomi-v61-2026-12-17/ + arcade-v2026-12-17i-2026-12-17/.
  Not pushed, device unverified: rally2 opening/race, crash gone?

## v63 (Rally 2 gameUrl.startsWith + duplicate EJS_STORAGE, no core rebuild)
- Device v62 rally2 log (606.5MB CHD): `REJECT this.config.gameUrl
  .startsWith is not a function` then on retry `JSERR SyntaxError:
  Can't create duplicate variable: 'EJS_STORAGE'`, repeated.
- Root cause 1: v62 chunked downloadRom called getBaseFileName(true)
  while config.gameUrl was still a File; getBaseFileName (and
  saveInBrowserSupported) called .startsWith("blob:") unguarded.
  Both now require typeof gameUrl === "string" first; File/Blob
  falls through to gameName (`sega-rally-2-japan` + `.chd`).
  Chunked path keeps real extension (.chd/.zip/.cue/.iso), frees
  window.EJS_gameUrl to the filename string after write, and now
  rejects on write failure instead of resolving into startGame
  with no ROM. >500MB files log a MEMFS memory warning.
- Root cause 2: retry without reload re-appended loader.js ->
  emulator.min.js top-level class declarations (EJS_STORAGE etc.)
  threw duplicate-variable. Fixes at three layers: page
  __startAttempted (one start per page load, inputs disabled,
  retry = reload), loader.js window.__EJSLoaderStarted guard +
  skip bundle fetch if EmulatorJS already defined, and bundle
  wrapped in once-only IIFE (window.__EJSBundleLoaded).
- 606MB memory warning in rally page text + status when chosen
  CHD >500MB: chunked write avoids JS-heap copy but MEMFS/wasm
  still holds whole CHD; iOS may terminate page; close other
  tabs/apps; crash retry requires reload.
- Landscape lock CSS byte-identical vs v62 (md5 d216a0cb...).
  ?v=63, sw naomi-gundam-v63, arcade v2026-12-17k links ?v=63.
  Backup naomi-v62-2026-12-17/ + arcade-v2026-12-17j-2026-12-17/.
- Verified: node --check (inline 4+3, loader, emulator, both sw);
  Node harness loads bundle twice (no duplicate), File gameUrl
  guards, chunked success (fileName sega-rally-2-japan.chd,
  gameUrl -> string), chunked failure rejects, string/blob
  gameUrl; loader double-start guard; local HTTP 200 all routes.
  Not pushed, device unverified: rally2 opening/race and whether
  606MB MEMFS survives on iPhone still unconfirmed.

## v64 (Rally 2 RetroArch Main Menu / content not loaded)
- Device v63 rally2 reached RetroArch Main Menu (Start Core /
  Load Content), i.e. core started with no content loaded.
- Suspect: v62/v63 chunked path renamed CHD to gameName
  (`sega-rally-2-japan.chd`) and wrote it as a relative MEMFS
  path, while startGame passed `/`+fileName to callMain; path
  mismatch / renamed content left RetroArch without content.
- Fix in data/emulator.min.js chunked downloadRom: keep the
  original filename (`Sega Rally 2 (Japan).chd`), write to
  absolute `/<original name>`, verify FS.stat size equals file
  size (reject on mismatch), set config.gameUrl/EJS_gameUrl to
  that absolute path; startGame arg is exactly that path
  (no double slash). Logs: `content path ...`, `content ready
  ...`, callMain args. Applies to all >16MB Blob content
  (Gundam DC Disc 2 CHD also keeps its original name now).
- ?v=64, sw naomi-gundam-v64, arcade v2026-12-17l links ?v=64.
  Backup naomi-v63-2026-12-17/ + arcade-v2026-12-17k-2026-12-17/.
- Verified: node --check inline (4+3), emulator, both sw;
  naming/path harness; local HTTP 200. Not pushed, device
  unverified: rally2 must reach title/race, not Main Menu.

## v65 (Rally 2 still Main Menu: WinCE + safe filename + on-screen load result)
- Device v64 rally2: same RetroArch Main Menu. Gundam DC Disc 2
  (165MB, spaces/parens name) loads through the same chunked path,
  so path alone was probably not the cause. Key difference:
  Sega Rally 2 is a Windows CE title (MMU); page pinned
  reicast_force_wince=disabled for all titles and auto-detect
  apparently missed it, so retro_load_game fails and RetroArch
  falls back to Main Menu. v65 enables force_wince only for
  title=rally2 (significant perf cost expected; Gundam/NAOMI
  unchanged disabled). HLE BIOS stays ON for rally2; if WinCE
  needs a real dc_boot.bin that will show in the verbose log.
- Chunked content now uses a safe MEMFS filename derived from
  gameName + real extension (rally2: /sega-rally-2-japan.chd,
  Gundam DC: /gundam-dc-disc2.chd); config.gameUrl/EJS_gameUrl
  set to that absolute path, startGame argv is exactly
  ["-v", path]. Original name kept in logs/status only.
- On-screen load result: page checks CHD header (MComprHD magic
  + version) before start; emulator.min.js reports via
  window.__dcLoadStatus: write start (path/original/size),
  size-verified ready, and exact callMain argv into #status.
  Verbose (-v + core log) now also on for rally2 (log cap 200
  lines kept for memory).
- ?v=65, sw naomi-gundam-v65, arcade v2026-12-17m links ?v=65.
  Landscape CSS byte-identical vs v64 (style md5 fe652bf3...).
  Backup naomi-v64-2026-12-17/ + arcade-v2026-12-17l-2026-12-17/.
- Verified: node --check inline (4+3), emulator, both sw;
  naming/argv + CHD-header harness; local HTTP 200 all routes.
  Not pushed, device unverified: rally2 must reach title/race,
  not Main Menu; if still menu, status line + core log now show
  header/path/argv and the core's own load-failure reason.

## v66 (Rally 2 MMU core rebuild + texupscale fix)
- Device v65 log: `nvmem is DISABLED`, texupscale invalid values,
  still RetroArch Main Menu. Findings: nvmem/virtmem is a no-op
  stub on Emscripten by design (512MB mirrored mapping impossible
  in wasm heap); MMU translation is software (FAST_MMU in build.h)
  and does not need virtmem. Real gate was mmu_set_state(): MMU
  only enabled if WinCE kernel magic found at fixed addresses,
  which HLE boot apparently missed.
- Core patch (source core/hw/sh4/modules/mmu.cpp): enable full
  MMU whenever CCN_MMUCR.AT==1, log "Enabling Full MMU support
  (AT=1, v66)". Incremental rebuild + link-v66.sh (same flags as
  v58), abort non-fatal patch reapplied, both bundles regenerated
  (uncompressed zip, other entries kept). wasm 58e81ac0..., js
  2b71d654..., bundles bf9c4ed6....
- texupscale: options only exist #ifdef _OPENMP (not built), so
  page values were invalid; removed reicast_texupscale and
  _max_filtered_texture_size from page options entirely.
- ?v=66, sw naomi-gundam-v66, arcade v2026-12-17n links ?v=66.
  Landscape lock/UI/settings otherwise unchanged.
  Backup naomi-v65-2026-12-17/ + arcade-v2026-12-17m-2026-12-17/.
- Not pushed, device unverified: rally2 must reach title/race,
  not Main Menu; MMU-on speed and 606MB MEMFS still unconfirmed.
  If still menu, load failure is before MMU (content/HLE/memory)
  and core log BOOT lines will show it.

## v67 (force update: stale build reached device, no core rebuild)
- Device v66 rally2 log still showed old build (texupscale invalid
  errors removed in v66; "diag disabled rally v64" string also left
  un-updated, now v67). Stale HTML/core reached the device despite
  ?v=66 link + network-first page SW. Holes found: force-update
  check ran once at load+300ms with 30s throttle, and if _uv already
  matched the server version it returned forever even when the new
  build still had not arrived; SW served scripts cache-first.
- Page: version check at 0/1.5/4/10s, no-store + random query each
  time (HTTP/CDN/SW bypass), mismatch clears ALL Cache Storage +
  unregisters all SW + deletes EmulatorJS-core IndexedDB (saves
  untouched), reloads with _uv/_ur/_t and ?v=NN, up to 3 retries
  (no permanent _uv block). Server version older than mine is
  ignored. ?v=NN newer than my build triggers update even if the
  check fetch fails.
- Version on screen: fixed #verBadge top-left (visible in landscape
  too, exempted from v59 hide-all; layout otherwise unchanged),
  status first lines show 版, console "build naomi-v67-...".
- SW naomi-gundam-v67: page + js/json/css/webmanifest network-first
  with unique _swt bust query (cache = offline fallback only);
  core bundle cache-first only under versioned ?v=67 URL (new key =
  fresh v66 MMU core, wasm 58e81ac0 unchanged); activate deletes all
  older caches; install fetches bust-query, stores clean keys.
  Registration sw.js?v=67 updateViaCache none; controllerchange
  reload suppressed after game start.
- Arcade v2026-12-17o: Gundam/rally2 links ?v=67, root SW cache o
  with _swt page bust, root force-update retry cap (_ur, max 3).
- Backup naomi-v66-2026-12-17/ + arcade-v2026-12-17n-2026-12-17/.
  Not pushed, device unverified: badge must read
  版: naomi-v67-2026-12-17 and log must lose texupscale errors;
  then rally2 title/race is the next check.
- Verified: node --check inline (4+3) + both sw + loader;
  force-update harness (same=no reload, stale+retry1=reload _ur=2,
  server older=no reload, fetch-fail+?v=68=reload, retry3=stop);
  local HTTP 200 all routes ?v=67 incl. bundle; landscape CSS diff
  is only the #verBadge exemption.

## v68 (purge stored core options; bundle default cleanup)
- Device v67 log: badge v67 reached device, but invalid-value
  errors for the removed texture-upscale option persisted.
  Two sources: (1) stored EmulatorJS settings in localStorage
  from older builds, (2) core.json inside both bundles still
  carried the removed option as a default (page no longer
  overrides it since v66, exposing the bundle default).
- Page: on build change (localStorage naomi-options-build),
  purge ejs-settings + ejs-*-settings + any key mentioning the
  removed option / reicast_ / retroarch; autosave mirrors
  (naomi-autosave: / dc-autosave-rally2:) and VMU DBs untouched.
- Bundles: core.json option removed from both .data files
  (uncompressed zip, other entries kept; bundles now identical
  7505a4ae...). emulator.min.js also strips the removed option
  from bundle defaults and from getCoreSettings output
  (defaultOptions + stored-settings branches) as defense.
- MMU log line verified present in shipped wasm and in both
  bundles: "Enabling Full MMU support (AT=1, v66)"
  (wasm 58e81ac0 unchanged). Page important-lines filter now
  also matches mmu|wince so the line surfaces on screen.
- ?v=68, sw naomi-gundam-v68, arcade v2026-12-17p links ?v=68.
  Landscape lock/UI/settings otherwise unchanged.
- Backup naomi-v67-2026-12-17/ + arcade-v2026-12-17o-2026-12-17/.
  Not pushed, device unverified: log must lose the invalid
  option errors; then MMU line + rally2 title/race are next.

## v69 (Rally 2 Fatal SH4 exception: MMU force revert + real BIOS slot)
- Device v68 rally2: content loads, RetroArch Main Menu with
  "Fatal: SH4 exception..." overlay. That is Do_Exception throwing
  "SH4 exception when blocked" (SR.BL=1) and load failing back to menu.
- Root suspect: v66 mmu_set_state force-enabled full MMU on any
  AT=1 write, before WinCE kernel installed TLB entries/VBR handler;
  first TLB miss then arrives blocked and is fatal. Reverted to
  upstream WinCE kernel-magic detection in mmu_set_state; on-demand
  enable in UTLB_Sync (fastmmu, non-SQ mapping) was already upstream.
  Every AT transition now logs pc/mmuOn/winceMagic (v69), and
  Do_Exception logs epc/pc/evn/vbr/sr/tea/pteh/mmucr before throwing.
- reicast_force_wince removed from page options: no such core option
  is defined in this build (only a display-visibility key); WinCE is
  detected from IP.BIN (wince flag / 0WINCEOS.BIN).
- Real BIOS slot for rally2: slot (3) shown again; dc_boot.bin
  (+ dc_nvmem.bin, dc_flash.bin aliased to dc_nvmem.bin, also inside
  a zip via extractRaw) placed in system/dc/ etc.; if dc_boot.bin
  chosen, reicast_hle_bios=disabled (real BIOS boot), else HLE ON.
  Status line shows BIOS choice / real-vs-HLE.
- Core rebuilt incremental (mmu.cpp, sh4_interrupts.cpp) + link-v69.sh
  (= link-v66 flags), abort non-fatal JS patch reapplied, both bundles
  regenerated stored-zip, other entries kept. wasm d14d37ed..., js
  898bbd62..., bundles aaf0117e....
- ?v=69, sw cache naomi-gundam-v69 (was left at v67), arcade
  v2026-12-18a links ?v=69. Landscape lock/UI/settings otherwise
  unchanged. Backup naomi-v68-2026-12-17/ + arcade-v2026-12-17p-2026-12-17/.
- Not pushed, device unverified: rally2 must reach title/race, not
  Main Menu/Fatal. If still Fatal, core log now shows MMU AT lines +
  exception epc/evn/tea; try with dc_boot.bin in slot (3) next.

## v70 (Rally 2 real BIOS zip detection fix, no core rebuild)
- Device v69 with dc_bios.zip in slot (3): extracted raw files: 2
  (dc_boot.bin + dc_flash.bin), still Fatal SH4 exception when
  blocked: epc=fffffd1f pc=fffffd21 evn=0e0 (AddressErrorRead =
  WinCE API trap address) tea=fffffd1f pteh=fffffc00 mmucr=1,
  sr=70008000 (MD/RB/BL/FD).
- Root cause found in page: hasRealBios only matched a chosen file
  literally named dc_boot.bin; dc_bios.zip never matched, so
  reicast_hle_bios stayed enabled and the game booted under reios
  despite the real BIOS being extracted. WinCE syscall trap then
  arrives with BL=1 and Do_Exception throws.
- Fix: hasRealBios inspects chosen zip entries for dc_boot.bin
  (parseZipEntries), logs hasRealBios/hle_bios; status line treats
  a chosen BIOS zip as real-BIOS boot. extractRaw now places
  dc_boot.bin/dc_nvmem.bin in every plausible system_directory
  (same set as biosFiles loop), not just system/dc.
- Core unchanged (v69 wasm d14d37ed, bundles aaf0117e).
  ?v=70, sw cache naomi-gundam-v70, arcade v2026-12-18b links ?v=70.
  Backup naomi-v69-2026-12-18/ + arcade-v2026-12-18a-2026-12-18/.
- Verified: node --check inline (4+3) + both sw; local HTTP 200
  arcade /, /sw.js, naomi ?v=70&title=rally2, sw/loader/emulator
  ?v=70; v70 label present. MD5 index 94576791, sw 0bfff694,
  arcade index 2fdfad5f, root sw c9d8dce7.
- Not pushed, device unverified: with dc_bios.zip in (3), log must
  show hasRealBios=true and rally2 must reach title/race, not
  Main Menu/Fatal. If still Fatal under real BIOS, next is the
  wasm JIT VA-keyed dispatch vs TLB remap (block cache keyed by
  vaddr, no translation check) / interpreter-when-MMU test.

## v71 (Rally 2 WinCE MMU interpreter, core rebuilt)
- Device v70: hasRealBios=true, hle_bios disabled, still Fatal SH4
  exception when blocked epc=fffffd1f pc=fffffd21 evn=0e0
  tea=fffffd1f pteh=fffffc00 mmucr=1 sr=70008000. Real BIOS was
  used, so HLE was not the (only) cause.
- Diagnosis: WinCE API trap (odd 0xfffffdxx) reached with AT=1.
  Two suspects combined: (1) mmu_set_state magic gate may leave
  mmuOn=false for this kernel (magic addresses are version-fixed),
  so translation the kernel expects never turns on; (2) wasm JIT
  blocks are keyed by vaddr with no TLB/ASID check, so TLB remaps
  can execute stale blocks (v66 force-MMU + JIT also died Fatal).
- Fix: mmu_set_state enables full MMU on any AT=1 again (log
  "Enabling Full MMU support (AT=1, v71 interpreter)"), and
  rec_wasm mainloop runs the pure SH4 interpreter for the whole
  timeslice while mmu_enabled() || CCN_MMUCR.AT==1 (mirrors
  Sh4Interpreter::Run: IReadMem16 MMU translation,
  SH4ThrownException -> Do_Exception kernel VBR handler,
  UpdateINTC periodically; log "[MMU-INTERP v71] interpreter ON").
  Non-MMU titles (Gundam DC/NAOMI) keep JIT dispatch unchanged.
  Expect WinCE speed to be interpreter-slow if it boots.
- Core rebuilt incremental (mmu.cpp, rec_wasm.cpp) + link-v71.sh
  (= link-v69 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 6be0c998..., js 2c63e72b..., bundles ee756fab....
- ?v=71, sw cache naomi-gundam-v71, arcade v2026-12-18c links ?v=71.
  Landscape style md5 f42810e1 unchanged vs v70.
  Backup naomi-v70-2026-12-18/ + arcade-v2026-12-18b-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; local HTTP 200 arcade /, /sw.js,
  naomi ?v=71&title=rally2, sw/loader/emulator/bundle ?v=71;
  v71 label present; MMU-INTERP string in core js, v71 MMU strings
  in wasm. Not pushed, device unverified: with dc_bios.zip in (3),
  log must show MMU AT=1 / MMU-INTERP and rally2 must reach
  title/race, not Main Menu/Fatal. If still Fatal, exception
  epc/evn under interpreter separates kernel/BIOS issue from JIT.

## v72 (Rally 2 hybrid MMU JIT speed, core rebuilt)
- Device v71: Rally 2 boots (real BIOS dc_bios.zip in slot (3)) but
  super slow-motion: whole WinCE timeslice ran the pure SH4
  interpreter with per-instruction try/catch + IReadMem16 translation.
- Hybrid JIT: blocks compiled while MMU is on use restricted
  emission (g_emit_mmu_block in wasm_emit.h): direct-RAM fast path
  only for untranslated P1/P2 addresses, no SQ inline stores;
  translated accesses go through imports (mmu_ReadMem/WriteMem).
  Import wrappers (read/write/ifb/shil_fb/sq_pref) record SH4
  exceptions as pending instead of throwing across JS while
  g_mmu_jit_active; emitted code publishes fault PC (epc+2, delay
  slot -> branch) before faulting ops and aborts the block on
  pending; dispatch delivers Do_Exception(epc, evn).
- Validated dispatch (mainloop MMU branch): per block, live
  mmu_instruction_translation must match the compile-time phys
  (block->addr) and code hash over phys RAM, block must fit in one
  4KB VA page; stale/non-MMU blocks evicted + recompiled sync
  (no defer/batch, max 64 compiles/timeslice). Fallbacks to
  optimized interpreter chunk: odd PC, SR.FD=1 (FPU trap semantics),
  TLB miss, page-crossing block, compile budget, wasm-trapped PC
  (g_mmu_nojit). Chain sweep skipped while MMU on.
- Interpreter chunk (mmu_interp_chunk): same cycle accounting as
  v71 (-1/instr, -5/exception), try/catch hoisted out of the loop,
  1KB fetch-page cache (translate once, opcode reads direct from
  RAM; invalidated by g_mmu_gen bumped in UTLB_Sync/mmu_flush_table/
  mmu_set_state, plus ASID check).
- Core rebuilt incremental (rec_wasm.cpp, wasm_emit.h, mmu.cpp/h,
  fastmmu.cpp) + link-v72.sh (= link-v71 flags), abort non-fatal JS
  patch reapplied, both bundles regenerated stored-zip, other
  entries kept. wasm b5a406be..., js 32aa061f..., bundles dc606ace....
- ?v=72, sw cache naomi-gundam-v72, arcade v2026-12-18d links ?v=72.
  Landscape style md5 f42810e1 unchanged vs v71.
  Backup naomi-v71-2026-12-18/ + arcade-v2026-12-18c-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; local HTTP 200 arcade /, /sw.js,
  naomi ?v=72&title=rally2, sw/loader/emulator/bundle ?v=72;
  v72/v2026-12-18d labels present; [MMU-JIT v72] string in core js.
  Not pushed, device unverified: with dc_bios.zip in (3), log must
  show [MMU-JIT v72] and Rally 2 must boot AND run visibly faster
  than v71 (title/race speed, steering). Risks: TLB-miss pending
  delivery, FD guard chunking, compile-per-slice cap during load.

## v73 (Rally 2 aggressive speed, core rebuilt)
- Device v72: boots with real BIOS but still extremely slow.
- Core (rec_wasm.cpp MMU dispatch): validated-dispatch cache
  (2048 slots keyed pc/gen/ASID; hit skips instruction translation,
  2 unordered_map finds, full code hash, and the wasm_has_block EM_JS
  crossing; every 64th hit fully revalidates as SMC insurance).
  FD=1 interpreter chunk 256 -> 16 (kernel clears FD fast, then JIT
  resumes); TLB-miss/odd/nojit/page-cross/compile-budget chunks
  256 -> 64; compile cap 64 -> 256 per slice. Stats log every 600
  slices: [MMU-JIT v73] stats jitBlocks/interpInstr.
- Page, rally2 only (T.dcOnly; Gundam unchanged): sh4clock 200 -> 100,
  frame_skipping 2 -> 4 (render 1 of 5), canvas cap 320x240 ->
  256x192. Internal 320x240, DSP off, per-strip, fog/mip off already.
- Core rebuilt incremental + link-v73.sh (= link-v72 flags), abort
  non-fatal JS patch reapplied, both bundles regenerated stored-zip,
  other entries kept. wasm ed6b7f6e..., js 006c0a4a...,
  bundles dd1e6836....
- ?v=73, sw cache naomi-gundam-v73, arcade v2026-12-18e links ?v=73.
  Landscape style md5 f42810e1 unchanged vs v72.
  Backup naomi-v72-2026-12-18/ + arcade-v2026-12-18d-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; local HTTP 200 arcade /, /sw.js,
  naomi ?v=73&title=rally2, sw/loader/emulator/bundle ?v=73;
  v73/v2026-12-18e labels; [MMU-JIT v73] in core js.
  Not pushed, device unverified: with dc_bios.zip in (3), Rally 2
  must still boot and run visibly faster; stats line shows jit vs
  interp share. Risks: sh4clock 100 may slow game logic/timers,
  frame_skip 4 choppier steering view, valcache SMC staleness up to
  64 dispatches of a self-modified block.

## v74 (Rally 2 deeper speed: JS batch dispatch + inline LUT fastmem, core rebuilt)
- Device v73: boots with real BIOS, still very slow. User: continue.
  No stats line received, so v74 attacks both known walls and logs more.
- Bottleneck analysis: (1) MMU dispatch crossed C++<->JS per block
  (wasm_execute_block EM_JS + JS object lookup + try/catch) while the
  non-MMU path stays in wasm via call_indirect; (2) every translated
  data access (WinCE VA < 0x80000000) went through the read/write
  import -> mmu_data_translation bucket walk, because the emitted
  direct-RAM fast path was restricted to untranslated P1/P2.
- JS batch dispatch (rec_wasm.cpp wasm_mmu_batch): one EM_JS call runs
  up to 8192 C++-validated blocks (Module._mmuVal pc->{gen,asid,tick},
  set on validation/valcache hit, cleared on trap/evict). Per block JS
  checks cycle_counter, pending-exception byte, interrupt_pend,
  SR.FD, gen/ASID from memory; exits to C++ with code miss/pending/
  interrupt/FD/trap (blocks encoded in return). Every 64th execution
  of a block returns miss for C++ revalidation (SMC insurance kept).
- Inline LUT fastmem (wasm_emit.h emitMmuLutCond, read/write 1/2/4):
  MMU blocks translate VA via mmuAddressLUT inline; LUT hit landing in
  area 3 with SH4 alignment uses direct RAM (write arm keeps the
  page-gen bump), everything else imports as before. LUT filled in
  mmu_data_translation on successful >=4K translations (1K entries
  excluded; protection/dirty unchecked upstream too); invalidated in
  UTLB_Sync for the remapped VA range, plus existing ASID slot-0 flush
  and mmu_flush_table. Size-8 accesses still P1/P2-or-import.
- Stats every 600 slices now: jitBlocks/interpInstr/batchBlocks/
  batchCalls/imports (import counter in the MMU guard wrappers), so a
  device log shows whether batching/LUT actually engaged.
- Page settings unchanged from v73 (rally sh4clock 100, frame_skip 4,
  canvas 256x192). Core rebuilt incremental (rec_wasm.cpp, wasm_emit.h,
  fastmmu.cpp) + link-v74.sh (= link-v73 flags), abort non-fatal JS
  patch reapplied, both bundles regenerated stored-zip, other entries
  kept. wasm 9128abe1..., js 904a13f8..., bundles ff2ab717....
- ?v=74, sw cache naomi-gundam-v74, arcade v2026-12-18f links ?v=74.
  Landscape style md5 f42810e1 unchanged vs v73.
  Backup naomi-v73-2026-12-18/ + arcade-v2026-12-18e-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; JS batch harness (timeslice 100
  blocks code0, tick-revalidate miss, gen mismatch miss, pending, FD,
  trap+pc); local HTTP 200 all routes ?v=74; v74/v2026-12-18f labels;
  [MMU-JIT v74] in core js. Not pushed, device unverified: with
  dc_bios.zip in (3), Rally 2 must still boot and run visibly faster;
  stats line should show batchBlocks ~= jitBlocks and imports much
  lower than jitBlocks. Risks: LUT staleness if a remap path bypasses
  UTLB_Sync/flush (ASID>slot0 sharing is upstream semantics), batch
  tick/gen checks, size-8 import residue.

## v75 (Rally 2 FD gate per-block: non-FPU JIT under FD=1, core rebuilt)
- Device v74 stats: many 600-slice windows jitBlocks=0,
  interpInstr=190248, batchBlocks=0, batchCalls=12000, imports=0;
  other windows jitBlocks~10055 interpInstr=0 batchBlocks~9900
  imports~23780. Arithmetic: 12000 batch calls / 600 slices = 20
  FD exits per slice x 16 interp instrs = ~190k. So FD=1 (WinCE
  lazy FPU context) stayed set for whole non-FPU stretches and
  v72-v74 interpreted EVERYTHING while FD=1 (batch code 4 +
  blanket C++ gate), even though only FPU instructions must trap.
- Fix (rec_wasm.cpp): FD gate is per-block via
  RuntimeBlockInfo.has_fpu_op (decoder sets it from
  OpDesc->IsFloatingPoint; a block compiled under FD=1 cannot
  contain FPU ops because the decoder delivers FpuDisabled first).
  MmuBlockInfo/MmuValCache carry hasFpu; wasm_mmu_val_set takes
  has_fpu; JS batch exits code 4 only when entry.fpu && SR.FD;
  C++ valcache-hit and full-validation paths interpret 16 only
  for FPU blocks under FD=1 (compiled block kept for after the
  kernel clears FD). Non-FPU blocks JIT/batch under FD=1.
  Stats now [MMU-JIT v75] ... fdExits=N.
- Page settings unchanged from v73/v74 (rally sh4clock 100,
  frame_skip 4, canvas 256x192). Core rebuilt incremental
  (rec_wasm.cpp) + link-v75.sh (= link-v74 flags), abort
  non-fatal JS patch reapplied, both bundles regenerated
  stored-zip, other entries kept. wasm 4ddae03f..., js
  b191db65..., bundles 9282aea2....
- ?v=75, sw cache naomi-gundam-v75, arcade v2026-12-18g links
  ?v=75. Landscape style md5 f42810e1 unchanged vs v74.
  Backup naomi-v74-2026-12-18/ + arcade-v2026-12-18f-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader,
  emulator, core js; WebAssembly.validate; FD-gate harness
  (non-FPU+FD=run, FPU+FD=exit4, FPU+FD clear=run); bundle
  js/wasm byte-identical to shipped files; local HTTP 200 all
  routes ?v=75; v75/v2026-12-18g labels; [MMU-JIT v75] in core
  js. Not pushed, device unverified: with dc_bios.zip in (3),
  Rally 2 must still boot and run visibly faster; stats should
  show jitBlocks/batchBlocks dominating, interpInstr and
  fdExits small. Risks: has_fpu_op completeness (decoder-flagged
  UsesFPU only; an FPU op the decoder misses would run under
  FD=1 without trapping), FD set mid-block before an FPU op in
  the same block (pre-existing JIT behavior, also non-MMU).

## v76 (Rally 2 batch signed-key fix: kernel blocks batch again, core rebuilt)
- Device v75: stuck at SEGA / Powered by Windows CE logo. Stats
  identical every 600 slices: jitBlocks~9031, interpInstr=0,
  batchBlocks~307, batchCalls~8744, imports~933, fdExits=0. So FD
  gate worked (no interp), but batch exited ~once per block and C++
  executed each block singly: batch was not engaging in this loop.
- Cause: JS block-cache keys are signed i32 (block_pc EM_JS param),
  so kernel/P1 PCs >= 0x80000000 are stored under negative keys,
  while wasm_mmu_batch read pc unsigned from HEAPU32 and looked up
  cache[pc] -> always miss for kernel blocks. User-process VAs
  (< 0x80000000, v74 windows batchBlocks~9900) were unaffected.
  Fix: cache[pc | 0] in wasm_mmu_batch (node harness: old lookup
  undefined, new lookup hits for 0x8c012340 and user VA alike).
- Also: valcache-hit path no longer calls wasm_mmu_val_set every
  dispatch (EM_JS crossing + tick reset defeating 64th-run batch
  revalidation; JS val entry already set at full validation with
  same gen/ASID). Evict-for-recompile now clears the valcache slot
  too (stale hasFpu). Stats now [MMU-JIT v76] ... exits=0/1/2/3/4/5
  (batch exit-code counts) + pc=0x... so a still-stuck log shows
  where it loops and why batch exits.
- Page settings unchanged (rally sh4clock 100, frame_skip 4, canvas
  256x192). Core rebuilt incremental (rec_wasm.cpp) + link-v76.sh
  (= link-v75 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 12cfecb2..., js 935af86a..., bundles 8d29b299....
- ?v=76, sw cache naomi-gundam-v76, arcade v2026-12-18h links ?v=76.
  Landscape style md5 f42810e1 unchanged vs v75.
  Backup naomi-v75-2026-12-18/ + arcade-v2026-12-18g-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; signed-key harness; bundle js/wasm
  byte-identical to shipped files; local HTTP 200 all routes ?v=76;
  v76/v2026-12-18h labels; [MMU-JIT v76] and cache[pc|0] in core js.
  Not pushed, device unverified: with dc_bios.zip in (3), Rally 2
  must pass the SEGA/WinCE logo; stats should show batchBlocks
  ~= jitBlocks and batchCalls far below jitBlocks. If still stuck,
  exits=/pc= in the stats line identifies the loop. Risk: logo
  stall may be a genuine wait (disc/interrupt) that batch speed
  alone does not resolve.

## v77 (Sega Rally 2 .rar loading, page only, core unchanged)
- User request: "Sega Rally 2.rar" / "一応読み込めるようにして
  ください". Slot (2) now accepts .chd,.rar; a .rar is opened
  client-side on select and the inner .chd is handed to the core
  as a plain File, so the v76 boot path is unchanged after that.
- Stored (uncompressed) entries, RAR4 + RAR5: header parser in
  page (parseRarEntries), CHD passed as File wrapping
  file.slice(dataOff, dataOff+packed) -- zero copy, chunked MEMFS
  write reads through the slice. This is the only memory-safe
  route on iPhone.
- Compressed entries: RAR decompression cannot be written as a
  page script, so unrarit@0.0.5 (official UnRAR compiled to WASM,
  MIT wrapper / UnRAR license) is dynamic-imported from unpkg on
  demand and the CHD entry extracted to a Blob. Needs network;
  holds whole .rar + whole extracted CHD (606MB) in JS memory on
  top of the core MEMFS copy, so iOS may kill the page. Page text
  and status say so plainly and recommend the plain .chd.
  Encrypted / solid / multi-volume archives and archives with no
  .chd inside are rejected on screen with the reason.
- Page naomi-v77-2026-12-18, sw cache naomi-gundam-v77, arcade
  v2026-12-18i links ?v=77. Landscape style md5 f42810e1
  unchanged. Core/bundles untouched (v76 core).
  Backup naomi-v76-2026-12-18/ + arcade-v2026-12-18h-2026-12-18/.
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; RAR harness with synthetic stored RAR4/RAR5 fixtures
  (parse + extract byte-identical, stored=true), compressed
  RAR5 header parse (method 3), encrypted-extra and bad-signature
  rejection; local HTTP 200 arcade/sw/page ?v=77&title=rally2/
  loader/emulator; v77/v2026-12-18i labels. Not pushed, device
  unverified: real "Sega Rally 2.rar" select in slot (2) with
  dc_bios.zip in (3) -- diag line shows RAR version / inner CHD /
  stored vs compressed; compressed extraction (unpkg import +
  606MB Blob on iPhone) is the main risk and may crash the page,
  in which case the plain .chd remains the route. RAR does not
  make the game faster; it is the same CHD inside.

## v78 (Sega Rally 2 .cdi direct + inside .rar, page only, core unchanged)
- Device v77: real "Sega Rally 2.rar" (262.3MB) rejected on screen:
  no .chd inside, contents readme.html + "Sega Rally 2.cdi".
  So the archive holds a DiscJuggler CDI, not a CHD.
- Slot (2) now accepts .chd,.cdi,.rar. Direct .cdi passes through
  the same DC boot path: core.json extensions already list cdi,
  emulator.min.js chunked write preserves the real extension in
  the MEMFS name (/sega-rally-2-japan.cdi), Flycast CDI reader
  (deps/chdpsr) handles it. RAR extraction now finds .chd first,
  else .cdi (stored = zero-copy slice, compressed = unrarit,
  same memory warning; compressed CDI unpacked size unknown
  until device, rar total 262.3MB).
- Diagnostics: .cdi footer check (last 8 bytes version
  0x80000004/5/6 = CDI v2/v3/v3.5 + header offset, same as
  Flycast CDI_init) in diag line and start status, replacing
  the CHD-magic check for .cdi only. Page text/labels/status
  updated to .chd/.cdi wording. Landscape style md5 f42810e1
  unchanged. Core/bundles untouched (v76 core).
- Page naomi-v78-2026-12-18, sw cache naomi-gundam-v78, arcade
  v2026-12-18j links ?v=78. Backup naomi-v77-2026-12-18/ +
  arcade-v2026-12-18i-2026-12-18/ (page/sw/notes only; core
  unchanged since v76 backups).
- Verified: inline scripts parse (4+3), both sw node --check;
  synthetic stored RAR5 fixture (readme.html + "Sega Rally
  2.cdi") extracts byte-identical stored=true, CDI v3.5 diag
  line for extracted and direct .cdi, no-disc rar rejected
  with contents listed. Not pushed, device unverified: real
  rar in slot (2) + dc_bios.zip in (3) must extract the .cdi
  (compressed route: unpkg import + full-size Blob, may crash
  iPhone) and boot; CDI boot/speed itself unconfirmed (WinCE
  MMU path same as CHD). Direct .cdi select is the safer test.

## naomi-v79 (2026-12-18) iOS file picker accept fix
- Device report: in slot (2) only .rar was selectable; .cdi/.chd
  were greyed out in the iOS Files picker. Cause: accept=
  ".chd,.cdi,.rar" -- .rar has a known iOS UTI, .chd/.cdi do
  not, so iOS greys the unknown extensions when mixed with a
  known one.
- Fix: removed the accept attribute from the disc input
  entirely (all files selectable; JS still validates the
  extension and rejects non-.chd/.cdi/.rar with a message).
  Slot (1) .zip and slot (3) .bin/.zip accept unchanged
  (selectable on device). Landscape style md5 f42810e1
  unchanged. Core/bundles untouched (v76 core).
- Page naomi-v79-2026-12-18, sw cache naomi-gundam-v79, arcade
  v2026-12-18k links ?v=79. Backup naomi-v78-2026-12-18/ +
  arcade-v2026-12-18j-2026-12-18/ (page/sw/notes only).
- Verified: inline scripts parse (4+3), both sw node --check,
  no accept= on disc input. Not pushed, device unverified:
  .cdi/.chd must be selectable in slot (2) on iPhone.

## v80 (Rally 2 speed: sh4clock back to 200, frame_skip 2, MMU JIT chaining, core rebuilt)
- Device v79: .cdi selectable and boots, better than before but
  still extremely slow. v73 rally settings (sh4clock 100 = half
  SH4 cycles, frame_skipping 4 = render 1 of 5) trade game-logic
  speed and smoothness for host load; with the v74-v76 batch/FD/
  signed-key fixes in, that trade now reads as slow-motion.
- Page, rally2 only (Gundam unchanged): sh4clock 100 -> 200
  (stock), frame_skipping 4 -> 2 (render 1 of 3). Canvas cap
  256x192, internal 320x240, DSP off, per-strip kept. Core asset
  URLs ?v=76 -> ?v=80 (new core build).
- Core (rec_wasm.cpp wasm_mmu_batch): successor chaining. Each
  validated entry remembers the successor observed after it
  (nextPc/nextEntry/nextFn); a chained hit skips the block-cache
  lookup. Identity check val[pc] === nextEntry keeps it exact:
  wasm_mmu_val_set replaces the entry object on revalidation and
  val_clear deletes it, so a stale link cannot match. gen/ASID/
  FD/tick/cycle/pending/interrupt checks unchanged; 64th-run
  tick exit still forces C++ revalidation and clears the link.
  HEAP index expressions hoisted out of the batch loop. Stats
  now [MMU-JIT v80] ... chainHits=N (reset each stats window).
- Core rebuilt incremental (rec_wasm.cpp) + link-v80.sh
  (= link-v76 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 76059bfb..., js e54919a6..., bundles a00fcb82....
- Page naomi-v80-2026-12-18, sw cache naomi-gundam-v80, arcade
  v2026-12-18l links ?v=80. Landscape style md5 f42810e1
  unchanged. Backup naomi-v79-2026-12-18/ +
  arcade-v2026-12-18k-2026-12-18/ (with data/cores).
- Verified: chain harness on the extracted batch JS (kernel->
  user block ping-pong: 126 blocks to tick-revalidate exit,
  chainHits=124; entry replacement relearns link), node --check
  inline (4+3), both sw, loader, emulator, core js;
  WebAssembly.validate; bundle js/wasm byte-identical to shipped
  files; local HTTP 200 arcade /, /sw.js, naomi ?v=80&title=
  rally2, sw/loader/emulator/bundle ?v=80; v80/v2026-12-18l
  labels. Not pushed, device unverified: Rally 2 .cdi + dc_bios
  .zip in (3) must still boot and run visibly faster/smoother;
  stats chainHits should be a large share of batchBlocks.
  Risks: sh4clock 200 + frame_skip 2 is heavier per frame than
  v73-v79 -- if the host cannot keep up it may stutter more even
  though game logic runs at stock speed; chaining link is
  single-successor (branchy code relearns often).

## v81 (Rally 2 major speed: half clock + frame_skip 4 + batch locals, core rebuilt)
- Device v80 race video: ~3 game-sec per 21 real-sec (~14% speed).
  v80 raised rally sh4clock 100 -> 200 and frame_skip 4 -> 2; at
  host-bound speed that doubled SH4 work per frame and raised PVR
  renders, reading as slow-motion.
- Page, rally2 only (Gundam unchanged): sh4clock 200 -> 100 (half
  the SH4 cycles per frame; race timer is vblank-driven), frame_
  skipping 2 -> 4 (render 1 of 5; SkipFrame skips PVR render in
  ta_ctx). Canvas cap 256x192, internal 320x240, DSP off kept.
- Core (rec_wasm.cpp wasm_mmu_batch): HEAP views + chain counter
  hoisted to locals (v80 did ~8 Module.* lookups per block; views
  refreshed every 128 blocks if memory grew, detached view exits
  safely via miss), revalidation tick 64 -> 256. Stats/hybrid log
  strings now [MMU-JIT v81].
- Core rebuilt incremental (rec_wasm.cpp) + link-v81.sh
  (= link-v80 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 123e9838..., js 35c01aef..., bundles 7806816c....
- Page naomi-v81-2026-12-18, sw cache naomi-gundam-v81, arcade
  v2026-12-18m links ?v=81. Landscape style md5 f42810e1
  unchanged. Backup naomi-v80-2026-12-18/ +
  arcade-v2026-12-18l-2026-12-18/ (with data/cores).
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; bundle js/wasm byte-identical to
  shipped files; local HTTP 200 arcade /, /sw.js, naomi ?v=81&
  title=rally2, sw/loader/emulator/bundle ?v=81; v81/v2026-12-18m
  labels; [MMU-JIT v81] in core js. Not pushed, device unverified:
  Rally 2 .cdi + dc_bios.zip in (3) must still boot and race timer
  must advance visibly faster than ~3s/21s. Risks: sh4clock 100 may
  slow game logic that needs full cycles/frame (physics steps),
  frame_skip 4 choppier view, tick 256 widens SMC staleness window.

## v82 (Rally 2 speed: size-8 LUT + dual chain + rally log/audio/PVR cuts, core rebuilt)
- Context: v81 device race video (2026-12-18 03:29 JST, user then
  slept asking for more speed): TOTAL TIME 0'01"583 at ~14s real,
  0'06"583 at ~30s real = ~5 game-sec / 16 real-sec = ~31% speed
  (v80 was ~14%, so v81 roughly doubled it; still not playable).
  v82 is the next overnight candidate on that baseline, device
  unverified: race timer must beat ~5s/16s.
- Core (wasm_emit.h emitMmuLutCond8): size-8 read/write (FMOV pair /
  double) in MMU blocks now use the v74 inline LUT like 1/2/4-byte
  accesses. Translated pairs previously took two import calls each.
  LUT arm requires 8-byte alignment (aligned pair cannot straddle a
  4K page; one LUT entry + one page-gen bump stay exact) and both
  words area-3; unaligned translated pairs still import (trap
  semantics). P1/P2 arm unchanged; non-MMU emission untouched, so
  Gundam DC blocks compile identically.
- Core (rec_wasm.cpp wasm_mmu_batch): two successor links per entry
  (branch ping-pong relearned every block with one link; identity
  check val[pc]===nextEntry keeps stale links unmatchable),
  combined gen/ASID key (one property compare per block),
  revalidation tick 256 -> 1024, stats log every 600 -> 6000 slices.
  Stats/hybrid strings now [MMU-JIT v82].
- Page, rally2 only (Gundam unchanged): frame_skipping 4 -> 6
  (render 1 of 7, max valid), canvas cap 256x192 -> 192x144
  (internal 320x240 kept), sh4clock 100 kept (option minimum).
  emulator.min.js getRetroArchCfg rally-only: audio_latency
  192 -> 384 (fewer driver wakeups), log_verbosity false +
  frontend/libretro log level 0 (Gundam keeps 192/true/2/2).
  DSP off kept; AICA mixing itself not cut (timer interrupts).
- Core rebuilt incremental (rec_wasm.cpp, wasm_emit.h) + link-v82.sh
  (= link-v81 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 59c0f979..., js 0346169d..., bundles cbfa395d....
- Page naomi-v82-2026-12-18, sw cache naomi-gundam-v82, arcade
  v2026-12-18n links ?v=82 both cards. Landscape style md5
  f42810e1 unchanged. Backup naomi-v81-2026-12-18/ +
  arcade-v2026-12-18m-2026-12-18/ (with data/cores, MD5SUMS).
- Verified: node --check inline (4+3), both sw, loader, emulator,
  core js; WebAssembly.validate; bundle js/wasm byte-identical to
  shipped files; batch dual-link/key harness; local HTTP 200
  arcade /, /sw.js, naomi ?v=82&title=rally2, sw/loader/emulator/
  bundle ?v=82; v82/v2026-12-18n labels; [MMU-JIT v82] in core js.
  Independently re-verified 2026-12-18 early morning (inline parse,
  node --check, wasm validate, bundle byte-identity, local 200s,
  style md5 f42810e1). Committed 1885046 and pushed 03:36 JST
  (before the v81-video analysis above was recorded here); morning
  step is the device check, not another publish. Device
  unverified: Rally 2 .cdi + dc_bios.zip in (3)
  must still boot and race timer must advance faster than v81;
  Gundam DC must still boot/play. Risks: LUT size-8 protection/
  dirty unchecked (same as v74 LUT), tick 1024 widens SMC
  staleness window, frame_skip 6 choppier view, canvas 192x144
  softer picture, audio_latency 384 more audio delay, rally log
  level 0 hides core warnings in device logs.

## v83 (Rally 2 speed: batch dispatch simulation + epoch chain identity, core rebuilt)
- Overnight simulation/verification (user asleep, asked to proceed
  with simulation/verification): Node mock of wasm_mmu_batch with
  kernel/user ping-pong + 2-successor branch pattern, trivial block
  bodies. v82 loop 17.0 Mblocks/s; v83 variant 40.8 Mblocks/s
  (2.4x dispatch-loop only; real block bodies dilute the gain,
  device gain unproven). Same block count both variants.
- Core (rec_wasm.cpp wasm_mmu_batch): chain identity check
  val[pc]===nextEntry (dictionary lookup per block) replaced by
  epoch check. wasm_mmu_val_set/val_clear bump Module._mmuValEpoch;
  they only run in C++ between batches, so epoch is constant during
  a batch and a stale link can never match after any entry
  replacement (exact, same guarantee as identity check). Links
  store nextEpoch/next2Epoch.
- Core: cycle-budget + interrupt checks every 8 blocks instead of
  every block (overshoot <=7 blocks; interrupts level-triggered).
  Pending-exception check stays per-block; gen/ASID key and FD
  checks stay per-block (context switch exactness).
- Page settings unchanged from v82 (rally sh4clock 100, frame_skip
  6, canvas 192x144, audio_latency 384, log off). Stats/hybrid
  strings now [MMU-JIT v83].
- Core rebuilt incremental (rec_wasm.cpp) + link-v83.sh
  (= link-v82 flags), abort non-fatal JS patch reapplied, both
  bundles regenerated stored-zip, other entries kept.
  wasm 7514b3aa..., js 1d3b6ae0..., bundles 3a139faf....
- Page naomi-v83-2026-12-18, sw cache naomi-gundam-v83, arcade
  v2026-12-18o links ?v=83 both cards. Landscape style md5
  f42810e1 unchanged. Backup naomi-v82-2026-12-18/ +
  arcade-v2026-12-18n-2026-12-18/ (with data/cores, MD5SUMS).
- Verified: batch simulation above (equal block counts), node
  --check inline (4+3), both sw, loader, emulator, core js;
  WebAssembly.validate; bundle js/wasm byte-identical to shipped
  files; local HTTP 200 arcade /, /sw.js, naomi ?v=83&title=rally2,
  sw/loader/emulator/bundle ?v=83; v83/v2026-12-18o labels;
  [MMU-JIT v83] + epoch code in core js. Device unverified:
  Rally 2 .cdi + dc_bios.zip in (3) must still boot and race timer
  must beat v82 (itself unverified; v81 baseline ~5 game-sec/16
  real-sec ~31%). Gundam DC must still boot/play. Risks: interrupt
  delivery delayed up to 7 blocks, cycle overshoot <=7 blocks,
  epoch is a JS number counter (no wraparound concern in practice).

## v84 (Rally 2 speed: PVR render 1-of-13 + rally vsync/audio cuts, core rebuilt)
- Context: v83 dispatch change (epoch chain identity + checks every
  8 blocks) had no effect on device; v81 baseline ~31% race speed
  (~5 game-sec/16 real-sec) still stands. v84 attacks a different
  bottleneck: PVR render + frontend vsync/audio work, rally only.
- Core (ta_ctx.cpp QueueRender): when config::SkipFrame>=6 render
  1 of 13 frames instead of 1 of 7 (effective skip 12). Only the
  rally2 page sets frame_skipping 6; Gundam sets 2, so its divisor
  stays SkipFrame+1=3 exactly as before.
- emulator.min.js getRetroArchCfg, rally-only
  (window.__dcTitle.dcOnly): video_vsync true -> false,
  audio_out_rate = 22050 (default 44100 on emscripten; sound kept,
  less resample/output work), audio_resampler_quality = 0 (lowest;
  default NORMAL=2, CC resampler). Gundam cfg unchanged: vsync
  true, no audio_out_rate/resampler lines (defaults), latency 192.
  Verified by extracting getRetroArchCfg in Node for dcOnly
  true/false/undefined.
- No other cuts: canvas cap already 192x144 rally, internal
  320x240 minimum, fog/mipmap/aniso/volume-modifier already off,
  DSP off, audio not muted. Landscape CSS untouched
  (style md5 f42810e1 unchanged). No NAOMI/Yakyuken entries added.
- Core rebuilt incremental (ta_ctx.cpp; libretro.cpp also rebuilt)
  + link-v84.sh (= link-v83 flags), abort non-fatal JS patch
  reapplied, both bundles regenerated stored-zip, other entries
  kept. wasm ef10076c..., js 1d3b6ae0... (= v83, JS unchanged),
  bundles 47c0ee5a....
- Page naomi-v84-2026-12-18, sw cache naomi-gundam-v84, arcade
  v2026-12-18p links ?v=84 both cards. Backup
  naomi-v83-2026-12-18/ + arcade-v2026-12-18o-2026-12-18/
  (with data/cores + emulator/loader, MD5SUMS). Not pushed.
- Verified: node --check inline (naomi 4, arcade 3), both sw,
  loader, emulator, core js; WebAssembly.validate; bundle js/wasm
  byte-identical to shipped files, other bundle entries unchanged
  vs v83 backup; local HTTP 200 arcade /, /sw.js, naomi ?v=84&
  title=rally2, sw/loader/emulator/bundle ?v=84; v84/v2026-12-18p
  labels; style md5 f42810e1. Device unverified: Rally 2 .cdi +
  dc_bios.zip in (3) must still boot and race timer must beat
  ~5s/16s; Gundam DC must still boot/play. Risks: render 1-of-13
  choppier view (frame updates ~4-5/s at current speed), vsync off
  may tear, 22050Hz + lowest resampler quality duller/rougher
  audio; if PVR/frontend was not the bottleneck, gain may be nil
  like v83.

## v85 (Rally 2 crash revert: v84 PVR/audio cuts removed, back to v83 core/settings)
- Device report 2026-12-18 07:07 JST: v84 page crashed/reloaded
  before race start and file selection was cleared. v84 introduced
  a symptom the v83 baseline did not have, so per baseline rule
  v85 restores v83 exactly: core wasm + both bundles + emulator
  .min.js from commit cb2819b (PVR render back to 1-of-7 at
  frame_skip 6, vsync on, audio 44100/default resampler).
  Only labels bumped: naomi-v85, arcade v2026-12-18q, ?v=85,
  SW caches naomi-gundam-v85 / arcade-v2026-12-18q.
- Backup naomi-v84-2026-12-18/ + arcade-v2026-12-18p-2026-12-18/.
- Device unverified candidate: Rally .cdi + dc_bios.zip must pass
  race start without reload; speed expected ~v83 (~31% baseline).

## v86 (Rally 2 speed: logging fully off + on-page speed ratio, page only, core unchanged)
- Context: v85 = v83 core/settings restored after v84 crash
  (PVR 1-of-13 + vsync off + 22050Hz/resampler bundled; none of
  those repeated here). Baseline race speed ~31% (~5 game-sec /
  16 real-sec, v81 video). Offline profile/simulation first:
  page core-log pipeline measured 0.81us/line in Node (iPhone JS
  est. ~3us/line JS side, plus wasm printf/UTF8 decode per line);
  rAF/vsync quantization model: baseline avg frame period 53.3ms
  sits just above the 3-vsync boundary (50.0ms), so removing a
  per-frame work class can cross a boundary and gain more than
  its raw share. Speed-ratio poll math measured negligible.
- ONE speed change, rally2 only: logging fully off. v82 intended
  "log off" but set frontend/libretro log level 0 = DEBUG (most
  verbose) and the page still forced __naomiVerbose=true, so
  emulator.min.js passed "-v" to RetroArch on every rally boot.
  v86: page __naomiVerbose = !dcOnly (rally: no -v; Gundam keeps
  verbose for diagnosis), emulator.min.js getRetroArchCfg rally
  frontend_log_level/libretro_log_level "0" -> "3" (ERROR;
  log_verbosity false already). Every RA/core log line crosses
  wasm printf -> JS print -> page log pipeline, so this removes
  that whole per-event work class during race streaming; it
  cannot add crash risk (strictly less work/memory). Core
  wasm/js/bundles byte-identical to v83/v85 (7514b3aa/1d3b6ae0/
  3a139faf), all rally settings unchanged (sh4clock 100,
  frame_skip 6, canvas 192x144, vsync on, audio 44100/default).
- On-page speed ratio: #verBadge now appends 速度N%／最高M%
  (emulated frames/sec vs 60fps nominal, core frame counter via
  EJS_emulator.gameManager.getFrameNum(), polled 1x/sec, text
  updated only on change). Inside existing badge, so landscape
  CSS/layout untouched (style md5 f42810e1 unchanged). No NAOMI/
  Yakyuken entries added; arcade menu still DC Gundam + DC
  Rally2 cards only.
- Page naomi-v86-2026-12-18, sw cache naomi-gundam-v86, arcade
  v2026-12-18r links ?v=86 both cards. Backup
  naomi-v85-2026-12-18/ + arcade-v2026-12-18q-2026-12-18/
  (with data/cores, MD5SUMS).
- Verified: inline scripts parse (naomi 4, arcade 3), both sw,
  loader, emulator, core js; style md5 f42810e1; core/bundle
  hashes match v83; getRetroArchCfg harness dcOnly true/false/
  undefined (rally levels 3/3 + verbosity false + vsync true +
  no audio_out_rate; Gundam 2/2 + true unchanged); verbose flag
  rally false / Gundam true; speed-ratio harness 186 frames/10s
  = 31%. Device unverified candidate: Rally ② Sega Rally 2.cdi
  ③ dc_bios.zip, race timer over 16 real-sec must beat ~5
  game-sec and badge 速度% must beat ~31%; Gundam DC must still
  boot/play. Risks: if RA config already suppressed DEBUG
  despite -v/level 0, gain may be nil (badge will show it);
  rally core-log diagnosis is now ERROR-only.
