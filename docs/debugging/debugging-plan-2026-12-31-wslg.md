# Debugging plan for the WSLg viewer disconnect

The planning agent delegates falsification to the alchemist execution agent.
The release viewer lost its display after Right on 31 December 2026. The window
should pan by 16 pixels and remain responsive. The event loop reported a broken
pipe and exit code 1. The WSLg supervisor recorded Weston exiting with signal
11. The exact fault site on this host remains unknown.

## Camera failure

If Right alone breaks the renderer, the original release viewer with X11
enabled should exit or produce an incorrect view after Right under Xvfb. Use
xdotool to freeze the scene, press Right repeatedly past both edges, and
compare window captures. Correct translation, clamping, and a clean exit
strongly contradict this hypothesis.

## Wayland input

If a native Wayland key event breaks the viewer independently of WSLg, the
release binary should fail under an isolated Wayland compositor too. Run Sway
with its headless backend and XWayland disabled. Unset `DISPLAY` and use the
default Vulkan renderer. Press Right first using
`wtype -s 180 -k Right -s 180`. The delays allow the new keyboard to gain focus
and deliver both key events. Verify movement visually, since the virtual
keyboard can use a different physical code for Right. Pan, scroll, switch
stages and exit. Inspect the native surface, keys, title changes and frame
commits with `WAYLAND_DEBUG=client`. A clean exit with continuing frames rules
out a deterministic failure on that path.

## Display selection

If XWayland can still host the repaired Linux viewer, it may start in a session
with only an X display. Check the window library's feature set and start the
viewer with both Wayland variables unset. It must refuse to open. Verify a
successful run with a native Wayland socket and no X display. Trace socket
connections and check for an `xdg_toplevel` on the same client. Stop on any new
WSLg compositor failure. Never restart the user's session.

Repeat with a valid X11 display alongside the isolated Wayland session. Trace
`connect` with `strace -f -k -e connect` to distinguish graphics driver probes
from window creation. The Linux launch must leave the X11 socket untouched even
during adapter discovery.

## Client-side decorations

The [WSLg report](https://github.com/microsoft/wslg/issues/1386) identifies
resizing a shared memory pool after attaching a decoration buffer as a crash
trigger on Weston 9. Check the release viewer on a WSLg host using the isolated
Sway session above. If the viewer still submits decoration buffers, the client
trace should show attachments to border subsurfaces. Check the trace across
startup, navigation and resizing. One active playfield surface with no
decoration attachments rules out this trigger for that run. Only a compositor
backtrace could establish the original fault site conclusively.
