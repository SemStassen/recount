# Recount Desktop Dashboard

## Runtime composition

This package is the Electron dashboard app: its composition root, window, renderer, preload, and dashboard IPC. The independently runnable tracker lives in `apps/desktop-tracker` and owns Screen Capture and Screenpipe.

Quitting this process unregisters Electron IPC and closes the window without stopping capture. Building `DesktopLayer` reconnects to the tracker's user-local socket; it does not start capture or own Screenpipe.

Run the dashboard with `vp run @recount/desktop-dashboard#dev`. Run the tracker separately as described in its own README.
