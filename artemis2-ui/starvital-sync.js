/**
 * starvital-sync.js
 * Polls the Artemis II animation time every 5 seconds and POSTs
 * elapsed_seconds (T+ from launch) to the StarVital backend at /api/sync-phase.
 *
 * Relies on window.__STARVITAL_GET_ANIM_TIME_MS and
 * window.__STARVITAL_LAUNCH_UTC_MS exposed by mission.js after module init.
 *
 * Backend URL: configure via data-backend attribute on the script tag, e.g.
 *   <script src="/starvital-sync.js" data-backend="http://localhost:8000"></script>
 * Falls back to http://localhost:8000 for local dev.
 */
(function () {
    const POLL_INTERVAL_MS = 5000;

    const scriptEl = document.currentScript;
    const backendBase =
        (scriptEl && scriptEl.dataset.backend) || "http://localhost:8000";

    let lastPostedSeconds = null;

    async function syncPhase() {
        const getAnimTime = window.__STARVITAL_GET_ANIM_TIME_MS;
        const launchMs = window.__STARVITAL_LAUNCH_UTC_MS;

        if (typeof getAnimTime !== "function" || !launchMs) {
            // mission.js not yet initialised — retry next tick
            return;
        }

        const animTimeMs = getAnimTime();
        if (!animTimeMs || animTimeMs <= 0) {
            return;
        }

        const elapsedSeconds = (animTimeMs - launchMs) / 1000;

        // Skip if animation hasn't moved since last post (paused or same frame)
        if (lastPostedSeconds !== null && Math.abs(elapsedSeconds - lastPostedSeconds) < 1) {
            return;
        }
        lastPostedSeconds = elapsedSeconds;

        try {
            await fetch(`${backendBase}/api/sync-phase`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ elapsed_seconds: elapsedSeconds }),
            });
        } catch (_) {
            // Backend unreachable — silent fail, will retry next interval
        }
    }

    // Wait for DOMContentLoaded before starting the poll loop so mission.js
    // globals are guaranteed to be registered.
    function startPolling() {
        syncPhase();
        setInterval(syncPhase, POLL_INTERVAL_MS);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startPolling);
    } else {
        startPolling();
    }
})();
