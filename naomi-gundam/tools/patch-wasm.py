#!/usr/bin/env python3
"""Binary-patch flycast_libretro.wasm: guard SetCurrentTARC(TACTX_NONE).

Device crash (v31 log, t~165s): PVR YUV unsupported (yuv_tex=1,
subtitle/movie path) -> Verify Failed ta_ctx!=0 in SetCurrentTARC
-> os_DebugBreak -> Aborted(). v32 made C abort() non-fatal in JS,
but the verify-failure path in wasm then falls into `unreachable`,
so the main loop traps anyway: black screen, CHD reads stop ~18MB
(v32/v33 device logs).

Root cause in source terms: SetCurrentTARC(TACTX_NONE) is called
while ta_ctx is already null. The correct fix is an early return
in that case (flush only when a context exists). The function is
inlined at two call sites; at each, the compiler emitted
`if (ta_ctx == 0) br_if <verify-failure block>`. Retargeting that
br_if to the normal continuation (which restores the wasm stack
pointer, then proceeds exactly as the ta_ctx != 0 path) implements
the guard with a 1-byte change per site:

  func 2905, file offset 3007410: br_if 2 -> br_if 1
    (lands on stack-pointer restore, then br to continuation)
  func 6593, file offset 5698964: br_if 4 -> br_if 2
    (lands on stack-pointer restore, then br to continuation,
     skipping both verify blocks)

Context bytes are asserted so this refuses to patch a different
core build. Usage: patch-wasm.py <in.wasm> <out.wasm>
"""
import hashlib
import sys

# (operand_offset, old, new, context_start, expected_context_hex)
PATCHES = [
    # local.get 0; i32.eqz; br_if 2   (func 2905, +325..+329)
    (3007410, 0x02, 0x01, 3007406, "2000450d02"),
    # local.get 1; i32.eqz; local.tee 5; br_if 4  (func 6593)
    (5698964, 0x04, 0x02, 5698958, "20014522050d04"),
]
EXPECTED_MD5 = "38e629c66f44109259f4994b6c794a66"


def main():
    src, dst = sys.argv[1:3]
    data = bytearray(open(src, "rb").read())
    md5 = hashlib.md5(data).hexdigest()
    assert md5 == EXPECTED_MD5, f"unexpected core build md5 {md5}"
    for off, old, new, ctx_off, ctx_hex in PATCHES:
        ctx = bytes(data[ctx_off:ctx_off + len(bytes.fromhex(ctx_hex))])
        assert ctx.hex() == ctx_hex, (off, ctx.hex(), ctx_hex)
        assert data[off] == old, (off, data[off], old)
        data[off] = new
        print(f"patched offset {off}: br_if {old} -> br_if {new}")
    open(dst, "wb").write(data)
    print("out md5", hashlib.md5(data).hexdigest(), "size", len(data))


if __name__ == "__main__":
    main()
