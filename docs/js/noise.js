/* Noise — ported from React Bits (https://reactbits.dev/animations/noise), MIT + Commons Clause, Copyright (c) 2026 David Haz.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, and distribute the Software as part of
 * an application, website, or product, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * Commons Clause Restriction: You may use this Software, including for any
 * commercial purpose, so long as you do not sell, sublicense, or redistribute
 * the components themselves — whether alone, in a bundle, or as a ported version.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 *
 * Fixed full-viewport film-grain overlay via tiled SVG texture. No canvas/WebGL.
 * pointer-events:none so clicks pass through. 10% opacity (0.10).
 */
(() => {
  if (document.querySelector(".site-noise")) return;
  const layer = document.createElement("div");
  layer.className = "site-noise";
  layer.setAttribute("aria-hidden", "true");
  document.documentElement.appendChild(layer);
})();
