"use client";

import { useEffect, useRef } from "react";

interface InteractiveSquareGridProps {
  spacing?: number;
  baseSize?: number;
  maxSize?: number;
  radius?: number;
  lift?: number;
}

export function InteractiveSquareGrid({
  spacing = 30,
  baseSize = 3,
  maxSize = 6.5,
  radius = 185,
  lift = 3.5,
}: InteractiveSquareGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isDark = document.documentElement.classList.contains("dark");

    // Smoothed cursor state
    let targetX = -9999;
    let targetY = -9999;
    let curX = -9999;
    let curY = -9999;
    let targetActive = 0;
    let activeAlpha = 0;
    let rafId = 0;

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reducedMotion) {
        drawFrame(false);
      }
    }

    function drawRoundedSquare(
      context: CanvasRenderingContext2D,
      x: number,
      y: number,
      size: number,
      r: number
    ) {
      const half = size / 2;
      const left = x - half;
      const top = y - half;
      if (r <= 0 || size < 3) {
        context.fillRect(left, top, size, size);
        return;
      }
      const rad = Math.min(r, half);
      context.beginPath();
      context.moveTo(left + rad, top);
      context.lineTo(left + size - rad, top);
      context.quadraticCurveTo(left + size, top, left + size, top + rad);
      context.lineTo(left + size, top + size - rad);
      context.quadraticCurveTo(left + size, top + size, left + size - rad, top + size);
      context.lineTo(left + rad, top + size);
      context.quadraticCurveTo(left, top + size, left, top + size - rad);
      context.lineTo(left, top + rad);
      context.quadraticCurveTo(left, top, left + rad, top);
      context.closePath();
      context.fill();
    }

    function drawFrame(animate: boolean) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        curX += (targetX - curX) * 0.16;
        curY += (targetY - curY) * 0.16;
        activeAlpha += (targetActive - activeAlpha) * 0.1;
      }

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = ((width - (cols - 1) * spacing) / 2);
      const offsetY = ((height - (rows - 1) * spacing) / 2);
      const rSq = radius * radius;

      for (let row = 0; row < rows; row++) {
        const cy = offsetY + row * spacing;
        for (let col = 0; col < cols; col++) {
          const cx = offsetX + col * spacing;

          let intensity = 0;
          if (animate && activeAlpha > 0.01) {
            const dx = cx - curX;
            const dy = cy - curY;
            const distSq = dx * dx + dy * dy;
            if (distSq < rSq) {
              const dist = Math.sqrt(distSq);
              intensity = Math.pow(1 - dist / radius, 1.8) * activeAlpha;
            }
          }

          const size = baseSize + (maxSize - baseSize) * intensity;
          const liftedY = cy - intensity * lift;

          if (intensity > 0.02) {
            // Subtle 3D drop shadow beneath lifted square
            if (intensity > 0.12) {
              ctx.fillStyle = isDark
                ? `rgba(0, 0, 0, ${(0.45 * intensity).toFixed(3)})`
                : `rgba(15, 17, 20, ${(0.14 * intensity).toFixed(3)})`;
              drawRoundedSquare(ctx, cx, cy + intensity * 1.5, size * 0.92, 1.2);
            }

            // Soft radial glow halo on closest squares
            if (intensity > 0.35) {
              ctx.fillStyle = isDark
                ? `rgba(212, 242, 83, ${(0.16 * intensity).toFixed(3)})`
                : `rgba(124, 116, 230, ${(0.16 * intensity).toFixed(3)})`;
              drawRoundedSquare(ctx, cx, liftedY, size + 6 * intensity, 2);
            }

            // Highlighted square
            if (isDark) {
              // Interpolate dim white -> Electric Lime (#D4F253)
              const r = Math.round(255 + (212 - 255) * intensity);
              const g = Math.round(255 + (242 - 255) * intensity);
              const b = Math.round(255 + (83 - 255) * intensity);
              const a = 0.08 + 0.84 * intensity;
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
            } else {
              // Interpolate dim slate -> Neo-Bento Trust Indigo (#7C74E6)
              const r = Math.round(15 + (124 - 15) * intensity);
              const g = Math.round(17 + (116 - 17) * intensity);
              const b = Math.round(20 + (230 - 20) * intensity);
              const a = 0.09 + 0.72 * intensity;
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
            }
            drawRoundedSquare(ctx, cx, liftedY, size, 1.25);
          } else {
            // Resting subtle square
            ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 17, 20, 0.085)";
            drawRoundedSquare(ctx, cx, cy, baseSize, 1);
          }
        }
      }
    }

    function loop() {
      drawFrame(true);
      rafId = window.requestAnimationFrame(loop);
    }

    function handleMouseMove(e: MouseEvent) {
      if (targetActive === 0 && curX < -1000) {
        curX = e.clientX;
        curY = e.clientY;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      targetActive = 1;
    }

    function handleMouseLeave() {
      targetActive = 0;
    }

    function handleTouchMove(e: TouchEvent) {
      const touch = e.touches[0];
      if (!touch) return;
      if (targetActive === 0 && curX < -1000) {
        curX = touch.clientX;
        curY = touch.clientY;
      }
      targetX = touch.clientX;
      targetY = touch.clientY;
      targetActive = 1;
    }

    function handleTouchEnd() {
      targetActive = 0;
    }

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains("dark");
      if (reducedMotion) {
        drawFrame(false);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    resize();
    window.addEventListener("resize", resize);

    if (!reducedMotion) {
      window.addEventListener("mousemove", handleMouseMove, { passive: true });
      document.addEventListener("mouseleave", handleMouseLeave);
      window.addEventListener("touchmove", handleTouchMove, { passive: true });
      window.addEventListener("touchend", handleTouchEnd);
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      themeObserver.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [spacing, baseSize, maxSize, radius, lift]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
