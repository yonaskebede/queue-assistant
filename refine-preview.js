/* Refine graph preview. Native AI provides personalized axes in a future integration. */
(() => {
  "use strict";
  const clamp = n => Math.max(-100, Math.min(100, Number.isFinite(Number(n)) ? Number(n) : 0));
  let nextId = 0;
  const AXES = {
    left: "Laid-back", right: "Groove-driven",
    top: "Vinyl deep cuts", bottom: "Familiar favorites"
  };
  function describe(x, y) {
    const horizontal = x > 8 ? "stronger grooves" : x < -8 ? "more laid-back sounds" : "the current energy";
    const vertical = y > 8 ? "lesser-known vinyl gems" : y < -8 ? "recognizable favorites" : "the current mix of familiar and obscure tracks";
    return Math.abs(x) <= 8 && Math.abs(y) <= 8
      ? "Stay true to the current musical direction."
      : "Prioritize " + horizontal + " and " + vertical + ".";
  }
  function mount(host, options = {}) {
    if (!host) return null;
    const maskId = "refine-marker-" + (++nextId);
    // No user text is interpolated into this static SVG; names are set using textContent.
    host.innerHTML = `<div class="crated-refine-graph">
      <div class="crated-refine-header"><div><span class="crated-refine-kicker"></span><strong></strong></div><button type="button" class="crated-refine-reset">Reset</button></div>
      <button type="button" class="crated-refine-map" aria-label="Refine recommendation direction">
        <svg viewBox="0 0 330 236" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
          <defs><mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="340" height="235"><g fill="white"><rect x="30" y="65" width="280" height="150" rx="25"/><path d="M125.692 30 h26 L83.776 190 H57.776 Z"/><path d="M203.692 30 h26 L151.164 215 H125.164 Z"/><path d="M281.692 30 h26 L229.164 215 H203.164 Z"/></g><g fill="black"><path d="M126.224 90 h52 l-42.447 100 h-52 Z"/><path d="M204.224 90 h52 l-42.447 100 h-52 Z"/></g></mask></defs>
          <rect x="42" y="26" width="246" height="180" rx="4" fill="#191919"/>
          <path d="M42 71H288M42 161H288M103.5 26V206M226.5 26V206" stroke="#343434" stroke-dasharray="3 4"/>
          <path d="M42 116H288M165 26V206" stroke="#767676" stroke-width="1.2"/>
          <g fill="#dedede" font-size="14.5" font-family="Rubik,system-ui,sans-serif" text-anchor="middle">
            <text x="165" y="15">${AXES.top}</text><text x="165" y="229">${AXES.bottom}</text>
            <text transform="translate(29 116) rotate(-90)">${AXES.left}</text><text transform="translate(302 116) rotate(90)">${AXES.right}</text>
          </g>
          <circle cx="165" cy="116" r="3.5" fill="#747474"/>
          <g data-refine-marker transform="translate(165 116) scale(.14) translate(-170 -123)"><rect width="340" height="235" fill="#1db954" mask="url(#${maskId})"/></g>
        </svg>
      </button>
      <p class="crated-refine-summary" aria-live="polite"></p>
    </div>`;
    host.querySelector(".crated-refine-kicker").textContent = options.kicker || "Example crate";
    host.querySelector(".crated-refine-header strong").textContent = options.title || "Global 70s";
    const map = host.querySelector(".crated-refine-map");
    const svg = map.querySelector("svg");
    const marker = svg.querySelector("[data-refine-marker]");
    const summary = host.querySelector(".crated-refine-summary");
    let x = clamp(options.x), y = clamp(options.y), pointerId = null;
    function update(announce = true) {
      marker.setAttribute("transform", `translate(${165 + x} ${116 - y * .71}) scale(.14) translate(-170 -123)`);
      const label = describe(x, y);
      if(summary.textContent !== label) summary.textContent = label;
      map.setAttribute("aria-label", label + " Horizontal: Laid-back to Groove-driven. Vertical: Familiar favorites to Vinyl deep cuts. Drag the logo, or use arrow keys to move it and Home to reset.");
      if (announce && typeof options.onChange === "function") options.onChange({x, y});
    }
    function move(event, announce) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = svg.createSVGPoint();
      point.x = event.clientX; point.y = event.clientY;
      const local = point.matrixTransform(matrix.inverse());
      x = clamp(Math.round(local.x - 165)); y = clamp(Math.round((116 - local.y) / .71));
      update(announce);
    }
    map.addEventListener("pointerdown", event => {
      if (event.button !== 0 || pointerId !== null) return;
      pointerId = event.pointerId;
      map.setPointerCapture?.(pointerId);
      move(event, false);
    });
    map.addEventListener("pointermove", event => { if (event.pointerId === pointerId) move(event, false); });
    map.addEventListener("pointerup", event => {
      if (event.pointerId !== pointerId) return;
      move(event, true); pointerId = null;
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      map.addEventListener(type, event => {
        if (event.pointerId !== pointerId) return;
        pointerId = null; update(true);
      });
    }
    map.addEventListener("keydown", event => {
      const delta = 10;
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "ArrowLeft") x = clamp(x - delta);
      if (event.key === "ArrowRight") x = clamp(x + delta);
      if (event.key === "ArrowUp") y = clamp(y + delta);
      if (event.key === "ArrowDown") y = clamp(y - delta);
      if (event.key === "Home") x = y = 0;
      update();
    });
    host.querySelector(".crated-refine-reset").addEventListener("click", () => { x = y = 0; update(); });
    update(false);
    return { getPosition: () => ({x,y}) };
  }
  window.CratedRefineGraph = Object.freeze({mount, describe});
})();
