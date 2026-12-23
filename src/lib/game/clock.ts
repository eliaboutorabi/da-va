import { FPS } from './combat';

const interval = 1000 / FPS;
const maxTicks = 6;

/** Converts display timestamps to integer ticks and keeps the sub-frame remainder. */
export class FightClock {
	private previous = 0;
	private remainder = 0;
	private lastDraw = 0;
	drawMs = 0;

	reset(now: number) {
		this.lastDraw = this.previous = now;
		this.remainder = this.drawMs = 0;
	}

	advance(now: number) {
		if (now <= this.previous) return 0;
		const dt = Math.min(interval * maxTicks, now - this.previous);
		this.previous = now;
		this.remainder += dt;
		// Quantized RAF timestamps alternate between 16.6 and 16.7 ms. Near
		// the rounding boundary, prefer a single tick on a 60 Hz display.
		// Keep the difference so sustained clock drift still corrects itself.
		const steady =
			Math.abs(dt - interval) < 1 && Math.abs(this.remainder - interval) < interval / 2 + 1;
		const ticks = steady
			? 1
			: Math.max(0, Math.min(maxTicks, Math.round(this.remainder / interval)));
		if (ticks) {
			this.remainder -= ticks * interval;
			this.drawMs = now - this.lastDraw;
			this.lastDraw = now;
		}
		return ticks;
	}
}
