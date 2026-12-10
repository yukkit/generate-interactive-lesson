const LessonPlot = (() => {
  function draw(canvas, { x, y, series, probe, label = n => Number(n.toPrecision(4)).toString() }) {
    const ctx = LessonSimulation.canvasContext(canvas);
    if (!ctx) return null;
    const { width, height } = canvas.getBoundingClientRect();
    const area = { left: 46, right: width - 14, top: 14, bottom: height - 32 };
    const { left, right, top, bottom } = area;
    if (right <= left || bottom <= top) return null;
    const mapX = value => left + (value - x[0]) * (right - left) / (x[1] - x[0]);
    const mapY = value => bottom - (value - y[0]) * (bottom - top) / (y[1] - y[0]);

    function line(x1, y1, x2, y2, color, weight = 1) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }

    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = "#49566a";
    for (let tick = 0; tick <= 4; tick++) {
      const fraction = tick / 4;
      const xValue = x[0] + fraction * (x[1] - x[0]);
      const yValue = y[0] + fraction * (y[1] - y[0]);
      const px = mapX(xValue);
      const py = mapY(yValue);
      line(px, top, px, bottom, "#e0e6ed");
      line(left, py, right, py, "#e0e6ed");
      ctx.textAlign = tick === 4 ? "right" : "center";
      ctx.textBaseline = "top";
      ctx.fillText(label(xValue, "x"), px, bottom + 8);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(label(yValue, "y"), left - 7, py, left - 8);
    }
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    if (y[0] < 0 && y[1] > 0) line(left, mapY(0), right, mapY(0), "#909caf", 1.5);
    if (x[0] < 0 && x[1] > 0) line(mapX(0), top, mapX(0), bottom, "#909caf", 1.5);
    for (const { points, color } of series) {
      ctx.beginPath();
      let first = true;
      for (const point of points) {
        if (point === null) { first = true; continue; }
        const [px, py] = [mapX(point[0]), mapY(point[1])];
        if (first) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
        first = false;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
    if (probe && probe.x >= x[0] && probe.x <= x[1] && probe.y >= y[0] && probe.y <= y[1]) {
      const px = mapX(probe.x);
      const py = mapY(probe.y);
      ctx.save();
      line(px, top, px, bottom, "#8c98ac");
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = probe.color ?? "#111a2b";
      ctx.fill();
      ctx.restore();
    }
    return area;
  }

  function attachProbe(canvas, { min, max, step, area, value, change }) {
    const clamp = next => Math.max(min, Math.min(max, next));
    function follow(event) {
      const bounds = area();
      if (!bounds) return;
      const { left, right } = bounds;
      const x = event.clientX - canvas.getBoundingClientRect().left;
      const fraction = (x - left) / (right - left);
      change(clamp(min + fraction * (max - min)));
    }
    const drag = LessonSimulation.attachDrag(canvas, {
      start(event) {
        canvas.focus({ preventScroll: true });
        follow(event);
      },
      move: follow,
    });
    const listeners = new AbortController();
    canvas.addEventListener("keydown", event => {
      const sign = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!sign && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      change(event.key === "Home" ? min : event.key === "End" ? max : clamp(value() + sign * step));
    }, { signal: listeners.signal });
    return () => {
      drag.dispose();
      listeners.abort();
    };
  }

  return Object.freeze({ draw, attachProbe });
})();
